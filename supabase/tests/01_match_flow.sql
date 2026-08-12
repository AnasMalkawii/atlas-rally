-- =============================================================================
-- Atlas Rally - end-to-end database test
-- =============================================================================
-- Plays a complete match through the real RPCs as three separate anonymous
-- users. This is the test that proves the MVP flow holds against the actual
-- authoritative engine rather than a TypeScript approximation of it.
--
-- Run with: bash supabase/tests/run.sh    (needs Docker, nothing else)
--
-- Roles
-- -----
-- The script runs as the database owner by default, because it needs to peek
-- at round_secrets to construct "correct" guesses and to force deadlines past.
-- Identity for the RPCs comes from auth.uid(), which the shim reads from a
-- session variable - so switching player is `set_config('request.jwt.claim.sub')`,
-- independent of the SQL role.
--
-- Wherever the point of a check is Row Level Security, the script explicitly
-- drops into the `authenticated` role first, exactly as a browser would be.
--
-- Every check raises on failure, and ON_ERROR_STOP turns that into a non-zero
-- exit code.
-- =============================================================================

\set ON_ERROR_STOP on
\timing off

drop table if exists _t;
create table _t (k text primary key, v text);
grant all on _t to authenticated;

-- Three fixed anonymous users, standing in for three browsers.
\set HOST '11111111-1111-4111-8111-111111111111'
\set ALI  '22222222-2222-4222-8222-222222222222'
\set SARA '33333333-3333-4333-8333-333333333333'
\set OMAR '44444444-4444-4444-8444-444444444444'

\echo ''
\echo '=== Atlas Rally: end-to-end match ==='

-- Stage 2 needs imagery. Simulate what `npm run seed:mapillary` writes.
update public.street_locations
set mapillary_image_id = 'test-image-' || slug
where slug in (
  'amman-downtown', 'paris-marais', 'tokyo-shibuya',
  'new-york-midtown', 'cape-town-cbd', 'sydney-cbd', 'lima-miraflores'
);


-- =============================================================================
-- 1. Host creates a room
-- =============================================================================
select set_config('request.jwt.claim.sub', :'HOST', false) \gset _

insert into _t (k, v)
select 'room_id', (public.create_room('Anas') ->> 'roomId');

insert into _t (k, v)
select 'code', code from public.rooms
where id = (select v from _t where k = 'room_id')::uuid;

insert into _t (k, v)
select 'host_player', id::text from public.players
where room_id = (select v from _t where k = 'room_id')::uuid
  and user_id = :'HOST'::uuid;

do $$
declare
  v_room_id uuid := (select v from _t where k = 'room_id')::uuid;
  v_code    text := (select v from _t where k = 'code');
begin
  if v_room_id is null then raise exception 'create_room returned no room'; end if;

  if v_code !~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$' then
    raise exception 'Room code % is not in the unambiguous alphabet', v_code;
  end if;

  if (select count(*) from public.teams where room_id = v_room_id) <> 2 then
    raise exception 'Expected 2 default teams';
  end if;

  if not exists (
    select 1 from public.players
    where room_id = v_room_id and user_id = auth.uid() and team_id is not null
  ) then
    raise exception 'Host was not seated on a team';
  end if;

  raise notice 'room % created, host seated', v_code;
end
$$;


-- =============================================================================
-- 2. Two friends join and pick teams
-- =============================================================================
insert into _t (k, v)
select 'team_a', id::text from public.teams
where room_id = (select v from _t where k = 'room_id')::uuid and slot = 0;

insert into _t (k, v)
select 'team_b', id::text from public.teams
where room_id = (select v from _t where k = 'room_id')::uuid and slot = 1;

do $$
declare
  v_code   text := (select v from _t where k = 'code');
  v_team_a uuid := (select v from _t where k = 'team_a')::uuid;
  v_team_b uuid := (select v from _t where k = 'team_b')::uuid;
  v_room   uuid := (select v from _t where k = 'room_id')::uuid;
begin
  perform set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false);
  perform public.join_room(v_code, 'Ali');
  perform public.join_team(v_team_a);

  perform set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', false);
  perform public.join_room(v_code, 'Sara');
  perform public.join_team(v_team_b);
  perform public.set_ready(v_room, true);

  if (select count(*) from public.players where room_id = v_room and left_at is null) <> 3 then
    raise exception 'Expected 3 players in the room';
  end if;
  if (select count(*) from public.players where team_id = v_team_a and left_at is null) <> 2 then
    raise exception 'Team A should hold 2 players';
  end if;

  raise notice '3 players across 2 teams';
end
$$;


-- =============================================================================
-- 3. Host-only actions are refused for everyone else
-- =============================================================================
do $$
declare
  v_room uuid := (select v from _t where k = 'room_id')::uuid;
  v_ok   boolean;
begin
  perform set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false);

  v_ok := false;
  begin perform public.start_match(v_room); v_ok := true; exception when others then null; end;
  if v_ok then raise exception 'SECURITY: a non-host started the match'; end if;

  v_ok := false;
  begin
    perform public.update_room_config(v_room, '{"stageOneRounds": 15}'::jsonb);
    v_ok := true;
  exception when others then null; end;
  if v_ok then raise exception 'SECURITY: a non-host changed the config'; end if;

  v_ok := false;
  begin
    perform public.kick_player((select v from _t where k = 'host_player')::uuid);
    v_ok := true;
  exception when others then null; end;
  if v_ok then raise exception 'SECURITY: a non-host kicked a player'; end if;

  v_ok := false;
  begin
    perform public.set_team_count(v_room, 8);
    v_ok := true;
  exception when others then null; end;
  if v_ok then raise exception 'SECURITY: a non-host changed the team count'; end if;

  raise notice 'host-only actions refused for non-hosts';
end
$$;

-- Now as a real browser would connect, to exercise RLS itself.
set role authenticated;

do $$
declare
  v_room uuid := (select v from _t where k = 'room_id')::uuid;
begin
  perform set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false);

  -- Direct writes: RLS with no write policy makes these affect zero rows.
  begin
    update public.players set is_ready = true where room_id = v_room;
    if found then raise exception 'SECURITY: a direct UPDATE on players succeeded'; end if;
  exception
    when insufficient_privilege then null;  -- also acceptable
  end;

  begin
    delete from public.teams where room_id = v_room;
    if found then raise exception 'SECURITY: a direct DELETE on teams succeeded'; end if;
  exception
    when insufficient_privilege then null;
  end;

  -- The answer key must be completely unreadable.
  begin
    perform 1 from public.countries limit 1;
    raise exception 'SECURITY: the countries answer key was readable';
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform 1 from public.round_secrets limit 1;
    raise exception 'SECURITY: round_secrets was readable';
  exception
    when insufficient_privilege then null;
  end;

  raise notice 'direct writes blocked; answer key unreadable';
end
$$;

reset role;


-- =============================================================================
-- 4. Configure and start
-- =============================================================================
select set_config('request.jwt.claim.sub', :'HOST', false) \gset _

select public.update_room_config(
  (select v from _t where k = 'room_id')::uuid,
  jsonb_build_object(
    'stageOneRounds', 2,
    'stageTwoRounds', 1,
    'stageOneGuessSeconds', 5,
    'stageTwoTimerMode', 'split',
    'stageTwoExploreSeconds', 10,
    'stageTwoGuessSeconds', 5,
    'resultsSeconds', 3,
    'introSeconds', 0,
    'autoAdvance', true,
    'teamScoringMode', 'best'
  )
) \gset _

do $$
declare
  v_room uuid := (select v from _t where k = 'room_id')::uuid;
  v_ok boolean;
begin
  -- Configuration is bounds-checked, not merely stored.
  v_ok := false;
  begin
    perform public.update_room_config(v_room, '{"stageOneRounds": 999}'::jsonb);
    v_ok := true;
  exception when others then null; end;
  if v_ok then raise exception 'VALIDATION: 999 rounds was accepted'; end if;

  v_ok := false;
  begin
    perform public.update_room_config(v_room, '{"stageOneGuessSeconds": 1}'::jsonb);
    v_ok := true;
  exception when others then null; end;
  if v_ok then raise exception 'VALIDATION: a 1-second timer was accepted'; end if;

  v_ok := false;
  begin
    perform public.update_room_config(v_room, '{"teamScoringMode": "cheat"}'::jsonb);
    v_ok := true;
  exception when others then null; end;
  if v_ok then raise exception 'VALIDATION: an unknown scoring mode was accepted'; end if;

  raise notice 'config validation rejects out-of-range values';
end
$$;

insert into _t (k, v)
select 'match_id', (public.start_match((select v from _t where k = 'room_id')::uuid) ->> 'matchId');

do $$
declare
  v_match uuid := (select v from _t where k = 'match_id')::uuid;
begin
  if (select count(*) from public.rounds where match_id = v_match) <> 3 then
    raise exception 'Expected 3 rounds, got %',
      (select count(*) from public.rounds where match_id = v_match);
  end if;

  if (select count(*) from public.round_secrets rs
      join public.rounds r on r.id = rs.round_id
      where r.match_id = v_match) <> 3 then
    raise exception 'Expected 3 hidden answers';
  end if;

  -- No country may repeat inside one match.
  if (select count(distinct rs.country_code) from public.round_secrets rs
      join public.rounds r on r.id = rs.round_id
      where r.match_id = v_match and r.stage = 1) <> 2 then
    raise exception 'A country repeated within a single match';
  end if;

  -- Stage 2 rounds carry an image id and no coordinates.
  if exists (
    select 1 from public.rounds
    where match_id = v_match and stage = 2 and payload ->> 'mapillaryImageId' is null
  ) then
    raise exception 'A stage 2 round has no imagery reference';
  end if;

  raise notice 'match started: 3 rounds generated, answers hidden';
end
$$;


-- =============================================================================
-- 5. Future rounds are invisible to clients
-- =============================================================================
set role authenticated;

do $$
declare
  v_match uuid := (select v from _t where k = 'match_id')::uuid;
  v_seen  integer;
begin
  perform set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false);

  -- Still on the intro, round_number = 0: nothing may be readable yet.
  select count(*) into v_seen from public.rounds where match_id = v_match;
  if v_seen <> 0 then
    raise exception 'SECURITY: % future round(s) leaked during the intro', v_seen;
  end if;

  raise notice 'future rounds hidden by RLS';
end
$$;

reset role;


-- =============================================================================
-- 6. Round one
-- =============================================================================
select set_config('request.jwt.claim.sub', :'HOST', false) \gset _
select public.tick_match((select v from _t where k = 'match_id')::uuid) \gset _

do $$
declare
  v_match public.matches;
begin
  select * into v_match from public.matches
  where id = (select v from _t where k = 'match_id')::uuid;

  if v_match.phase <> 'STAGE_1_PLAYING' then
    raise exception 'Expected STAGE_1_PLAYING, got %', v_match.phase;
  end if;
  if v_match.current_round_id is null then raise exception 'No current round'; end if;
  if v_match.phase_ends_at is null then raise exception 'No deadline was set'; end if;

  if exists (
    select 1 from public.rounds
    where id = v_match.current_round_id and answer_lat is not null
  ) then
    raise exception 'SECURITY: the answer was published before the round resolved';
  end if;

  -- Record the true answer so the test can construct a near-perfect guess.
  insert into _t (k, v)
  select 'r1_id', v_match.current_round_id::text;
  insert into _t (k, v)
  select 'r1_lat', lat::text from public.round_secrets where round_id = v_match.current_round_id;
  insert into _t (k, v)
  select 'r1_lng', lng::text from public.round_secrets where round_id = v_match.current_round_id;

  raise notice 'round 1 live, answer hidden';
end
$$;

-- Exactly one round is visible to a client now.
set role authenticated;
do $$
begin
  perform set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false);
  if (select count(*) from public.rounds
      where match_id = (select v from _t where k = 'match_id')::uuid) <> 1 then
    raise exception 'SECURITY: more than the current round is visible';
  end if;
end
$$;
reset role;

do $$
declare
  v_round uuid := (select v from _t where k = 'r1_id')::uuid;
  v_lat   double precision := (select v from _t where k = 'r1_lat')::double precision;
  v_lng   double precision := (select v from _t where k = 'r1_lng')::double precision;
begin
  -- Host: near-perfect.
  perform set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);
  perform public.submit_guess(v_round, v_lat + 0.2, v_lng + 0.2, true);

  -- Ali: moves the pin twice, then locks. Must stay one row.
  perform set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false);
  perform public.submit_guess(v_round, 10, 10, false);
  perform public.submit_guess(v_round, 20, 20, false);
  perform public.submit_guess(v_round, 25, 25, true);

  -- Sara: places a pin and never locks it. The expiry must auto-lock it.
  perform set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', false);
  perform public.submit_guess(v_round, -30, 140, false);

  if (select count(*) from public.guesses where round_id = v_round) <> 3 then
    raise exception 'Expected 3 guess rows, got %',
      (select count(*) from public.guesses where round_id = v_round);
  end if;

  -- A locked guess is final.
  perform set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false);
  begin
    perform public.submit_guess(v_round, 0, 0, true);
    raise exception 'SECURITY: a locked guess was modified';
  exception when others then
    if sqlerrm like 'SECURITY:%' then raise; end if;
  end;

  -- Coordinates must not be normalised away: a wrapped longitude is stored
  -- inside the valid range.
  perform set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', false);
  perform public.submit_guess(v_round, -30, 500, false);
  if exists (
    select 1 from public.guess_coords gc
    join public.guesses g on g.id = gc.guess_id
    where g.round_id = v_round and (gc.lng < -180 or gc.lng > 180)
  ) then
    raise exception 'A wrapped longitude was stored outside the valid range';
  end if;
  perform public.submit_guess(v_round, -30, 140, false);

  raise notice '3 guesses recorded; locking enforced; longitudes normalised';
end
$$;

-- Live pins are private.
set role authenticated;
do $$
declare
  v_round uuid := (select v from _t where k = 'r1_id')::uuid;
begin
  perform set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false);

  if exists (
    select 1 from public.guess_coords gc
    join public.guesses g on g.id = gc.guess_id
    join public.players p on p.id = g.player_id
    where g.round_id = v_round and p.user_id <> auth.uid()
  ) then
    raise exception 'SECURITY: a rival''s live pin was readable';
  end if;

  -- But your own must be, so a refresh restores your marker.
  if not exists (
    select 1 from public.guess_coords gc
    join public.guesses g on g.id = gc.guess_id
    join public.players p on p.id = g.player_id
    where g.round_id = v_round and p.user_id = auth.uid()
  ) then
    raise exception 'A player could not read back their own pin';
  end if;

  raise notice 'live pins private; own pin recoverable';
end
$$;
reset role;

-- An early tick must do nothing.
select set_config('request.jwt.claim.sub', :'HOST', false) \gset _
select public.tick_match((select v from _t where k = 'match_id')::uuid) \gset _

do $$
begin
  if (select phase from public.matches where id = (select v from _t where k = 'match_id')::uuid)
     <> 'STAGE_1_PLAYING' then
    raise exception 'TIMING: the match advanced before its deadline';
  end if;
  raise notice 'an early tick is ignored';
end
$$;

-- Let the real clock run out. The one genuine wait in this test, to prove the
-- deadline works against wall-clock time rather than only against forced values.
select pg_sleep(5.5);
select public.tick_match((select v from _t where k = 'match_id')::uuid) \gset _

do $$
declare
  v_round     uuid := (select v from _t where k = 'r1_id')::uuid;
  v_phase     text;
  v_host_pts  integer;
  v_sara_pts  integer;
  v_team_a    integer;
begin
  select phase into v_phase from public.matches
  where id = (select v from _t where k = 'match_id')::uuid;

  if v_phase <> 'STAGE_1_RESULTS' then
    raise exception 'Expected STAGE_1_RESULTS after the deadline, got %', v_phase;
  end if;

  if not exists (select 1 from public.rounds where id = v_round and answer_lat is not null) then
    raise exception 'The answer was not revealed on resolution';
  end if;

  if exists (select 1 from public.guesses where round_id = v_round and points is null) then
    raise exception 'A guess was left unscored';
  end if;

  if exists (select 1 from public.guesses where round_id = v_round and not locked) then
    raise exception 'TIMER: an unlocked pin was not auto-locked on expiry';
  end if;

  select g.points into v_host_pts from public.guesses g
  join public.players p on p.id = g.player_id
  where g.round_id = v_round and p.user_id = '11111111-1111-4111-8111-111111111111';

  if v_host_pts < 4900 then
    raise exception 'A near-perfect guess scored only %', v_host_pts;
  end if;

  select g.points into v_sara_pts from public.guesses g
  join public.players p on p.id = g.player_id
  where g.round_id = v_round and p.user_id = '33333333-3333-4333-8333-333333333333';

  if v_sara_pts is null then raise exception 'The auto-locked pin was not scored'; end if;

  -- The team takes its best member's score.
  select points into v_team_a from public.team_round_scores
  where round_id = v_round and team_id = (select v from _t where k = 'team_a')::uuid;

  if v_team_a <> v_host_pts then
    raise exception 'Team A scored % but its best guess was %', v_team_a, v_host_pts;
  end if;

  if (select count(*) from public.team_round_scores where round_id = v_round) <> 2 then
    raise exception 'Every team needs a score row, including the ones that did badly';
  end if;

  raise notice 'round 1 resolved: best %, auto-locked %, team A %',
    v_host_pts, v_sara_pts, v_team_a;
end
$$;

do $$
begin
  perform set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', false);
  begin
    perform public.submit_guess((select v from _t where k = 'r1_id')::uuid, 0, 0, true);
    raise exception 'SECURITY: a guess was accepted after the round resolved';
  exception when others then
    if sqlerrm like 'SECURITY:%' then raise; end if;
  end;
  raise notice 'late submissions refused';
end
$$;


-- =============================================================================
-- 7. Round two, then stage two
-- =============================================================================
update public.matches set phase_ends_at = now() - interval '1 second'
where id = (select v from _t where k = 'match_id')::uuid;

select set_config('request.jwt.claim.sub', :'HOST', false) \gset _
select public.tick_match((select v from _t where k = 'match_id')::uuid) \gset _

do $$
declare
  v_match public.matches;
  v_lat double precision;
  v_lng double precision;
begin
  select * into v_match from public.matches
  where id = (select v from _t where k = 'match_id')::uuid;

  if v_match.phase <> 'STAGE_1_PLAYING' or v_match.round_number <> 2 then
    raise exception 'Expected stage 1 round 2, got % round %', v_match.phase, v_match.round_number;
  end if;

  select lat, lng into v_lat, v_lng from public.round_secrets
  where round_id = v_match.current_round_id;

  perform set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', false);
  perform public.submit_guess(v_match.current_round_id, v_lat + 0.1, v_lng + 0.1, true);

  raise notice 'round 2 started and guessed';
end
$$;

update public.matches set phase_ends_at = now() - interval '1 second'
where id = (select v from _t where k = 'match_id')::uuid;
select set_config('request.jwt.claim.sub', :'HOST', false) \gset _
select public.tick_match((select v from _t where k = 'match_id')::uuid) \gset _

update public.matches set phase_ends_at = now() - interval '1 second'
where id = (select v from _t where k = 'match_id')::uuid;
select public.tick_match((select v from _t where k = 'match_id')::uuid) \gset _

do $$
declare
  v_match public.matches;
  v_round public.rounds;
begin
  select * into v_match from public.matches
  where id = (select v from _t where k = 'match_id')::uuid;

  -- introSeconds is 0, so the catch-up loop inside tick_match should have run
  -- straight through the stage 2 intro into exploration.
  if v_match.phase <> 'STAGE_2_EXPLORING' then
    raise exception 'Expected STAGE_2_EXPLORING, got % (stage %)', v_match.phase, v_match.stage;
  end if;

  select * into v_round from public.rounds where id = v_match.current_round_id;

  if v_round.payload ->> 'mapillaryImageId' is null then
    raise exception 'Stage 2 round carries no imagery reference';
  end if;
  if v_round.answer_lat is not null then
    raise exception 'SECURITY: the stage 2 answer was published early';
  end if;

  -- Guessing is closed while exploring in split mode.
  perform set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false);
  begin
    perform public.submit_guess(v_match.current_round_id, 0, 0, true);
    raise exception 'SECURITY: a guess was accepted during exploration';
  exception when others then
    if sqlerrm like 'SECURITY:%' then raise; end if;
  end;

  raise notice 'stage 2 exploring (image %), guessing closed',
    v_round.payload ->> 'mapillaryImageId';
end
$$;

-- Exploration ends; the map appears.
update public.matches set phase_ends_at = now() - interval '1 second'
where id = (select v from _t where k = 'match_id')::uuid;
select set_config('request.jwt.claim.sub', :'HOST', false) \gset _
select public.tick_match((select v from _t where k = 'match_id')::uuid) \gset _

do $$
declare
  v_match public.matches;
  v_lat double precision;
  v_lng double precision;
begin
  select * into v_match from public.matches
  where id = (select v from _t where k = 'match_id')::uuid;

  if v_match.phase <> 'STAGE_2_GUESSING' then
    raise exception 'Expected STAGE_2_GUESSING, got %', v_match.phase;
  end if;

  select lat, lng into v_lat, v_lng from public.round_secrets
  where round_id = v_match.current_round_id;

  perform set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);
  perform public.submit_guess(v_match.current_round_id, v_lat, v_lng, true);

  perform set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', false);
  perform public.submit_guess(v_match.current_round_id, v_lat + 12, v_lng + 12, true);

  raise notice 'stage 2 guesses submitted';
end
$$;


-- =============================================================================
-- 8. Finish
-- =============================================================================
update public.matches set phase_ends_at = now() - interval '1 second'
where id = (select v from _t where k = 'match_id')::uuid;
select set_config('request.jwt.claim.sub', :'HOST', false) \gset _
select public.tick_match((select v from _t where k = 'match_id')::uuid) \gset _

update public.matches set phase_ends_at = now() - interval '1 second'
where id = (select v from _t where k = 'match_id')::uuid;
select public.tick_match((select v from _t where k = 'match_id')::uuid) \gset _

do $$
declare
  v_match_id  uuid := (select v from _t where k = 'match_id')::uuid;
  v_match     public.matches;
  v_standings jsonb;
begin
  select * into v_match from public.matches where id = v_match_id;

  if v_match.phase <> 'FINAL_RESULTS' then
    raise exception 'Expected FINAL_RESULTS, got %', v_match.phase;
  end if;
  if v_match.status <> 'finished' then
    raise exception 'Match status is % rather than finished', v_match.status;
  end if;
  if v_match.phase_ends_at is not null then
    raise exception 'A finished match should carry no deadline';
  end if;

  -- 3 rounds x 2 teams.
  if (select count(*) from public.team_round_scores where match_id = v_match_id) <> 6 then
    raise exception 'Expected 6 team score rows';
  end if;

  select standings into v_standings from public.match_results where match_id = v_match_id;
  if v_standings is null then raise exception 'No match_results row was written'; end if;
  if jsonb_array_length(v_standings) <> 2 then
    raise exception 'Standings should list both teams';
  end if;

  if (v_standings -> 0 ->> 'totalScore')::integer < (v_standings -> 1 ->> 'totalScore')::integer then
    raise exception 'Final standings are not sorted by score';
  end if;

  if (v_standings -> 0 ->> 'totalScore')::integer <>
     (v_standings -> 0 ->> 'stageOneScore')::integer +
     (v_standings -> 0 ->> 'stageTwoScore')::integer then
    raise exception 'Stage scores do not sum to the total';
  end if;

  if (select status from public.rooms where id = v_match.room_id) <> 'finished' then
    raise exception 'Room was not marked finished';
  end if;

  raise notice 'match finished. Winner: % with % points',
    v_standings -> 0 ->> 'teamName', v_standings -> 0 ->> 'totalScore';
end
$$;


-- =============================================================================
-- 9. Host migration
-- =============================================================================
do $$
declare
  v_room     uuid := (select v from _t where k = 'room_id')::uuid;
  v_old_host uuid;
  v_new_host uuid;
begin
  select host_player_id into v_old_host from public.rooms where id = v_room;

  -- A brief blip must NOT cost the host their room.
  update public.players set last_seen_at = now() - interval '10 seconds' where id = v_old_host;
  perform set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false);
  perform public.heartbeat(v_room);

  if (select host_player_id from public.rooms where id = v_room) <> v_old_host then
    raise exception 'Host was replaced during the grace period';
  end if;

  -- Gone for good: the crown moves on.
  update public.players set last_seen_at = now() - interval '5 minutes' where id = v_old_host;
  perform public.heartbeat(v_room);

  select host_player_id into v_new_host from public.rooms where id = v_room;
  if v_new_host = v_old_host then raise exception 'Host did not migrate'; end if;
  if v_new_host is null then raise exception 'Migration left the room hostless'; end if;

  raise notice 'host migration: grace respected, then transferred';
end
$$;


-- =============================================================================
-- 10. Team capacity and reconnection
-- =============================================================================
do $$
declare
  v_room    uuid := (select v from _t where k = 'room_id')::uuid;
  v_team_b  uuid := (select v from _t where k = 'team_b')::uuid;
  v_host_uid uuid;
  v_before  uuid;
begin
  select p.user_id into v_host_uid from public.players p
  where p.id = (select host_player_id from public.rooms where id = v_room);

  perform set_config('request.jwt.claim.sub', v_host_uid::text, false);
  perform public.return_to_lobby(v_room);

  -- Fill team B to its cap of three.
  perform set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);
  perform public.join_team(v_team_b);
  perform set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false);
  perform public.join_team(v_team_b);

  if (select count(*) from public.players where team_id = v_team_b and left_at is null) <> 3 then
    raise exception 'Team B should hold 3 players, holds %',
      (select count(*) from public.players where team_id = v_team_b and left_at is null);
  end if;

  -- A fourth must be refused.
  perform set_config('request.jwt.claim.sub', '44444444-4444-4444-8444-444444444444', false);
  perform public.join_room((select v from _t where k = 'code'), 'Omar');

  begin
    perform public.join_team(v_team_b);
    raise exception 'CONSTRAINT: a 4th player joined a 3-player team';
  exception when others then
    if sqlerrm like 'CONSTRAINT:%' then raise; end if;
  end;

  -- Rejoining reclaims the same seat rather than duplicating it.
  select id into v_before from public.players
  where room_id = v_room and user_id = '44444444-4444-4444-8444-444444444444';

  perform public.join_room((select v from _t where k = 'code'), 'Omar');

  if (select count(*) from public.players
      where room_id = v_room and user_id = '44444444-4444-4444-8444-444444444444') <> 1 then
    raise exception 'RECONNECT: rejoining created a duplicate player';
  end if;
  if (select id from public.players
      where room_id = v_room and user_id = '44444444-4444-4444-8444-444444444444') <> v_before then
    raise exception 'RECONNECT: rejoining issued a new player id';
  end if;

  raise notice 'team cap enforced; reconnect reclaims the same seat';
end
$$;


-- =============================================================================
-- 11. Scoring and distance functions
-- =============================================================================
do $$
declare
  v_previous integer := 5001;
  v_points   integer;
begin
  if public.score_points(0, 1::smallint) <> 5000 then
    raise exception 'A perfect guess did not score 5000';
  end if;
  if public.score_points(50, 1::smallint) <> 5000 then
    raise exception 'The stage 1 perfect radius is wrong';
  end if;
  if public.score_points(20000, 1::smallint) <> 0 then
    raise exception 'An antipodal guess scored above zero';
  end if;
  if public.score_points(null, 1::smallint) <> 0 then
    raise exception 'A null distance did not score zero';
  end if;
  if public.score_points(-5, 1::smallint) <> 0 then
    raise exception 'A negative distance did not score zero';
  end if;

  if public.score_points(800, 2::smallint) >= public.score_points(800, 1::smallint) then
    raise exception 'Stage 2 is not stricter than stage 1';
  end if;

  for i in 0..40 loop
    v_points := public.score_points(i * 500, 1::smallint);
    if v_points > v_previous then
      raise exception 'Score increased with distance at % km', i * 500;
    end if;
    v_previous := v_points;
  end loop;

  -- Agrees with the TypeScript implementation to within rounding.
  if abs(public.haversine_km(51.5074, -0.1278, 48.8566, 2.3522) - 343) > 3 then
    raise exception 'haversine_km disagrees on London to Paris';
  end if;
  if public.haversine_km(0, 0, 0, 180) is null
     or public.haversine_km(0, 0, 0, 180) <> public.haversine_km(0, 0, 0, 180) then
    raise exception 'haversine_km returned NaN for antipodal points';
  end if;

  raise notice 'scoring and distance functions behave';
end
$$;

\echo ''
\echo '=== ALL DATABASE TESTS PASSED ==='
\echo ''
