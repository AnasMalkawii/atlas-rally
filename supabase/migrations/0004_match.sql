-- =============================================================================
-- Atlas Rally - 0004 match engine
-- =============================================================================
-- The state machine, round generation, guess submission and scoring.
--
-- Timing model: nothing writes a countdown to the database. A phase records
-- `phase_started_at` and `phase_ends_at`; clients render the difference
-- against a calibrated server clock. Advancing is triggered by `tick_match`,
-- which any client may call and which does nothing unless the deadline has
-- genuinely passed. That makes progression idempotent and immune to a host
-- whose tab is asleep - the first caller wins, everyone else is a no-op.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- Round generation
-- -----------------------------------------------------------------------------

-- Picks the flags and street locations for a whole match, up front, and hides
-- the answers in round_secrets. Generating everything at kickoff means a round
-- can never fail to start halfway through a match.
create or replace function public.generate_rounds(p_match_id uuid, p_config jsonb)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_s1_rounds integer := (p_config ->> 'stageOneRounds')::integer;
  v_s2_rounds integer := (p_config ->> 'stageTwoRounds')::integer;
  v_available integer;
begin
  -- ---- Stage 1: flags ------------------------------------------------------
  -- Weighted sampling without replacement via the exponential race trick:
  -- ordering by -ln(U)/weight draws each row with probability proportional to
  -- its weight. Well-known countries appear more often than obscure ones, but
  -- nothing is ever excluded, and `limit` guarantees no repeats in a match.
  with picks as (
    select code, name, lat, lng, row_number() over () as rn
    from (
      select code, name, lat, lng
      from public.countries
      where is_active
      order by -ln(random()) / (case difficulty when 1 then 3.0 when 2 then 2.0 else 1.0 end)
      limit v_s1_rounds
    ) c
  ),
  ins as (
    insert into public.rounds (match_id, stage, round_number, ordinal, payload)
    select p_match_id, 1, p.rn, p.rn, jsonb_build_object('countryCode', p.code)
    from picks p
    returning id, round_number
  )
  insert into public.round_secrets (round_id, lat, lng, label, country_code)
  select ins.id, p.lat, p.lng, p.name, p.code
  from ins join picks p on p.rn = ins.round_number;

  -- ---- Stage 2: street imagery --------------------------------------------
  if v_s2_rounds > 0 then
    -- Only locations with a resolved Mapillary image are playable. If the
    -- operator has not run `npm run seed:mapillary` yet there will be none,
    -- and the match degrades to flags-only rather than failing to start.
    select count(*) into v_available
    from public.street_locations
    where is_active and mapillary_image_id is not null;

    v_s2_rounds := least(v_s2_rounds, v_available);

    if v_s2_rounds > 0 then
      with picks as (
        select slug, lat, lng, city, country, country_code, mapillary_image_id,
               row_number() over () as rn
        from (
          select slug, lat, lng, city, country, country_code, mapillary_image_id
          from public.street_locations
          where is_active and mapillary_image_id is not null
          -- Take one location from each region before taking a second from
          -- any of them, so a 5-round stage spans five continents rather
          -- than five European cities.
          order by row_number() over (partition by region order by random()), random()
          limit v_s2_rounds
        ) s
      ),
      ins as (
        insert into public.rounds (match_id, stage, round_number, ordinal, payload)
        select p_match_id, 2, p.rn, v_s1_rounds + p.rn,
               jsonb_build_object('mapillaryImageId', p.mapillary_image_id, 'rerolls', 0)
        from picks p
        returning id, round_number
      )
      insert into public.round_secrets (round_id, lat, lng, label, country_code, source_slug)
      select ins.id, p.lat, p.lng, p.city || ', ' || p.country, p.country_code, p.slug
      from ins join picks p on p.rn = ins.round_number;
    end if;
  end if;

  return v_s2_rounds;
end;
$$;


-- -----------------------------------------------------------------------------
-- Starting a match
-- -----------------------------------------------------------------------------

create or replace function public.start_match(p_room_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_room        public.rooms;
  v_config      jsonb;
  v_match_id    uuid;
  v_players     integer;
  v_teamed      integer;
  v_s2_actual   integer;
  v_intro       integer;
  v_orphan      record;
  v_target_team uuid;
begin
  perform public.assert_host(p_room_id);

  select * into v_room from public.rooms where id = p_room_id for update;

  if v_room.status <> 'lobby' then
    raise exception 'This room already has a match in progress' using errcode = '55000';
  end if;

  select count(*) into v_players
  from public.players where room_id = p_room_id and left_at is null;

  if v_players < 1 then
    raise exception 'You need at least one player to start' using errcode = '55000';
  end if;

  -- Be forgiving about stragglers: rather than blocking the host with
  -- "someone has no team", drop unassigned players into the emptiest team
  -- that still has a seat. Anyone who does not fit stays a spectator.
  for v_orphan in
    select id from public.players
    where room_id = p_room_id and left_at is null and team_id is null
  loop
    select t.id into v_target_team
    from public.teams t
    left join public.players p on p.team_id = t.id and p.left_at is null
    where t.room_id = p_room_id
    group by t.id
    having count(p.id) < 3
    order by count(p.id), min(t.slot)
    limit 1;

    exit when v_target_team is null;

    update public.players set team_id = v_target_team where id = v_orphan.id;
  end loop;

  select count(*) into v_teamed
  from public.players where room_id = p_room_id and left_at is null and team_id is not null;

  if v_teamed < 1 then
    raise exception 'At least one player must be on a team' using errcode = '55000';
  end if;

  v_config := public.validate_match_config(v_room.config);
  v_intro  := (v_config ->> 'introSeconds')::integer;

  insert into public.matches (room_id, config, phase, stage, round_number,
                              phase_started_at, phase_ends_at)
  values (p_room_id, v_config, 'STAGE_1_INTRO', 1, 0,
          now(), now() + make_interval(secs => v_intro))
  returning id into v_match_id;

  v_s2_actual := public.generate_rounds(v_match_id, v_config);

  -- Freeze the config to what the match can actually deliver, so the UI shows
  -- "5 rounds" only if five rounds really exist.
  if v_s2_actual <> (v_config ->> 'stageTwoRounds')::integer then
    v_config := jsonb_set(v_config, '{stageTwoRounds}', to_jsonb(v_s2_actual));
    update public.matches set config = v_config where id = v_match_id;
  end if;

  update public.rooms
  set status = 'in_match', current_match_id = v_match_id, last_activity_at = now()
  where id = p_room_id;

  update public.players
  set is_ready = false
  where room_id = p_room_id;

  return jsonb_build_object('matchId', v_match_id, 'stageTwoRounds', v_s2_actual);
end;
$$;


-- -----------------------------------------------------------------------------
-- Guessing
-- -----------------------------------------------------------------------------

-- Places or moves a player's pin, and optionally locks it.
--
-- Enforced here, and only here:
--   * you may only write your own guess (player is resolved from auth.uid())
--   * the round must be the live one and still open
--   * a locked guess is final
--   * coordinates must be real coordinates
create or replace function public.submit_guess(
  p_round_id uuid,
  p_lat double precision,
  p_lng double precision,
  p_lock boolean default false
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_round     public.rounds;
  v_match     public.matches;
  v_player    public.players;
  v_guess     public.guesses;
  v_guess_id  uuid;
  v_lng       double precision;
  v_total     integer;
  v_locked    integer;
  -- Latency grace. A player who taps Lock at T-0.05s should not be punished
  -- for their round trip. It is not exploitable: the round's status flips to
  -- 'resolved' the moment it is scored, and that check is absolute.
  c_grace_secs constant double precision := 1.5;
begin
  select * into v_round from public.rounds where id = p_round_id;
  if v_round.id is null then
    raise exception 'Round not found' using errcode = 'P0002';
  end if;

  select * into v_match from public.matches where id = v_round.match_id;
  v_player := public.assert_room_member(v_match.room_id);

  if v_player.team_id is null then
    raise exception 'You are spectating this match' using errcode = '55000';
  end if;

  -- Guessing at a round that is not the live one, or one already scored.
  if v_match.current_round_id is distinct from p_round_id then
    raise exception 'That round is not in play' using errcode = '55000';
  end if;
  if v_round.status <> 'active' then
    raise exception 'That round is closed' using errcode = '55000';
  end if;

  -- Which phases accept a pin. Mirrors canGuess() in
  -- src/engine/stateMachine.ts, including the one asymmetry: exploration
  -- accepts guesses ONLY in combined mode. In split mode the map is not on
  -- screen yet, and a tampered client must not be able to pin early and use
  -- the whole exploration window to refine it.
  if not (
    v_match.phase = 'STAGE_1_PLAYING'
    or v_match.phase = 'STAGE_2_GUESSING'
    or (
      v_match.phase = 'STAGE_2_EXPLORING'
      and (v_match.config ->> 'stageTwoTimerMode') = 'combined'
    )
  ) then
    raise exception 'Guessing is not open right now' using errcode = '55000';
  end if;
  if v_round.ends_at is not null and now() > v_round.ends_at + make_interval(secs => c_grace_secs) then
    raise exception 'Time is up for this round' using errcode = '55000';
  end if;

  if p_lat is null or p_lng is null
     or p_lat < -90 or p_lat > 90
     or p_lat = 'NaN'::double precision or p_lng = 'NaN'::double precision then
    raise exception 'Invalid coordinates';
  end if;

  -- Panning the world map east three times yields lng 900; same place, but it
  -- would break both the maths and the CHECK constraint.
  v_lng := ((((p_lng + 180)::numeric % 360) + 360) % 360 - 180)::double precision;

  select * into v_guess
  from public.guesses
  where round_id = p_round_id and player_id = v_player.id;

  if v_guess.id is not null and v_guess.locked then
    raise exception 'Your guess is already locked in' using errcode = '55000';
  end if;

  if v_guess.id is null then
    insert into public.guesses (round_id, player_id, team_id, locked, locked_at)
    values (p_round_id, v_player.id, v_player.team_id,
            coalesce(p_lock, false),
            case when coalesce(p_lock, false) then now() end)
    -- Belt and braces against a double-tap racing itself: the unique
    -- constraint on (round_id, player_id) is the real guarantee.
    on conflict (round_id, player_id) do update
      set locked    = coalesce(p_lock, false) or public.guesses.locked,
          locked_at = case
                        when coalesce(p_lock, false) then coalesce(public.guesses.locked_at, now())
                        else public.guesses.locked_at
                      end
    returning id into v_guess_id;
  else
    update public.guesses
    set locked = coalesce(p_lock, false),
        locked_at = case when coalesce(p_lock, false) then now() else null end
    where id = v_guess.id
    returning id into v_guess_id;
  end if;

  insert into public.guess_coords (guess_id, lat, lng)
  values (v_guess_id, p_lat, v_lng)
  on conflict (guess_id) do update
    set lat = excluded.lat, lng = excluded.lng, updated_at = now();

  -- Everyone is locked in? End the phase now instead of watching an empty
  -- timer run down. Setting the deadline to now() lets the normal tick path
  -- do the actual work, so there is still exactly one resolution code path.
  if coalesce(p_lock, false) then
    select count(*) into v_total
    from public.players
    where room_id = v_match.room_id and left_at is null and team_id is not null
      and last_seen_at > now() - interval '30 seconds';

    select count(*) into v_locked
    from public.guesses
    where round_id = p_round_id and locked;

    if v_total > 0 and v_locked >= v_total then
      update public.matches set phase_ends_at = now() where id = v_match.id;
    end if;
  end if;

  return jsonb_build_object('guessId', v_guess_id, 'locked', coalesce(p_lock, false));
end;
$$;


-- -----------------------------------------------------------------------------
-- Scoring a round
-- -----------------------------------------------------------------------------

-- Internal. Scores every pin against the hidden answer, aggregates per team,
-- then reveals the answer by copying it onto the public rounds row.
create or replace function public.resolve_round(p_round_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_round  public.rounds;
  v_secret public.round_secrets;
  v_match  public.matches;
  v_mode   text;
begin
  select * into v_round from public.rounds where id = p_round_id for update;
  if v_round.id is null or v_round.status = 'resolved' then
    return; -- idempotent: a second caller does nothing
  end if;

  select * into v_secret from public.round_secrets where round_id = p_round_id;
  select * into v_match  from public.matches where id = v_round.match_id;
  v_mode := coalesce(v_match.config ->> 'teamScoringMode', 'best');

  -- Score every pin that exists. Unlocked pins count: the brief specifies that
  -- an expiring timer auto-locks whatever the player currently has placed.
  update public.guesses g
  set distance_km  = public.haversine_km(gc.lat, gc.lng, v_secret.lat, v_secret.lng),
      points       = public.score_points(
                       public.haversine_km(gc.lat, gc.lng, v_secret.lat, v_secret.lng),
                       v_round.stage
                     ),
      revealed_lat = gc.lat,
      revealed_lng = gc.lng,
      locked       = true,
      locked_at    = coalesce(g.locked_at, now())
  from public.guess_coords gc
  where gc.guess_id = g.id
    and g.round_id = p_round_id;

  -- Players who never placed anything score zero, explicitly.
  update public.guesses
  set points = 0, distance_km = null
  where round_id = p_round_id and points is null;

  -- Team aggregation. Every team in the room gets a row, including teams where
  -- nobody guessed, so the standings never have holes.
  with team_guesses as (
    select g.team_id, g.player_id, g.points, g.distance_km
    from public.guesses g
    where g.round_id = p_round_id
      and g.team_id is not null
      and g.distance_km is not null
  ),
  best as (
    select distinct on (team_id) team_id, player_id, points, distance_km
    from team_guesses
    order by team_id, points desc, distance_km asc
  ),
  agg as (
    select team_id,
           round(avg(points))::integer as avg_points,
           sum(points)::integer        as sum_points,
           avg(distance_km)            as avg_distance
    from team_guesses
    group by team_id
  )
  insert into public.team_round_scores
    (match_id, round_id, team_id, stage, round_number, points, distance_km, best_player_id)
  select
    v_match.id, p_round_id, t.id, v_round.stage, v_round.round_number,
    case
      when b.team_id is null   then 0
      when v_mode = 'average'  then a.avg_points
      when v_mode = 'sum'      then a.sum_points
      else b.points
    end,
    case
      when b.team_id is null  then null
      when v_mode = 'average' then a.avg_distance
      else b.distance_km
    end,
    b.player_id
  from public.teams t
  left join best b on b.team_id = t.id
  left join agg  a on a.team_id = t.id
  where t.room_id = v_match.room_id
  on conflict (round_id, team_id) do nothing;

  -- Reveal. This is the moment the answer becomes public.
  update public.rounds
  set status              = 'resolved',
      resolved_at         = now(),
      answer_lat          = v_secret.lat,
      answer_lng          = v_secret.lng,
      answer_label        = v_secret.label,
      answer_country_code = v_secret.country_code
  where id = p_round_id;
end;
$$;


-- -----------------------------------------------------------------------------
-- Phase transitions
-- -----------------------------------------------------------------------------

-- Activates the round for (stage, round_number) and starts its clock.
create or replace function public.activate_round(
  p_match_id uuid, p_stage smallint, p_round_number smallint
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_match    public.matches;
  v_round_id uuid;
  v_seconds  integer;
begin
  select * into v_match from public.matches where id = p_match_id;

  select id into v_round_id
  from public.rounds
  where match_id = p_match_id and stage = p_stage and round_number = p_round_number;

  if v_round_id is null then
    return null;
  end if;

  -- The round's own deadline covers the entire window in which a guess is
  -- legal. For stage 2 that spans exploration *and* guessing, because a pin
  -- placed while exploring in combined mode must still be accepted.
  if p_stage = 1 then
    v_seconds := (v_match.config ->> 'stageOneGuessSeconds')::integer;
  else
    v_seconds := (v_match.config ->> 'stageTwoExploreSeconds')::integer
               + case when (v_match.config ->> 'stageTwoTimerMode') = 'combined'
                      then 3
                      else (v_match.config ->> 'stageTwoGuessSeconds')::integer
                 end;
  end if;

  update public.rounds
  set status = 'active', started_at = now(), ends_at = now() + make_interval(secs => v_seconds)
  where id = v_round_id;

  return v_round_id;
end;
$$;


-- Performs exactly one transition. The caller must already hold a row lock on
-- the match. Mirrors advancePhase() in src/engine/stateMachine.ts.
create or replace function public.advance_match_phase(p_match_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_match      public.matches;
  v_cfg        jsonb;
  v_s1_rounds  integer;
  v_s2_rounds  integer;
  v_results    integer;
  v_intro      integer;
  v_explore    integer;
  v_guess      integer;
  v_next_round uuid;
begin
  select * into v_match from public.matches where id = p_match_id;
  if v_match.id is null or v_match.status <> 'active' then
    return;
  end if;

  v_cfg       := v_match.config;
  v_s1_rounds := (v_cfg ->> 'stageOneRounds')::integer;
  v_s2_rounds := (v_cfg ->> 'stageTwoRounds')::integer;
  v_results   := (v_cfg ->> 'resultsSeconds')::integer;
  v_intro     := (v_cfg ->> 'introSeconds')::integer;
  v_explore   := (v_cfg ->> 'stageTwoExploreSeconds')::integer;
  v_guess     := case when (v_cfg ->> 'stageTwoTimerMode') = 'combined'
                      then 3 else (v_cfg ->> 'stageTwoGuessSeconds')::integer end;

  case v_match.phase

    when 'STAGE_1_INTRO' then
      v_next_round := public.activate_round(p_match_id, 1::smallint, 1::smallint);
      update public.matches
      set phase = 'STAGE_1_PLAYING', stage = 1, round_number = 1,
          current_round_id = v_next_round,
          phase_started_at = now(),
          phase_ends_at = (select ends_at from public.rounds where id = v_next_round)
      where id = p_match_id;

    when 'STAGE_1_PLAYING' then
      perform public.resolve_round(v_match.current_round_id);
      update public.matches
      set phase = 'STAGE_1_RESULTS',
          phase_started_at = now(),
          phase_ends_at = now() + make_interval(secs => v_results)
      where id = p_match_id;

    when 'STAGE_1_RESULTS' then
      if v_match.round_number < v_s1_rounds then
        v_next_round := public.activate_round(p_match_id, 1::smallint, (v_match.round_number + 1)::smallint);
        update public.matches
        set phase = 'STAGE_1_PLAYING', round_number = v_match.round_number + 1,
            current_round_id = v_next_round,
            phase_started_at = now(),
            phase_ends_at = (select ends_at from public.rounds where id = v_next_round)
        where id = p_match_id;
      elsif v_s2_rounds > 0 then
        update public.matches
        set phase = 'STAGE_2_INTRO', stage = 2, round_number = 0,
            current_round_id = null,
            phase_started_at = now(),
            phase_ends_at = now() + make_interval(secs => v_intro)
        where id = p_match_id;
      else
        perform public.finalize_match(p_match_id);
      end if;

    when 'STAGE_2_INTRO' then
      v_next_round := public.activate_round(p_match_id, 2::smallint, 1::smallint);
      update public.matches
      set phase = 'STAGE_2_EXPLORING', stage = 2, round_number = 1,
          current_round_id = v_next_round,
          phase_started_at = now(),
          phase_ends_at = now() + make_interval(secs => v_explore)
      where id = p_match_id;

    when 'STAGE_2_EXPLORING' then
      -- Imagery comes down, map goes up. The round's own ends_at already
      -- accounts for this second window, so guesses stay legal.
      update public.matches
      set phase = 'STAGE_2_GUESSING',
          phase_started_at = now(),
          phase_ends_at = now() + make_interval(secs => v_guess)
      where id = p_match_id;

    when 'STAGE_2_GUESSING' then
      perform public.resolve_round(v_match.current_round_id);
      update public.matches
      set phase = 'STAGE_2_RESULTS',
          phase_started_at = now(),
          phase_ends_at = now() + make_interval(secs => v_results)
      where id = p_match_id;

    when 'STAGE_2_RESULTS' then
      if v_match.round_number < v_s2_rounds then
        v_next_round := public.activate_round(p_match_id, 2::smallint, (v_match.round_number + 1)::smallint);
        update public.matches
        set phase = 'STAGE_2_EXPLORING', round_number = v_match.round_number + 1,
            current_round_id = v_next_round,
            phase_started_at = now(),
            phase_ends_at = now() + make_interval(secs => v_explore)
        where id = p_match_id;
      else
        perform public.finalize_match(p_match_id);
      end if;

    else
      -- FINAL_RESULTS, or anything unexpected: stop.
      return;
  end case;
end;
$$;


-- The public tick. Safe for anyone in the room to call at any time: it only
-- acts when the authoritative deadline has actually passed.
create or replace function public.tick_match(p_match_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_match  public.matches;
  v_guard  integer := 0;
begin
  select * into v_match from public.matches where id = p_match_id;
  if v_match.id is null then
    raise exception 'Match not found' using errcode = 'P0002';
  end if;

  perform public.assert_room_member(v_match.room_id);

  -- Serialise concurrent tickers. Twenty-four clients firing at the same
  -- deadline must produce one transition, not twenty-four.
  select * into v_match from public.matches where id = p_match_id for update;

  -- Catch up through however many deadlines elapsed - a laptop that was asleep
  -- for two minutes should land on the correct phase, not the next one.
  while v_match.status = 'active'
    and v_match.phase_ends_at is not null
    and now() >= v_match.phase_ends_at
    and v_guard < 12
  loop
    perform public.advance_match_phase(p_match_id);
    select * into v_match from public.matches where id = p_match_id;
    v_guard := v_guard + 1;
  end loop;

  return jsonb_build_object(
    'phase', v_match.phase,
    'stage', v_match.stage,
    'roundNumber', v_match.round_number,
    'phaseEndsAt', v_match.phase_ends_at,
    'serverTime', now()
  );
end;
$$;


-- Host-only early advance ("Next round" / "Skip intro"). Only legal from
-- phases where skipping cannot rob anyone of guessing time.
create or replace function public.host_advance(p_match_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_match public.matches;
begin
  select * into v_match from public.matches where id = p_match_id;
  if v_match.id is null then
    raise exception 'Match not found' using errcode = 'P0002';
  end if;

  perform public.assert_host(v_match.room_id);

  select * into v_match from public.matches where id = p_match_id for update;

  if v_match.status <> 'active' then
    return jsonb_build_object('phase', v_match.phase, 'skipped', false);
  end if;

  -- Never skippable: the phases where players are actively guessing.
  if v_match.phase not in ('STAGE_1_INTRO', 'STAGE_1_RESULTS', 'STAGE_2_INTRO', 'STAGE_2_RESULTS') then
    raise exception 'You cannot skip this phase' using errcode = '55000';
  end if;

  perform public.advance_match_phase(p_match_id);

  select * into v_match from public.matches where id = p_match_id;
  return jsonb_build_object('phase', v_match.phase, 'skipped', true);
end;
$$;


-- -----------------------------------------------------------------------------
-- Stage 2 resilience
-- -----------------------------------------------------------------------------

-- Called by a client whose MapillaryJS viewer failed to load the imagery.
-- Swaps in a different location and restarts the exploration clock, so one
-- dead panorama costs a few seconds instead of ruining the round.
create or replace function public.reroll_street_round(p_round_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_round    public.rounds;
  v_match    public.matches;
  v_rerolls  integer;
  v_new      record;
  v_explore  integer;
  v_guess    integer;
  v_old_slug text;
begin
  select * into v_round from public.rounds where id = p_round_id for update;
  if v_round.id is null or v_round.stage <> 2 then
    raise exception 'Not a street round' using errcode = '55000';
  end if;

  select * into v_match from public.matches where id = v_round.match_id;
  perform public.assert_room_member(v_match.room_id);

  if v_match.current_round_id is distinct from p_round_id
     or v_match.phase <> 'STAGE_2_EXPLORING'
     or v_round.status <> 'active' then
    return jsonb_build_object('rerolled', false, 'reason', 'not_active');
  end if;

  v_rerolls := coalesce((v_round.payload ->> 'rerolls')::integer, 0);
  if v_rerolls >= 2 then
    return jsonb_build_object('rerolled', false, 'reason', 'limit_reached');
  end if;

  -- Retire the location that just failed, so future matches skip it.
  select source_slug into v_old_slug from public.round_secrets where round_id = p_round_id;
  if v_old_slug is not null then
    update public.street_locations
    set failure_count = failure_count + 1,
        is_active = case when failure_count + 1 >= 3 then false else is_active end
    where slug = v_old_slug;
  end if;

  select slug, lat, lng, city, country, country_code, mapillary_image_id
  into v_new
  from public.street_locations
  where is_active
    and mapillary_image_id is not null
    and slug is distinct from v_old_slug
    -- Never reuse a location already drawn for this match.
    and slug not in (
      select rs.source_slug from public.round_secrets rs
      join public.rounds r on r.id = rs.round_id
      where r.match_id = v_round.match_id and rs.source_slug is not null
    )
  order by random()
  limit 1;

  if v_new.slug is null then
    return jsonb_build_object('rerolled', false, 'reason', 'no_alternatives');
  end if;

  v_explore := (v_match.config ->> 'stageTwoExploreSeconds')::integer;
  v_guess   := case when (v_match.config ->> 'stageTwoTimerMode') = 'combined'
                    then 3 else (v_match.config ->> 'stageTwoGuessSeconds')::integer end;

  update public.round_secrets
  set lat = v_new.lat, lng = v_new.lng,
      label = v_new.city || ', ' || v_new.country,
      country_code = v_new.country_code,
      source_slug = v_new.slug
  where round_id = p_round_id;

  update public.rounds
  set payload = jsonb_build_object(
        'mapillaryImageId', v_new.mapillary_image_id,
        'rerolls', v_rerolls + 1
      ),
      started_at = now(),
      ends_at = now() + make_interval(secs => v_explore + v_guess)
  where id = p_round_id;

  -- Any pins already dropped refer to the old location; clear them so nobody
  -- is scored against a place they never saw.
  delete from public.guesses where round_id = p_round_id;

  update public.matches
  set phase_started_at = now(), phase_ends_at = now() + make_interval(secs => v_explore)
  where id = v_match.id;

  return jsonb_build_object('rerolled', true, 'imageId', v_new.mapillary_image_id);
end;
$$;


-- -----------------------------------------------------------------------------
-- Finishing
-- -----------------------------------------------------------------------------

create or replace function public.finalize_match(p_match_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_match     public.matches;
  v_standings jsonb;
  v_room_code text;
  v_rounds    integer;
begin
  select * into v_match from public.matches where id = p_match_id;
  if v_match.id is null or v_match.status = 'finished' then
    return;
  end if;

  select code into v_room_code from public.rooms where id = v_match.room_id;
  select count(*) into v_rounds from public.rounds where match_id = p_match_id;

  -- Snapshot the final table. Deliberately minimal: team names and numbers,
  -- no player identities, because there are no accounts to attach them to.
  with totals as (
    select t.id as team_id, t.name, t.color,
           coalesce(sum(s.points), 0)                                   as total,
           coalesce(sum(s.points) filter (where s.stage = 1), 0)        as stage_one,
           coalesce(sum(s.points) filter (where s.stage = 2), 0)        as stage_two,
           min(s.distance_km)                                           as best_distance,
           avg(s.distance_km)                                           as avg_distance
    from public.teams t
    left join public.team_round_scores s on s.team_id = t.id and s.match_id = p_match_id
    where t.room_id = v_match.room_id
    group by t.id, t.name, t.color
  ),
  round_winners as (
    select s.team_id, count(*) as wins
    from public.team_round_scores s
    join (
      select round_id, max(points) as top
      from public.team_round_scores
      where match_id = p_match_id
      group by round_id
      having max(points) > 0
    ) m on m.round_id = s.round_id and m.top = s.points
    where s.match_id = p_match_id
    group by s.team_id
  )
  select jsonb_agg(
           jsonb_build_object(
             'teamId', t.team_id,
             'teamName', t.name,
             'color', t.color,
             'totalScore', t.total,
             'stageOneScore', t.stage_one,
             'stageTwoScore', t.stage_two,
             'roundsWon', coalesce(w.wins, 0),
             'bestDistanceKm', t.best_distance,
             'averageDistanceKm', t.avg_distance
           )
           order by t.total desc, coalesce(w.wins, 0) desc, t.name
         )
  into v_standings
  from totals t
  left join round_winners w on w.team_id = t.team_id;

  update public.matches
  set phase = 'FINAL_RESULTS', status = 'finished',
      finished_at = now(), phase_started_at = now(), phase_ends_at = null,
      current_round_id = null
  where id = p_match_id;

  update public.rooms set status = 'finished' where id = v_match.room_id;

  insert into public.match_results (match_id, room_code, standings, config, total_rounds)
  values (p_match_id, v_room_code, coalesce(v_standings, '[]'::jsonb), v_match.config, v_rounds)
  on conflict (match_id) do nothing;
end;
$$;


-- Host returns everyone to the lobby for another match. Scores and history
-- from the finished match are kept; the room itself is reset.
create or replace function public.return_to_lobby(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.assert_host(p_room_id);

  update public.matches
  set status = 'abandoned'
  where room_id = p_room_id and status = 'active';

  update public.rooms
  set status = 'lobby', current_match_id = null, last_activity_at = now()
  where id = p_room_id;

  update public.players set is_ready = false where room_id = p_room_id;
end;
$$;
