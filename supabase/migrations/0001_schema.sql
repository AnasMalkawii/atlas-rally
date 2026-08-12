-- =============================================================================
-- Atlas Rally - 0001 schema
-- =============================================================================
-- Run order:
--   0001_schema -> 0002_seed -> 0003_functions -> 0004_match -> 0005_security
--
-- Design notes
-- ------------
-- There is no application server. PostgreSQL *is* the authoritative game
-- server: every mutation is a SECURITY DEFINER function, `now()` is the match
-- clock, and clients have no direct write access to any table (see 0004).
--
-- Secrets are separated at the *table* level rather than the column level,
-- because Row Level Security is row-scoped and cannot hide a single column.
-- So:
--    rounds        -> public. Answer columns stay NULL until the round resolves.
--    round_secrets -> private. No client may ever SELECT this.
--    guesses       -> public metadata (who locked, what they scored).
--    guess_coords  -> private. A player may read only their own pin.
--
-- This is what stops a player from opening devtools, reading the realtime
-- payload, and seeing either the answer or a rival's guess.
-- =============================================================================

-- gen_random_uuid() lives in pgcrypto; Supabase preinstalls it in `extensions`.
create extension if not exists pgcrypto with schema extensions;


-- -----------------------------------------------------------------------------
-- Reference data (never client-readable; used by the scoring functions)
-- -----------------------------------------------------------------------------

create table if not exists public.countries (
  code            text primary key,
  name            text        not null,
  lat             double precision not null check (lat between -90 and 90),
  lng             double precision not null check (lng between -180 and 180),
  region          text        not null,
  difficulty      smallint    not null default 2 check (difficulty between 1 and 3),
  is_active       boolean     not null default true
);

comment on table public.countries is
  'Stage 1 answer key. Generated from src/data/countries.ts by `npm run gen:seed`.';


create table if not exists public.street_locations (
  slug              text primary key,
  country           text        not null,
  country_code      text        not null,
  city              text        not null,
  region            text        not null,
  lat               double precision not null check (lat between -90 and 90),
  lng               double precision not null check (lng between -180 and 180),
  search_radius_m   integer     not null default 500,

  -- Resolved by `npm run seed:mapillary`. A location is only playable once
  -- this is populated, which is what guarantees a round never starts against
  -- imagery that does not exist.
  mapillary_image_id text,
  is_active         boolean     not null default true,

  -- Clients report imagery that fails to load. Enough reports and the
  -- location retires itself rather than ruining future matches.
  failure_count     integer     not null default 0,
  last_verified_at  timestamptz,
  created_at        timestamptz not null default now()
);

comment on table public.street_locations is
  'Stage 2 candidate pool. Only rows with a mapillary_image_id are playable.';

create index if not exists street_locations_playable_idx
  on public.street_locations (region)
  where is_active and mapillary_image_id is not null;


-- -----------------------------------------------------------------------------
-- Rooms, teams, players
-- -----------------------------------------------------------------------------

create table if not exists public.rooms (
  id                uuid primary key default gen_random_uuid(),
  code              text        not null unique,
  status            text        not null default 'lobby'
                      check (status in ('lobby', 'in_match', 'finished', 'closed')),

  -- Denormalised pointer to the current host. Nullable during the instant
  -- between room creation and the host row existing.
  host_player_id    uuid,

  -- Match configuration, validated by `validate_match_config` on every write.
  config            jsonb       not null default '{}'::jsonb,
  current_match_id  uuid,

  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  last_activity_at  timestamptz not null default now()
);

create index if not exists rooms_code_idx on public.rooms (code);
create index if not exists rooms_activity_idx on public.rooms (last_activity_at)
  where status <> 'closed';


create table if not exists public.teams (
  id          uuid primary key default gen_random_uuid(),
  room_id     uuid        not null references public.rooms (id) on delete cascade,
  slot        smallint    not null check (slot between 0 and 7),
  name        text        not null,
  color       text        not null,
  created_at  timestamptz not null default now(),

  unique (room_id, slot)
);

create index if not exists teams_room_idx on public.teams (room_id);


create table if not exists public.players (
  id            uuid primary key default gen_random_uuid(),

  room_id       uuid        not null references public.rooms (id) on delete cascade,

  -- Supabase anonymous auth user. This is the identity the RPCs check against,
  -- and it is what makes "you cannot submit a guess for another player"
  -- enforceable rather than aspirational.
  user_id       uuid        not null,

  name          text        not null check (char_length(name) between 1 and 16),
  team_id       uuid        references public.teams (id) on delete set null,
  is_ready      boolean     not null default false,

  joined_at     timestamptz not null default now(),
  last_seen_at  timestamptz not null default now(),

  -- Soft delete. A player who leaves keeps their row so their guesses and
  -- scores survive in the standings; `left_at` hides them from the lobby.
  left_at       timestamptz,

  -- One seat per browser per room. Rejoining with the same anon session
  -- reclaims the existing row instead of creating a duplicate, which is the
  -- whole reconnection story.
  unique (room_id, user_id)
);

create index if not exists players_room_idx on public.players (room_id) where left_at is null;
create index if not exists players_team_idx on public.players (team_id) where left_at is null;
create index if not exists players_user_idx on public.players (user_id);

alter table public.rooms
  add constraint rooms_host_player_fk
  foreign key (host_player_id) references public.players (id) on delete set null;


-- -----------------------------------------------------------------------------
-- Matches and rounds
-- -----------------------------------------------------------------------------

create table if not exists public.matches (
  id                uuid primary key default gen_random_uuid(),
  room_id           uuid        not null references public.rooms (id) on delete cascade,

  -- Frozen copy of the room config at kickoff, so a host fiddling with
  -- settings mid-match cannot retroactively change scoring or timings.
  config            jsonb       not null,

  phase             text        not null default 'STAGE_1_INTRO'
                      check (phase in (
                        'STAGE_1_INTRO', 'STAGE_1_PLAYING', 'STAGE_1_RESULTS',
                        'STAGE_2_INTRO', 'STAGE_2_EXPLORING', 'STAGE_2_GUESSING',
                        'STAGE_2_RESULTS', 'FINAL_RESULTS'
                      )),

  stage             smallint    not null default 1 check (stage in (1, 2)),
  -- 1-based within the current stage; 0 while an intro screen is showing.
  round_number      smallint    not null default 0,
  current_round_id  uuid,

  -- The authoritative clock. Clients derive their countdown from these two
  -- timestamps and never write a per-second value back, which keeps realtime
  -- traffic proportional to phase changes rather than to wall-clock seconds.
  phase_started_at  timestamptz not null default now(),
  phase_ends_at     timestamptz,

  status            text        not null default 'active'
                      check (status in ('active', 'finished', 'abandoned')),
  started_at        timestamptz not null default now(),
  finished_at       timestamptz
);

create index if not exists matches_room_idx on public.matches (room_id);
create index if not exists matches_active_idx on public.matches (status) where status = 'active';

alter table public.rooms
  add constraint rooms_current_match_fk
  foreign key (current_match_id) references public.matches (id) on delete set null;


create table if not exists public.rounds (
  id            uuid primary key default gen_random_uuid(),
  match_id      uuid        not null references public.matches (id) on delete cascade,

  stage         smallint    not null check (stage in (1, 2)),
  round_number  smallint    not null check (round_number >= 1),
  -- Position across the whole match (stage 1 rounds, then stage 2). Drives the
  -- RLS rule that hides future rounds from clients.
  ordinal       smallint    not null check (ordinal >= 1),

  -- What the client is allowed to know:
  --   stage 1 -> { "countryCode": "jo" }
  --   stage 2 -> { "mapillaryImageId": "1234567890", "slug": "amman-downtown" }
  payload       jsonb       not null default '{}'::jsonb,

  status        text        not null default 'pending'
                  check (status in ('pending', 'active', 'resolved')),

  started_at    timestamptz,
  ends_at       timestamptz,
  resolved_at   timestamptz,

  -- Answer, revealed only once status = 'resolved'. Until then these are NULL
  -- and the truth lives in round_secrets.
  answer_lat          double precision,
  answer_lng          double precision,
  answer_label        text,
  answer_country_code text,

  unique (match_id, ordinal),
  unique (match_id, stage, round_number)
);

create index if not exists rounds_match_idx on public.rounds (match_id, ordinal);

alter table public.matches
  add constraint matches_current_round_fk
  foreign key (current_round_id) references public.rounds (id) on delete set null;


-- The answer key. No client ever reads this table - not via SELECT, not via
-- realtime, not via a view. Only SECURITY DEFINER functions touch it.
create table if not exists public.round_secrets (
  round_id      uuid primary key references public.rounds (id) on delete cascade,
  lat           double precision not null check (lat between -90 and 90),
  lng           double precision not null check (lng between -180 and 180),
  label         text        not null,
  country_code  text,
  source_slug   text
);


-- -----------------------------------------------------------------------------
-- Guesses
-- -----------------------------------------------------------------------------

-- Public half: enough for the UI to show "3 of 5 players locked in" and, after
-- resolution, everyone's distance and points. Never contains a live pin.
create table if not exists public.guesses (
  id            uuid primary key default gen_random_uuid(),
  round_id      uuid        not null references public.rounds (id) on delete cascade,
  player_id     uuid        not null references public.players (id) on delete cascade,
  team_id       uuid        references public.teams (id) on delete set null,

  locked        boolean     not null default false,
  locked_at     timestamptz,

  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),

  -- Written by resolve_round(); NULL beforehand.
  distance_km   double precision,
  points        integer,
  revealed_lat  double precision,
  revealed_lng  double precision,

  -- One guess per player per round. This single constraint is what makes
  -- duplicate submissions impossible no matter how the client misbehaves.
  unique (round_id, player_id)
);

create index if not exists guesses_round_idx on public.guesses (round_id);
create index if not exists guesses_player_idx on public.guesses (player_id);


-- Private half: the live pin. A player may read their own row (so a reconnect
-- restores their marker) and nobody else's.
create table if not exists public.guess_coords (
  guess_id    uuid primary key references public.guesses (id) on delete cascade,
  lat         double precision not null check (lat between -90 and 90),
  lng         double precision not null check (lng between -180 and 180),
  updated_at  timestamptz not null default now()
);


-- -----------------------------------------------------------------------------
-- Scores
-- -----------------------------------------------------------------------------

create table if not exists public.team_round_scores (
  id              uuid primary key default gen_random_uuid(),
  match_id        uuid        not null references public.matches (id) on delete cascade,
  round_id        uuid        not null references public.rounds (id) on delete cascade,
  team_id         uuid        not null references public.teams (id) on delete cascade,

  stage           smallint    not null check (stage in (1, 2)),
  round_number    smallint    not null,

  points          integer     not null default 0 check (points >= 0),
  distance_km     double precision,
  best_player_id  uuid        references public.players (id) on delete set null,

  created_at      timestamptz not null default now(),

  unique (round_id, team_id)
);

create index if not exists team_round_scores_match_idx on public.team_round_scores (match_id);


-- -----------------------------------------------------------------------------
-- History
-- -----------------------------------------------------------------------------

-- Deliberately minimal: team names, scores, and when it happened. No player
-- identifiers, no IP addresses, no account linkage - there are no accounts.
create table if not exists public.match_results (
  id            uuid primary key default gen_random_uuid(),
  match_id      uuid        not null unique references public.matches (id) on delete cascade,
  room_code     text        not null,
  standings     jsonb       not null,
  config        jsonb       not null,
  total_rounds  smallint    not null,
  finished_at   timestamptz not null default now()
);

create index if not exists match_results_finished_idx on public.match_results (finished_at desc);


-- -----------------------------------------------------------------------------
-- updated_at maintenance
-- -----------------------------------------------------------------------------

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists rooms_touch on public.rooms;
create trigger rooms_touch before update on public.rooms
  for each row execute function public.touch_updated_at();

drop trigger if exists guesses_touch on public.guesses;
create trigger guesses_touch before update on public.guesses
  for each row execute function public.touch_updated_at();
