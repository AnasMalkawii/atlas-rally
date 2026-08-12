import { describe, it, expect, beforeEach } from 'vitest';
import {
  useGameStore,
  selectIsHost,
  selectLocalPlayer,
  selectCurrentRound,
  selectDisplayRound,
  selectLockProgress,
  selectPlayersInTeam,
  selectUnassignedPlayers,
  selectTeamById,
  type GameSnapshot,
} from '@/store/gameStore';
import type { Guess, Match, Player, Room, Round, Team } from '@/types/game';
import { DEFAULT_MATCH_CONFIG } from '@/config/game';

function makePlayer(id: string, overrides: Partial<Player> = {}): Player {
  return {
    id,
    roomId: 'room-1',
    name: id,
    teamId: null,
    isReady: false,
    joinedAt: '2026-08-11T12:00:00.000Z',
    lastSeenAt: '2026-08-11T12:00:00.000Z',
    leftAt: null,
    ...overrides,
  };
}

function makeTeam(id: string, slot: number): Team {
  return { id, roomId: 'room-1', slot, name: `Team ${slot}`, color: '#38bdf8' };
}

function makeRound(id: string, ordinal: number, status: Round['status'] = 'active'): Round {
  return {
    id,
    matchId: 'match-1',
    stage: 1,
    roundNumber: ordinal,
    ordinal,
    payload: { countryCode: 'jo' },
    status,
    startedAt: null,
    endsAt: null,
    resolvedAt: null,
    answerLat: null,
    answerLng: null,
    answerLabel: null,
    answerCountryCode: null,
  };
}

function makeGuess(id: string, playerId: string, locked: boolean): Guess {
  return {
    id,
    roundId: 'round-1',
    playerId,
    teamId: 'team-a',
    locked,
    lockedAt: locked ? '2026-08-11T12:00:05.000Z' : null,
    distanceKm: null,
    points: null,
    revealedLat: null,
    revealedLng: null,
  };
}

const ROOM: Room = {
  id: 'room-1',
  code: 'ABCD12',
  status: 'lobby',
  hostPlayerId: 'anas',
  config: { ...DEFAULT_MATCH_CONFIG },
  currentMatchId: null,
};

const MATCH: Match = {
  id: 'match-1',
  roomId: 'room-1',
  config: { ...DEFAULT_MATCH_CONFIG },
  phase: 'STAGE_1_PLAYING',
  stage: 1,
  roundNumber: 1,
  currentRoundId: 'round-1',
  phaseStartedAt: '2026-08-11T12:00:00.000Z',
  phaseEndsAt: '2026-08-11T12:00:30.000Z',
  status: 'active',
};

describe('store mutations', () => {
  beforeEach(() => {
    useGameStore.getState().reset();
  });

  it('starts empty', () => {
    const state = useGameStore.getState();
    expect(state.room).toBeNull();
    expect(state.players).toEqual([]);
    expect(state.connection).toBe('connecting');
  });

  it('upserts a player without duplicating them', () => {
    const store = useGameStore.getState();
    store.upsertPlayer(makePlayer('anas'));
    store.upsertPlayer(makePlayer('anas', { isReady: true }));

    const players = useGameStore.getState().players;
    expect(players).toHaveLength(1);
    expect(players[0].isReady).toBe(true);
  });

  it('removes a player who has left', () => {
    const store = useGameStore.getState();
    store.upsertPlayer(makePlayer('anas'));
    store.upsertPlayer(makePlayer('ali'));
    store.upsertPlayer(makePlayer('ali', { leftAt: '2026-08-11T12:05:00.000Z' }));

    const players = useGameStore.getState().players;
    expect(players.map((p) => p.id)).toEqual(['anas']);
  });

  it('filters departed players out of a bulk set', () => {
    useGameStore
      .getState()
      .setPlayers([makePlayer('anas'), makePlayer('ali', { leftAt: '2026-08-11T12:05:00.000Z' })]);

    expect(useGameStore.getState().players).toHaveLength(1);
  });

  it('keeps teams ordered by slot regardless of arrival order', () => {
    const store = useGameStore.getState();
    store.upsertTeam(makeTeam('t3', 2));
    store.upsertTeam(makeTeam('t1', 0));
    store.upsertTeam(makeTeam('t2', 1));

    expect(useGameStore.getState().teams.map((t) => t.slot)).toEqual([0, 1, 2]);
  });

  it('removes a team when the host reduces the count', () => {
    const store = useGameStore.getState();
    store.setTeams([makeTeam('t1', 0), makeTeam('t2', 1)]);
    store.removeTeam('t2');

    expect(useGameStore.getState().teams.map((t) => t.id)).toEqual(['t1']);
  });

  it('keeps rounds ordered by ordinal', () => {
    const store = useGameStore.getState();
    store.upsertRound(makeRound('r2', 2));
    store.upsertRound(makeRound('r1', 1));

    expect(useGameStore.getState().rounds.map((r) => r.ordinal)).toEqual([1, 2]);
  });

  it('resets everything back to the initial state', () => {
    const store = useGameStore.getState();
    store.setRoom(ROOM);
    store.setIdentity('room-1', 'anas');
    store.setPendingGuess({ lat: 1, lng: 2, locked: false });

    useGameStore.getState().reset();

    const state = useGameStore.getState();
    expect(state.room).toBeNull();
    expect(state.roomId).toBeNull();
    expect(state.pendingGuess).toBeNull();
  });
});

describe('selectors', () => {
  const snapshot = (overrides: Partial<GameSnapshot> = {}): GameSnapshot => ({
    room: ROOM,
    teams: [makeTeam('team-a', 0), makeTeam('team-b', 1)],
    players: [
      makePlayer('anas', { teamId: 'team-a' }),
      makePlayer('ali', { teamId: 'team-a' }),
      makePlayer('sara', { teamId: 'team-b' }),
      makePlayer('omar'),
    ],
    match: MATCH,
    rounds: [makeRound('round-1', 1)],
    guesses: [],
    scores: [],
    localPlayerId: 'anas',
    ...overrides,
  });

  it('finds the local player', () => {
    expect(selectLocalPlayer(snapshot())?.id).toBe('anas');
    expect(selectLocalPlayer(snapshot({ localPlayerId: null }))).toBeNull();
  });

  it('identifies the host', () => {
    expect(selectIsHost(snapshot())).toBe(true);
    expect(selectIsHost(snapshot({ localPlayerId: 'sara' }))).toBe(false);
  });

  it('does not make everyone host when there is no host', () => {
    // A null host must never match a null local player id.
    const state = snapshot({ room: { ...ROOM, hostPlayerId: null }, localPlayerId: null });
    expect(selectIsHost(state)).toBe(false);
  });

  it('resolves the current round', () => {
    expect(selectCurrentRound(snapshot())?.id).toBe('round-1');
    expect(selectCurrentRound(snapshot({ match: null }))).toBeNull();
  });

  it('falls back to the last resolved round between stages', () => {
    // currentRoundId is cleared during an intro, but the results screen still
    // needs the round it is showing.
    const state = snapshot({
      match: { ...MATCH, currentRoundId: null, phase: 'STAGE_2_INTRO' },
      rounds: [makeRound('round-1', 1, 'resolved'), makeRound('round-2', 2, 'resolved')],
    });
    expect(selectDisplayRound(state)?.id).toBe('round-2');
  });

  it('groups players by team', () => {
    expect(selectPlayersInTeam(snapshot(), 'team-a').map((p) => p.id)).toEqual(['anas', 'ali']);
    expect(selectUnassignedPlayers(snapshot()).map((p) => p.id)).toEqual(['omar']);
  });

  it('looks up a team by id', () => {
    expect(selectTeamById(snapshot(), 'team-b')?.slot).toBe(1);
    expect(selectTeamById(snapshot(), null)).toBeNull();
    expect(selectTeamById(snapshot(), 'nope')).toBeNull();
  });

  it('counts lock progress against players on teams only', () => {
    // Omar is a spectator, so the denominator is 3 rather than 4.
    const state = snapshot({
      guesses: [makeGuess('g1', 'anas', true), makeGuess('g2', 'ali', false)],
    });
    expect(selectLockProgress(state)).toEqual({ locked: 1, total: 3 });
  });
});
