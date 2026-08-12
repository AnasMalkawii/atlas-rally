/**
 * The complete client -> server API surface.
 *
 * Every function here is a thin, typed wrapper around a database RPC. There is
 * no game logic in this file, by design: the rules live in SQL where they
 * cannot be tampered with. If you find yourself wanting to add a decision here
 * ("should this be allowed?"), it belongs in the migration instead.
 */

import { supabase, ensureSession, friendlyError, getUserId } from '@/lib/supabase';
import {
  toGuess,
  toMatch,
  toPlayer,
  toRoom,
  toRound,
  toTeam,
  toTeamRoundScore,
} from '@/services/mappers';
import type {
  Guess,
  Match,
  MatchConfig,
  Player,
  Room,
  Round,
  Team,
  TeamRoundScore,
} from '@/types/game';

export class GameError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GameError';
  }
}

/** Calls an RPC with a session guaranteed, and normalises the error shape. */
async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  try {
    await ensureSession();
  } catch (error) {
    // Sign-in itself failed. Overwhelmingly this is either a wrong project URL
    // or anonymous sign-ins still switched off in the Supabase dashboard, and
    // saying so beats a bare "failed to fetch".
    throw new GameError(
      `Could not reach the game server. Check VITE_SUPABASE_URL, and that anonymous sign-ins are enabled in your Supabase project. (${friendlyError(error)})`,
    );
  }

  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new GameError(friendlyError(error));
  return data as T;
}

// -----------------------------------------------------------------------------
// Rooms
// -----------------------------------------------------------------------------

export interface JoinResult {
  roomId: string;
  code: string;
  playerId: string;
  rejoined?: boolean;
}

export async function createRoom(playerName: string): Promise<JoinResult> {
  return rpc<JoinResult>('create_room', { p_player_name: playerName });
}

export async function joinRoom(code: string, playerName: string): Promise<JoinResult> {
  return rpc<JoinResult>('join_room', { p_code: code, p_player_name: playerName });
}

export interface RoomPreview {
  found: boolean;
  roomId?: string;
  code?: string;
  status?: string;
  playerCount?: number;
  isMember?: boolean;
}

export async function findRoom(code: string): Promise<RoomPreview> {
  return rpc<RoomPreview>('find_room_by_code', { p_code: code });
}

export async function leaveRoom(roomId: string): Promise<void> {
  await rpc('leave_room', { p_room_id: roomId });
}

export interface HeartbeatResult {
  serverTime: string;
  playerId: string;
}

export async function heartbeat(roomId: string): Promise<HeartbeatResult> {
  return rpc<HeartbeatResult>('heartbeat', { p_room_id: roomId });
}

export async function serverTime(): Promise<string> {
  return rpc<string>('server_time');
}

// -----------------------------------------------------------------------------
// Lobby
// -----------------------------------------------------------------------------

export async function setReady(roomId: string, ready: boolean): Promise<void> {
  await rpc('set_ready', { p_room_id: roomId, p_ready: ready });
}

export async function joinTeam(teamId: string): Promise<void> {
  await rpc('join_team', { p_team_id: teamId });
}

export async function leaveTeam(roomId: string): Promise<void> {
  await rpc('leave_team', { p_room_id: roomId });
}

export async function setTeamCount(roomId: string, count: number): Promise<void> {
  await rpc('set_team_count', { p_room_id: roomId, p_count: count });
}

export async function renameTeam(teamId: string, name: string): Promise<void> {
  await rpc('rename_team', { p_team_id: teamId, p_name: name });
}

export async function assignPlayerToTeam(playerId: string, teamId: string | null): Promise<void> {
  await rpc('assign_player_to_team', { p_player_id: playerId, p_team_id: teamId });
}

export async function kickPlayer(playerId: string): Promise<void> {
  await rpc('kick_player', { p_player_id: playerId });
}

export async function updateRoomConfig(roomId: string, config: MatchConfig): Promise<MatchConfig> {
  return rpc<MatchConfig>('update_room_config', { p_room_id: roomId, p_config: config });
}

// -----------------------------------------------------------------------------
// Match
// -----------------------------------------------------------------------------

export interface StartMatchResult {
  matchId: string;
  /**
   * May be lower than requested when the Mapillary seeding script has not been
   * run, or has not resolved enough locations. The UI surfaces this rather
   * than silently shortening the match.
   */
  stageTwoRounds: number;
}

export async function startMatch(roomId: string): Promise<StartMatchResult> {
  return rpc<StartMatchResult>('start_match', { p_room_id: roomId });
}

export interface TickResult {
  phase: string;
  stage: number;
  roundNumber: number;
  phaseEndsAt: string | null;
  serverTime: string;
}

/**
 * Nudges the match forward if its deadline has passed. Safe to call from any
 * client at any time - the server ignores it unless a transition is genuinely
 * due, so a race between 24 clients still produces exactly one advance.
 */
export async function tickMatch(matchId: string): Promise<TickResult> {
  return rpc<TickResult>('tick_match', { p_match_id: matchId });
}

export async function hostAdvance(matchId: string): Promise<void> {
  await rpc('host_advance', { p_match_id: matchId });
}

export async function returnToLobby(roomId: string): Promise<void> {
  await rpc('return_to_lobby', { p_room_id: roomId });
}

export interface RerollResult {
  rerolled: boolean;
  imageId?: string;
  reason?: string;
}

/** Reports unusable street imagery and asks the server for a different place. */
export async function rerollStreetRound(roundId: string): Promise<RerollResult> {
  return rpc<RerollResult>('reroll_street_round', { p_round_id: roundId });
}

// -----------------------------------------------------------------------------
// Guessing
// -----------------------------------------------------------------------------

export interface SubmitGuessResult {
  guessId: string;
  locked: boolean;
}

export async function submitGuess(
  roundId: string,
  lat: number,
  lng: number,
  lock = false,
): Promise<SubmitGuessResult> {
  return rpc<SubmitGuessResult>('submit_guess', {
    p_round_id: roundId,
    p_lat: lat,
    p_lng: lng,
    p_lock: lock,
  });
}

// -----------------------------------------------------------------------------
// Reads
// -----------------------------------------------------------------------------
// RLS decides what comes back; these are plain selects with no filtering
// beyond the obvious, because the policies are the actual access control.

export async function fetchRoom(roomId: string): Promise<Room | null> {
  const { data, error } = await supabase.from('rooms').select('*').eq('id', roomId).maybeSingle();
  if (error) throw new GameError(friendlyError(error));
  return data ? toRoom(data) : null;
}

export async function fetchTeams(roomId: string): Promise<Team[]> {
  const { data, error } = await supabase
    .from('teams')
    .select('*')
    .eq('room_id', roomId)
    .order('slot');
  if (error) throw new GameError(friendlyError(error));
  return (data ?? []).map(toTeam);
}

export async function fetchPlayers(roomId: string): Promise<Player[]> {
  const { data, error } = await supabase
    .from('players')
    .select('*')
    .eq('room_id', roomId)
    .is('left_at', null)
    .order('joined_at');
  if (error) throw new GameError(friendlyError(error));
  return (data ?? []).map(toPlayer);
}

/**
 * Finds our own row in a room we are already a member of.
 *
 * This is the reconnection primitive: after a refresh the browser still holds
 * the anonymous session, so the seat can be recovered without asking the
 * player for their name again or creating a duplicate entry.
 */
export async function resolveLocalPlayerId(roomId: string): Promise<string | null> {
  const userId = await getUserId();
  if (!userId) return null;

  const { data, error } = await supabase
    .from('players')
    .select('id, user_id')
    .eq('room_id', roomId)
    .eq('user_id', userId)
    .is('left_at', null)
    .maybeSingle();

  if (error) throw new GameError(friendlyError(error));
  return data?.id ?? null;
}

export async function fetchMatch(matchId: string): Promise<Match | null> {
  const { data, error } = await supabase
    .from('matches')
    .select('*')
    .eq('id', matchId)
    .maybeSingle();
  if (error) throw new GameError(friendlyError(error));
  return data ? toMatch(data) : null;
}

/**
 * Returns every round the server is willing to show us. Future rounds are
 * filtered out by RLS, not by this query - so there is nothing to leak even if
 * someone calls the endpoint directly.
 */
export async function fetchRounds(matchId: string): Promise<Round[]> {
  const { data, error } = await supabase
    .from('rounds')
    .select('*')
    .eq('match_id', matchId)
    .order('ordinal');
  if (error) throw new GameError(friendlyError(error));
  return (data ?? []).map(toRound);
}

export async function fetchGuesses(roundId: string): Promise<Guess[]> {
  const { data, error } = await supabase.from('guesses').select('*').eq('round_id', roundId);
  if (error) throw new GameError(friendlyError(error));
  return (data ?? []).map(toGuess);
}

/** The local player's own pin, so a refresh mid-round restores their marker. */
export async function fetchOwnGuessCoords(
  roundId: string,
  playerId: string,
): Promise<{ lat: number; lng: number } | null> {
  const { data, error } = await supabase
    .from('guesses')
    .select('id, locked, guess_coords(lat, lng)')
    .eq('round_id', roundId)
    .eq('player_id', playerId)
    .maybeSingle();

  if (error) throw new GameError(friendlyError(error));
  if (!data) return null;

  // The embedded row comes back as an object or a single-element array
  // depending on how PostgREST resolves the relationship.
  const coords = (data as unknown as { guess_coords?: unknown }).guess_coords;
  const record = Array.isArray(coords) ? coords[0] : coords;
  if (!record) return null;

  const { lat, lng } = record as { lat: number; lng: number };
  return typeof lat === 'number' && typeof lng === 'number' ? { lat, lng } : null;
}

export async function fetchScores(matchId: string): Promise<TeamRoundScore[]> {
  const { data, error } = await supabase
    .from('team_round_scores')
    .select('*')
    .eq('match_id', matchId);
  if (error) throw new GameError(friendlyError(error));
  return (data ?? []).map(toTeamRoundScore);
}
