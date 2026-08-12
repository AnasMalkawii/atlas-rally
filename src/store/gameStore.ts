/**
 * The single client-side view of the match.
 *
 * This store is a *cache of server state*, not a source of truth. Realtime
 * events and fetches write into it; components read from it. The only local-
 * only field is `pendingGuess` - the pin the player has dragged but not yet
 * committed - and even that is reconciled against the server on lock.
 *
 * Deliberately not modelled with per-screen state: there is one match, one
 * phase, one authoritative set of rows, and every screen is a projection of
 * that. Scattered booleans are exactly what the brief asked us to avoid.
 */

import { create } from 'zustand';
import type {
  Guess,
  Match,
  PendingGuess,
  Player,
  Room,
  Round,
  Team,
  TeamRoundScore,
} from '@/types/game';
import type { GamePhase } from '@/engine/stateMachine';

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'offline';

interface GameState {
  // --- Identity -------------------------------------------------------------
  /** Our row id in `players`, resolved on join. */
  localPlayerId: string | null;
  roomId: string | null;

  // --- Server state ---------------------------------------------------------
  room: Room | null;
  teams: Team[];
  players: Player[];
  match: Match | null;
  rounds: Round[];
  /** Guesses for the current round only; cleared on round change. */
  guesses: Guess[];
  scores: TeamRoundScore[];

  // --- Local-only -----------------------------------------------------------
  pendingGuess: PendingGuess | null;
  connection: ConnectionStatus;
  error: string | null;
  /** True between "player pressed Lock" and the server confirming. */
  submitting: boolean;

  // --- Actions --------------------------------------------------------------
  setIdentity: (roomId: string, playerId: string) => void;
  setRoom: (room: Room | null) => void;
  setTeams: (teams: Team[]) => void;
  upsertTeam: (team: Team) => void;
  removeTeam: (teamId: string) => void;
  setPlayers: (players: Player[]) => void;
  upsertPlayer: (player: Player) => void;
  setMatch: (match: Match | null) => void;
  setRounds: (rounds: Round[]) => void;
  upsertRound: (round: Round) => void;
  setGuesses: (guesses: Guess[]) => void;
  upsertGuess: (guess: Guess) => void;
  setScores: (scores: TeamRoundScore[]) => void;
  upsertScore: (score: TeamRoundScore) => void;
  setPendingGuess: (guess: PendingGuess | null) => void;
  setConnection: (status: ConnectionStatus) => void;
  setError: (error: string | null) => void;
  setSubmitting: (submitting: boolean) => void;
  reset: () => void;
}

/** Generic id-keyed upsert that preserves list order and avoids duplicates. */
function upsertById<T extends { id: string }>(list: T[], item: T): T[] {
  const index = list.findIndex((entry) => entry.id === item.id);
  if (index === -1) return [...list, item];
  const next = list.slice();
  next[index] = item;
  return next;
}

const initialState = {
  localPlayerId: null,
  roomId: null,
  room: null,
  teams: [],
  players: [],
  match: null,
  rounds: [],
  guesses: [],
  scores: [],
  pendingGuess: null,
  connection: 'connecting' as ConnectionStatus,
  error: null,
  submitting: false,
};

export const useGameStore = create<GameState>((set) => ({
  ...initialState,

  setIdentity: (roomId, playerId) => set({ roomId, localPlayerId: playerId }),
  setRoom: (room) => set({ room }),

  setTeams: (teams) => set({ teams: [...teams].sort((a, b) => a.slot - b.slot) }),
  upsertTeam: (team) =>
    set((state) => ({ teams: upsertById(state.teams, team).sort((a, b) => a.slot - b.slot) })),
  removeTeam: (teamId) => set((state) => ({ teams: state.teams.filter((t) => t.id !== teamId) })),

  setPlayers: (players) => set({ players: players.filter((p) => !p.leftAt) }),
  upsertPlayer: (player) =>
    set((state) => {
      // A player who left is removed rather than kept with a flag: every
      // consumer wants "who is here", and filtering at each call site is how
      // ghost players end up in one list and not another.
      if (player.leftAt) {
        return { players: state.players.filter((p) => p.id !== player.id) };
      }
      return { players: upsertById(state.players, player) };
    }),

  setMatch: (match) => set({ match }),

  setRounds: (rounds) => set({ rounds: [...rounds].sort((a, b) => a.ordinal - b.ordinal) }),
  upsertRound: (round) =>
    set((state) => ({
      rounds: upsertById(state.rounds, round).sort((a, b) => a.ordinal - b.ordinal),
    })),

  setGuesses: (guesses) => set({ guesses }),
  upsertGuess: (guess) => set((state) => ({ guesses: upsertById(state.guesses, guess) })),

  setScores: (scores) => set({ scores }),
  upsertScore: (score) => set((state) => ({ scores: upsertById(state.scores, score) })),

  setPendingGuess: (pendingGuess) => set({ pendingGuess }),
  setConnection: (connection) => set({ connection }),
  setError: (error) => set({ error }),
  setSubmitting: (submitting) => set({ submitting }),

  reset: () => set({ ...initialState }),
}));

// -----------------------------------------------------------------------------
// Selectors
// -----------------------------------------------------------------------------
// Plain functions over a snapshot rather than hooks, so they are trivially
// testable and usable outside React.

export interface GameSnapshot {
  room: Room | null;
  teams: Team[];
  players: Player[];
  match: Match | null;
  rounds: Round[];
  guesses: Guess[];
  scores: TeamRoundScore[];
  localPlayerId: string | null;
}

export function selectLocalPlayer(state: GameSnapshot): Player | null {
  if (!state.localPlayerId) return null;
  return state.players.find((p) => p.id === state.localPlayerId) ?? null;
}

export function selectIsHost(state: GameSnapshot): boolean {
  return Boolean(
    state.room?.hostPlayerId && state.localPlayerId && state.room.hostPlayerId === state.localPlayerId,
  );
}

export function selectCurrentRound(state: GameSnapshot): Round | null {
  if (!state.match?.currentRoundId) return null;
  return state.rounds.find((r) => r.id === state.match!.currentRoundId) ?? null;
}

/**
 * During results we want the round that was just played. `currentRoundId` is
 * cleared between stages, so fall back to the highest-ordinal resolved round.
 */
export function selectDisplayRound(state: GameSnapshot): Round | null {
  const current = selectCurrentRound(state);
  if (current) return current;
  const resolved = state.rounds.filter((r) => r.status === 'resolved');
  return resolved.length ? resolved[resolved.length - 1] : null;
}

export function selectPhase(state: GameSnapshot): GamePhase {
  if (!state.match) return 'LOBBY';
  return state.match.phase;
}

export function selectTeamById(state: GameSnapshot, teamId: string | null): Team | null {
  if (!teamId) return null;
  return state.teams.find((t) => t.id === teamId) ?? null;
}

export function selectPlayersInTeam(state: GameSnapshot, teamId: string): Player[] {
  return state.players.filter((p) => p.teamId === teamId);
}

export function selectUnassignedPlayers(state: GameSnapshot): Player[] {
  return state.players.filter((p) => !p.teamId);
}

/** Has the local player locked their guess for the round on screen? */
export function selectLocalGuess(state: GameSnapshot): Guess | null {
  if (!state.localPlayerId) return null;
  return state.guesses.find((g) => g.playerId === state.localPlayerId) ?? null;
}

/** "3 / 5 locked in" for the live progress indicator. */
export function selectLockProgress(state: GameSnapshot): { locked: number; total: number } {
  const competing = state.players.filter((p) => p.teamId);
  const locked = state.guesses.filter((g) => g.locked).length;
  return { locked, total: competing.length };
}
