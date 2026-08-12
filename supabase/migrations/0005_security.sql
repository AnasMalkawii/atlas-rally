-- =============================================================================
-- Atlas Rally - 0005 security (RLS, grants, realtime)
-- =============================================================================
-- The security model in one sentence:
--
--   Clients may READ the parts of their own room that are not secret, and may
--   WRITE nothing at all; every mutation goes through a SECURITY DEFINER
--   function that re-derives who the caller is from auth.uid().
--
-- Consequences worth stating explicitly, because the brief asked for each:
--   * cannot submit after the deadline  -> submit_guess checks round.ends_at
--                                          and round.status
--   * cannot submit for another player  -> the player row is resolved from
--                                          auth.uid(), never from an argument
--   * cannot modify a locked guess      -> submit_guess rejects locked rows
--   * cannot change the answer          -> round_secrets has no policy at all,
--                                          so it is unreadable and unwritable
--   * cannot start rounds unless host   -> assert_host() on every host action
--   * cannot modify another team's score-> team_round_scores has no write path
-- =============================================================================


-- -----------------------------------------------------------------------------
-- Membership helper
-- -----------------------------------------------------------------------------

-- SECURITY DEFINER so that policies on `players` can call it without
-- recursively re-evaluating the policy they are part of.
create or replace function public.is_room_member(p_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.players
    where room_id = p_room_id
      and user_id = auth.uid()
      and left_at is null
  );
$$;


-- How far through the match rounds may be revealed. Rounds beyond this are
-- invisible, so nobody can read ahead to see which flags are coming.
create or replace function public.match_visible_ordinal(p_match_id uuid)
returns integer
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case
           when m.stage = 1 then m.round_number
           else coalesce((m.config ->> 'stageOneRounds')::integer, 0) + m.round_number
         end
  from public.matches m
  where m.id = p_match_id;
$$;


-- -----------------------------------------------------------------------------
-- Enable RLS everywhere
-- -----------------------------------------------------------------------------

alter table public.rooms             enable row level security;
alter table public.teams             enable row level security;
alter table public.players           enable row level security;
alter table public.matches           enable row level security;
alter table public.rounds            enable row level security;
alter table public.round_secrets     enable row level security;
alter table public.guesses           enable row level security;
alter table public.guess_coords      enable row level security;
alter table public.team_round_scores enable row level security;
alter table public.match_results     enable row level security;
alter table public.countries         enable row level security;
alter table public.street_locations  enable row level security;


-- -----------------------------------------------------------------------------
-- Read policies
-- -----------------------------------------------------------------------------
-- Note the complete absence of INSERT / UPDATE / DELETE policies below. With
-- RLS enabled and no permissive write policy, every direct write from a client
-- is denied. That is intentional and is the backbone of the whole design.

drop policy if exists rooms_select on public.rooms;
create policy rooms_select on public.rooms
  for select to authenticated
  using (public.is_room_member(id));

drop policy if exists teams_select on public.teams;
create policy teams_select on public.teams
  for select to authenticated
  using (public.is_room_member(room_id));

drop policy if exists players_select on public.players;
create policy players_select on public.players
  for select to authenticated
  using (public.is_room_member(room_id));

drop policy if exists matches_select on public.matches;
create policy matches_select on public.matches
  for select to authenticated
  using (public.is_room_member(room_id));

-- Rounds are visible only up to the one currently being played. The answer
-- columns on this table stay NULL until resolve_round() reveals them.
drop policy if exists rounds_select on public.rounds;
create policy rounds_select on public.rounds
  for select to authenticated
  using (
    exists (
      select 1 from public.matches m
      where m.id = rounds.match_id
        and public.is_room_member(m.room_id)
    )
    and rounds.ordinal <= coalesce(public.match_visible_ordinal(rounds.match_id), 0)
  );

-- Guess metadata is shared so the UI can show who has locked in. The actual
-- coordinates live in guess_coords and are not covered by this.
drop policy if exists guesses_select on public.guesses;
create policy guesses_select on public.guesses
  for select to authenticated
  using (
    exists (
      select 1
      from public.rounds r
      join public.matches m on m.id = r.match_id
      where r.id = guesses.round_id
        and public.is_room_member(m.room_id)
    )
  );

-- A player may read back only their own pin, which is what makes a mid-round
-- refresh restore the marker they had placed.
drop policy if exists guess_coords_select_own on public.guess_coords;
create policy guess_coords_select_own on public.guess_coords
  for select to authenticated
  using (
    exists (
      select 1
      from public.guesses g
      join public.players p on p.id = g.player_id
      where g.id = guess_coords.guess_id
        and p.user_id = auth.uid()
    )
  );

drop policy if exists team_round_scores_select on public.team_round_scores;
create policy team_round_scores_select on public.team_round_scores
  for select to authenticated
  using (
    exists (
      select 1 from public.matches m
      where m.id = team_round_scores.match_id
        and public.is_room_member(m.room_id)
    )
  );

-- Completed matches are readable by any signed-in client so a "recent games"
-- view is possible. The rows contain team names and numbers only.
drop policy if exists match_results_select on public.match_results;
create policy match_results_select on public.match_results
  for select to authenticated
  using (true);

-- countries, street_locations and round_secrets deliberately get NO policies.
-- With RLS on and no policy, they are invisible to every client role. Only the
-- SECURITY DEFINER functions can read them, which is precisely what keeps the
-- answer key out of the browser.


-- -----------------------------------------------------------------------------
-- Table privileges
-- -----------------------------------------------------------------------------
-- Supabase grants broadly to anon/authenticated by default. Narrow it: reads
-- are mediated by the policies above, writes are revoked outright so a missing
-- policy can never become a silent write path.

revoke all on public.rooms, public.teams, public.players, public.matches,
               public.rounds, public.round_secrets, public.guesses,
               public.guess_coords, public.team_round_scores,
               public.match_results, public.countries, public.street_locations
  from anon, authenticated;

grant select on public.rooms, public.teams, public.players, public.matches,
                public.rounds, public.guesses, public.guess_coords,
                public.team_round_scores, public.match_results
  to authenticated;


-- -----------------------------------------------------------------------------
-- Function privileges
-- -----------------------------------------------------------------------------
-- Internal helpers must not be callable over the wire. `resolve_round` in
-- particular would reveal an answer early if a client could invoke it.

revoke all on function
  public.resolve_round(uuid),
  public.advance_match_phase(uuid),
  public.activate_round(uuid, smallint, smallint),
  public.generate_rounds(uuid, jsonb),
  public.finalize_match(uuid),
  public.maybe_migrate_host(uuid),
  public.current_player(uuid),
  public.assert_room_member(uuid),
  public.assert_host(uuid),
  public.gen_room_code(),
  public.sanitize_name(text, integer)
  from public, anon, authenticated;

-- `is_room_member` and `match_visible_ordinal` are the exception: they appear
-- inside the RLS policies below, and a policy expression is evaluated with the
-- *querying* role's privileges. Without EXECUTE, every SELECT would fail with
-- "permission denied for function is_room_member". Exposing them costs
-- nothing - they answer "am I in this room" and "which round are we on", both
-- of which the caller already knows.
grant execute on function
  public.is_room_member(uuid),
  public.match_visible_ordinal(uuid)
  to authenticated;

-- The actual client-facing API surface.
grant execute on function
  public.create_room(text),
  public.join_room(text, text),
  public.find_room_by_code(text),
  public.leave_room(uuid),
  public.heartbeat(uuid),
  public.set_ready(uuid, boolean),
  public.join_team(uuid),
  public.leave_team(uuid),
  public.set_team_count(uuid, integer),
  public.rename_team(uuid, text),
  public.assign_player_to_team(uuid, uuid),
  public.kick_player(uuid),
  public.update_room_config(uuid, jsonb),
  public.start_match(uuid),
  public.submit_guess(uuid, double precision, double precision, boolean),
  public.tick_match(uuid),
  public.host_advance(uuid),
  public.reroll_street_round(uuid),
  public.return_to_lobby(uuid),
  public.server_time()
  to authenticated;

-- Pure maths, safe to expose (and handy for debugging).
grant execute on function
  public.haversine_km(double precision, double precision, double precision, double precision),
  public.score_points(double precision, smallint),
  public.validate_match_config(jsonb)
  to authenticated;


-- -----------------------------------------------------------------------------
-- Realtime
-- -----------------------------------------------------------------------------
-- Clients subscribe to postgres_changes on these tables. RLS is applied to
-- realtime payloads too, so the same policies that protect SELECT also protect
-- the change stream - a future round's flag is not broadcast to anybody.
--
-- REPLICA IDENTITY FULL makes the old row available on UPDATE/DELETE, which
-- Realtime needs to evaluate RLS against deletions.

alter table public.rooms             replica identity full;
alter table public.teams             replica identity full;
alter table public.players           replica identity full;
alter table public.matches           replica identity full;
alter table public.rounds            replica identity full;
alter table public.guesses           replica identity full;
alter table public.team_round_scores replica identity full;

do $$
begin
  -- Supabase ships this publication; create it only if somebody dropped it.
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
end
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'rooms', 'teams', 'players', 'matches', 'rounds', 'guesses', 'team_round_scores'
  ]
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end
$$;
