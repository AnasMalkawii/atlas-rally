-- =============================================================================
-- Atlas Rally - 0003 functions (the authoritative game server)
-- =============================================================================
-- Every function here is SECURITY DEFINER with a pinned search_path. They are
-- the ONLY way game state changes. Clients hold no write grants at all, so a
-- tampered client can call these functions with bad arguments but can never
-- bypass the checks inside them.
--
-- Recurring safety pattern in this file:
--   1. resolve the caller to a player row via auth.uid()
--   2. assert that player's authority (in the room / is the host)
--   3. assert the state transition is legal for the current phase
--   4. only then mutate
-- =============================================================================


-- -----------------------------------------------------------------------------
-- Maths
-- -----------------------------------------------------------------------------

create or replace function public.haversine_km(
  lat1 double precision, lng1 double precision,
  lat2 double precision, lng2 double precision
) returns double precision
language sql
immutable
parallel safe
as $$
  -- Mirrors src/utils/geo.ts. 6371.0088 km = IUGG mean Earth radius.
  select 2 * 6371.0088 * asin(
    least(1.0, sqrt(
      power(sin(radians(lat2 - lat1) / 2), 2) +
      cos(radians(lat1)) * cos(radians(lat2)) *
      power(sin(radians(lng2 - lng1) / 2), 2)
    ))
  );
$$;


create or replace function public.score_points(
  p_distance_km double precision,
  p_stage smallint
) returns integer
language plpgsql
immutable
parallel safe
as $$
declare
  -- ATLAS_RALLY_SCORING_CONSTANTS
  -- Mirrored from src/config/game.ts. src/utils/scoring.parity.test.ts parses
  -- this block and fails the build if the two ever drift apart.
  c_max_points    constant integer          := 5000;
  c_min_points    constant integer          := 10;
  c_s1_perfect_km constant double precision := 50;
  c_s1_scale_km   constant double precision := 1600;
  c_s2_perfect_km constant double precision := 25;
  c_s2_scale_km   constant double precision := 1400;

  v_perfect double precision;
  v_scale   double precision;
  v_points  integer;
begin
  if p_distance_km is null or p_distance_km < 0 or p_distance_km = 'NaN'::double precision then
    return 0;
  end if;

  if p_stage = 1 then
    v_perfect := c_s1_perfect_km;
    v_scale   := c_s1_scale_km;
  else
    v_perfect := c_s2_perfect_km;
    v_scale   := c_s2_scale_km;
  end if;

  if p_distance_km <= v_perfect then
    return c_max_points;
  end if;

  v_points := round(c_max_points * exp(-(p_distance_km - v_perfect) / v_scale));

  if v_points < c_min_points then
    return 0;
  end if;

  return v_points;
end;
$$;


-- -----------------------------------------------------------------------------
-- Identity helpers
-- -----------------------------------------------------------------------------

-- Returns the caller's active player row in a room, or NULL.
create or replace function public.current_player(p_room_id uuid)
returns public.players
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.*
  from public.players p
  where p.room_id = p_room_id
    and p.user_id = auth.uid()
    and p.left_at is null
  limit 1;
$$;


create or replace function public.assert_room_member(p_room_id uuid)
returns public.players
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_player public.players;
begin
  if auth.uid() is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;

  v_player := public.current_player(p_room_id);

  if v_player.id is null then
    raise exception 'You are not in this room' using errcode = '42501';
  end if;

  return v_player;
end;
$$;


create or replace function public.assert_host(p_room_id uuid)
returns public.players
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_player public.players;
  v_host   uuid;
begin
  v_player := public.assert_room_member(p_room_id);

  select host_player_id into v_host from public.rooms where id = p_room_id;

  if v_host is distinct from v_player.id then
    raise exception 'Only the host can do that' using errcode = '42501';
  end if;

  return v_player;
end;
$$;


-- Trivial, but it gives clients a single authoritative clock reading to
-- calibrate against so countdowns agree across devices.
create or replace function public.server_time()
returns timestamptz
language sql
stable
as $$ select now(); $$;


-- -----------------------------------------------------------------------------
-- Validation
-- -----------------------------------------------------------------------------

-- Normalises and bounds-checks a match config. Mirrors validateMatchConfig in
-- src/utils/validation.ts; this copy is the one that actually matters.
create or replace function public.validate_match_config(p_config jsonb)
returns jsonb
language plpgsql
immutable
as $$
declare
  v jsonb := coalesce(p_config, '{}'::jsonb);

  v_s1_rounds   integer := coalesce((v ->> 'stageOneRounds')::integer, 5);
  v_s2_rounds   integer := coalesce((v ->> 'stageTwoRounds')::integer, 5);
  v_s1_guess    integer := coalesce((v ->> 'stageOneGuessSeconds')::integer, 30);
  v_s2_mode     text    := coalesce(v ->> 'stageTwoTimerMode', 'split');
  v_s2_explore  integer := coalesce((v ->> 'stageTwoExploreSeconds')::integer, 30);
  v_s2_guess    integer := coalesce((v ->> 'stageTwoGuessSeconds')::integer, 15);
  v_results     integer := coalesce((v ->> 'resultsSeconds')::integer, 12);
  v_intro       integer := coalesce((v ->> 'introSeconds')::integer, 5);
  v_auto        boolean := coalesce((v ->> 'autoAdvance')::boolean, true);
  v_team_mode   text    := coalesce(v ->> 'teamScoringMode', 'best');
begin
  if v_s1_rounds < 1 or v_s1_rounds > 15 then
    raise exception 'Stage 1 rounds must be between 1 and 15';
  end if;
  if v_s2_rounds < 0 or v_s2_rounds > 15 then
    raise exception 'Stage 2 rounds must be between 0 and 15';
  end if;
  if v_s1_guess < 5 or v_s1_guess > 300 then
    raise exception 'Stage 1 timer must be between 5 and 300 seconds';
  end if;
  if v_s2_mode not in ('split', 'combined') then
    raise exception 'Invalid stageTwoTimerMode';
  end if;
  if v_s2_explore < 10 or v_s2_explore > 600 then
    raise exception 'Exploration time must be between 10 and 600 seconds';
  end if;
  if v_s2_guess < 5 or v_s2_guess > 300 then
    raise exception 'Stage 2 guess time must be between 5 and 300 seconds';
  end if;
  if v_results < 3 or v_results > 60 then
    raise exception 'Results time must be between 3 and 60 seconds';
  end if;
  if v_intro < 0 or v_intro > 30 then
    raise exception 'Intro time must be between 0 and 30 seconds';
  end if;
  if v_team_mode not in ('best', 'average', 'sum') then
    raise exception 'Invalid teamScoringMode';
  end if;

  -- Rebuild rather than merge: unknown keys from a tampered client are dropped
  -- instead of being persisted into the match config.
  return jsonb_build_object(
    'stageOneRounds', v_s1_rounds,
    'stageTwoRounds', v_s2_rounds,
    'stageOneGuessSeconds', v_s1_guess,
    'stageTwoTimerMode', v_s2_mode,
    'stageTwoExploreSeconds', v_s2_explore,
    'stageTwoGuessSeconds', v_s2_guess,
    'resultsSeconds', v_results,
    'introSeconds', v_intro,
    'autoAdvance', v_auto,
    'teamScoringMode', v_team_mode
  );
end;
$$;


create or replace function public.sanitize_name(p_name text, p_max integer default 16)
returns text
language plpgsql
immutable
as $$
declare
  v text;
begin
  -- Strip control chars, zero-width characters and bidi overrides, collapse
  -- whitespace. Matches sanitizeName() in src/utils/validation.ts.
  v := regexp_replace(coalesce(p_name, ''), '[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]', '', 'g');
  v := btrim(regexp_replace(v, '\s+', ' ', 'g'));

  if char_length(v) = 0 then
    raise exception 'Name cannot be empty';
  end if;

  return left(v, p_max);
end;
$$;


-- -----------------------------------------------------------------------------
-- Room lifecycle
-- -----------------------------------------------------------------------------

create or replace function public.gen_room_code()
returns text
language plpgsql
volatile
as $$
declare
  -- No O/0 and no I/1/L: room codes get read aloud and typed from photos.
  c_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_code text;
  v_try  integer := 0;
begin
  loop
    v_code := '';
    for i in 1..6 loop
      v_code := v_code || substr(c_alphabet, 1 + floor(random() * length(c_alphabet))::integer, 1);
    end loop;

    -- Codes are reusable once a room closes, so only live rooms block a code.
    exit when not exists (
      select 1 from public.rooms
      where code = v_code and status <> 'closed'
    );

    v_try := v_try + 1;
    if v_try > 40 then
      raise exception 'Could not allocate a room code, please try again';
    end if;
  end loop;

  return v_code;
end;
$$;


create or replace function public.create_room(p_player_name text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_room_id   uuid;
  v_code      text;
  v_player_id uuid;
  v_name      text;
  v_team_id   uuid;
  c_default_config constant jsonb := public.validate_match_config('{}'::jsonb);
  c_team_names constant text[] := array[
    'North Star', 'Red Meridian', 'Green Compass', 'Amber Dune',
    'Violet Summit', 'Teal Current', 'Pink Horizon', 'Orange Basin'
  ];
  c_team_colors constant text[] := array[
    '#38bdf8', '#fb7185', '#4ade80', '#fbbf24',
    '#a78bfa', '#2dd4bf', '#f472b6', '#fb923c'
  ];
begin
  if auth.uid() is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;

  v_name := public.sanitize_name(p_player_name, 16);
  v_code := public.gen_room_code();

  insert into public.rooms (code, config)
  values (v_code, c_default_config)
  returning id into v_room_id;

  -- Two teams by default: enough to be a competition immediately, few enough
  -- that a host with three friends does not have to delete six empty teams.
  for i in 1..2 loop
    insert into public.teams (room_id, slot, name, color)
    values (v_room_id, i - 1, c_team_names[i], c_team_colors[i])
    returning id into v_team_id;

    if i = 1 then
      -- The host lands in the first team so the lobby is never empty.
      insert into public.players (room_id, user_id, name, team_id)
      values (v_room_id, auth.uid(), v_name, v_team_id)
      returning id into v_player_id;
    end if;
  end loop;

  update public.rooms set host_player_id = v_player_id where id = v_room_id;

  return jsonb_build_object(
    'roomId', v_room_id,
    'code', v_code,
    'playerId', v_player_id
  );
end;
$$;


-- Lightweight pre-join lookup so the join screen can say "Room not found"
-- without granting the caller any read access to rooms they are not in.
create or replace function public.find_room_by_code(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_room    public.rooms;
  v_players integer;
begin
  select * into v_room
  from public.rooms
  where code = upper(btrim(coalesce(p_code, '')))
    and status <> 'closed';

  if v_room.id is null then
    return jsonb_build_object('found', false);
  end if;

  select count(*) into v_players
  from public.players where room_id = v_room.id and left_at is null;

  return jsonb_build_object(
    'found', true,
    'roomId', v_room.id,
    'code', v_room.code,
    'status', v_room.status,
    'playerCount', v_players,
    -- A player who already has a seat here can rejoin even mid-match.
    'isMember', exists (
      select 1 from public.players
      where room_id = v_room.id and user_id = auth.uid() and left_at is null
    )
  );
end;
$$;


create or replace function public.join_room(p_code text, p_player_name text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_room      public.rooms;
  v_name      text;
  v_player    public.players;
  v_player_id uuid;
  v_count     integer;
begin
  if auth.uid() is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;

  v_name := public.sanitize_name(p_player_name, 16);

  select * into v_room
  from public.rooms
  where code = upper(btrim(coalesce(p_code, '')))
    and status <> 'closed'
  for update;

  if v_room.id is null then
    raise exception 'Room not found' using errcode = 'P0002';
  end if;

  -- Reconnect path: an existing seat is reclaimed rather than duplicated.
  select * into v_player
  from public.players
  where room_id = v_room.id and user_id = auth.uid();

  if v_player.id is not null then
    update public.players
    set name = v_name, left_at = null, last_seen_at = now()
    where id = v_player.id;

    update public.rooms set last_activity_at = now() where id = v_room.id;

    return jsonb_build_object(
      'roomId', v_room.id, 'code', v_room.code,
      'playerId', v_player.id, 'rejoined', true
    );
  end if;

  -- New player. Late joins are only allowed while the room is in the lobby;
  -- letting someone walk in at round 4 would corrupt the standings.
  if v_room.status <> 'lobby' then
    raise exception 'That match has already started' using errcode = '55000';
  end if;

  select count(*) into v_count
  from public.players where room_id = v_room.id and left_at is null;

  if v_count >= 24 then
    raise exception 'This room is full (24 players maximum)' using errcode = '55000';
  end if;

  insert into public.players (room_id, user_id, name)
  values (v_room.id, auth.uid(), v_name)
  returning id into v_player_id;

  update public.rooms set last_activity_at = now() where id = v_room.id;

  return jsonb_build_object(
    'roomId', v_room.id, 'code', v_room.code,
    'playerId', v_player_id, 'rejoined', false
  );
end;
$$;


-- Promote the longest-present connected player when the host goes missing.
-- Called opportunistically from heartbeat(), so recovery needs no cron job.
create or replace function public.maybe_migrate_host(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_room       public.rooms;
  v_host       public.players;
  v_new_host   uuid;
  c_grace_secs constant integer := 45;
begin
  select * into v_room from public.rooms where id = p_room_id for update;
  if v_room.id is null then return; end if;

  select * into v_host from public.players where id = v_room.host_player_id;

  -- Still here, or still inside the grace window: leave the crown alone. A
  -- phone locking its screen must not cost someone the room.
  if v_host.id is not null
     and v_host.left_at is null
     and v_host.last_seen_at > now() - make_interval(secs => c_grace_secs)
  then
    return;
  end if;

  select id into v_new_host
  from public.players
  where room_id = p_room_id
    and left_at is null
    and last_seen_at > now() - make_interval(secs => c_grace_secs)
    and id is distinct from v_room.host_player_id
  order by joined_at
  limit 1;

  if v_new_host is not null then
    update public.rooms set host_player_id = v_new_host where id = p_room_id;
  elsif v_host.id is null or v_host.left_at is not null then
    -- Nobody is left at all. Close the room rather than leaving a ghost.
    update public.rooms set status = 'closed' where id = p_room_id;
  end if;
end;
$$;


create or replace function public.heartbeat(p_room_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_player public.players;
begin
  v_player := public.assert_room_member(p_room_id);

  update public.players set last_seen_at = now() where id = v_player.id;
  update public.rooms set last_activity_at = now() where id = p_room_id;

  perform public.maybe_migrate_host(p_room_id);

  return jsonb_build_object('serverTime', now(), 'playerId', v_player.id);
end;
$$;


create or replace function public.leave_room(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_player public.players;
begin
  v_player := public.assert_room_member(p_room_id);

  update public.players
  set left_at = now(), team_id = null, is_ready = false
  where id = v_player.id;

  perform public.maybe_migrate_host(p_room_id);
end;
$$;


-- -----------------------------------------------------------------------------
-- Lobby actions
-- -----------------------------------------------------------------------------

create or replace function public.set_ready(p_room_id uuid, p_ready boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_player public.players;
begin
  v_player := public.assert_room_member(p_room_id);

  if v_player.team_id is null and coalesce(p_ready, false) then
    raise exception 'Join a team before readying up' using errcode = '55000';
  end if;

  update public.players set is_ready = coalesce(p_ready, false) where id = v_player.id;
end;
$$;


create or replace function public.join_team(p_team_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_team   public.teams;
  v_player public.players;
  v_count  integer;
  v_status text;
begin
  select * into v_team from public.teams where id = p_team_id;
  if v_team.id is null then
    raise exception 'Team not found' using errcode = 'P0002';
  end if;

  v_player := public.assert_room_member(v_team.room_id);

  select status into v_status from public.rooms where id = v_team.room_id;
  if v_status <> 'lobby' then
    raise exception 'Teams are locked once the match starts' using errcode = '55000';
  end if;

  -- Counted inside the same transaction that inserts, and teams are locked
  -- FOR UPDATE, so two players racing for the last seat cannot both win.
  perform 1 from public.teams where id = p_team_id for update;

  select count(*) into v_count
  from public.players
  where team_id = p_team_id and left_at is null;

  if v_count >= 3 then
    raise exception 'That team is full (3 players maximum)' using errcode = '55000';
  end if;

  update public.players
  set team_id = p_team_id, is_ready = false
  where id = v_player.id;
end;
$$;


create or replace function public.leave_team(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_player public.players;
begin
  v_player := public.assert_room_member(p_room_id);
  update public.players set team_id = null, is_ready = false where id = v_player.id;
end;
$$;


create or replace function public.set_team_count(p_room_id uuid, p_count integer)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_current integer;
  v_status  text;
  c_team_names constant text[] := array[
    'North Star', 'Red Meridian', 'Green Compass', 'Amber Dune',
    'Violet Summit', 'Teal Current', 'Pink Horizon', 'Orange Basin'
  ];
  c_team_colors constant text[] := array[
    '#38bdf8', '#fb7185', '#4ade80', '#fbbf24',
    '#a78bfa', '#2dd4bf', '#f472b6', '#fb923c'
  ];
begin
  perform public.assert_host(p_room_id);

  select status into v_status from public.rooms where id = p_room_id;
  if v_status <> 'lobby' then
    raise exception 'Teams are locked once the match starts' using errcode = '55000';
  end if;

  if p_count is null or p_count < 1 or p_count > 8 then
    raise exception 'Choose between 1 and 8 teams';
  end if;

  select count(*) into v_current from public.teams where room_id = p_room_id;

  while v_current < p_count loop
    insert into public.teams (room_id, slot, name, color)
    values (p_room_id, v_current, c_team_names[v_current + 1], c_team_colors[v_current + 1]);
    v_current := v_current + 1;
  end loop;

  while v_current > p_count loop
    -- Players on a removed team fall back to unassigned rather than vanishing.
    update public.players
    set team_id = null, is_ready = false
    where team_id in (select id from public.teams where room_id = p_room_id and slot = v_current - 1);

    delete from public.teams where room_id = p_room_id and slot = v_current - 1;
    v_current := v_current - 1;
  end loop;
end;
$$;


create or replace function public.rename_team(p_team_id uuid, p_name text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_team public.teams;
begin
  select * into v_team from public.teams where id = p_team_id;
  if v_team.id is null then
    raise exception 'Team not found' using errcode = 'P0002';
  end if;

  perform public.assert_host(v_team.room_id);

  update public.teams set name = public.sanitize_name(p_name, 18) where id = p_team_id;
end;
$$;


create or replace function public.assign_player_to_team(p_player_id uuid, p_team_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_target public.players;
  v_team   public.teams;
  v_count  integer;
  v_status text;
begin
  select * into v_target from public.players where id = p_player_id and left_at is null;
  if v_target.id is null then
    raise exception 'Player not found' using errcode = 'P0002';
  end if;

  perform public.assert_host(v_target.room_id);

  select status into v_status from public.rooms where id = v_target.room_id;
  if v_status <> 'lobby' then
    raise exception 'Teams are locked once the match starts' using errcode = '55000';
  end if;

  if p_team_id is null then
    update public.players set team_id = null, is_ready = false where id = p_player_id;
    return;
  end if;

  select * into v_team from public.teams where id = p_team_id for update;
  if v_team.id is null or v_team.room_id <> v_target.room_id then
    raise exception 'That team is not in this room' using errcode = '42501';
  end if;

  select count(*) into v_count
  from public.players where team_id = p_team_id and left_at is null;

  if v_count >= 3 then
    raise exception 'That team is full (3 players maximum)' using errcode = '55000';
  end if;

  update public.players set team_id = p_team_id, is_ready = false where id = p_player_id;
end;
$$;


create or replace function public.kick_player(p_player_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_target public.players;
  v_host   public.players;
begin
  select * into v_target from public.players where id = p_player_id;
  if v_target.id is null then
    raise exception 'Player not found' using errcode = 'P0002';
  end if;

  v_host := public.assert_host(v_target.room_id);

  if v_host.id = v_target.id then
    raise exception 'You cannot kick yourself - leave the room instead' using errcode = '55000';
  end if;

  update public.players
  set left_at = now(), team_id = null, is_ready = false
  where id = p_player_id;
end;
$$;


create or replace function public.update_room_config(p_room_id uuid, p_config jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_config jsonb;
  v_status text;
begin
  perform public.assert_host(p_room_id);

  select status into v_status from public.rooms where id = p_room_id;
  if v_status <> 'lobby' then
    raise exception 'Settings are locked once the match starts' using errcode = '55000';
  end if;

  v_config := public.validate_match_config(p_config);

  update public.rooms set config = v_config, last_activity_at = now() where id = p_room_id;

  return v_config;
end;
$$;
