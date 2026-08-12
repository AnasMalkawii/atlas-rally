/**
 * Small localStorage helpers for continuity across reloads.
 *
 * Nothing here is security-relevant: the real identity is the Supabase
 * anonymous session (see lib/supabase.ts). These just save the player from
 * retyping their name, and let a refreshed tab find its way back into a room
 * without a round trip.
 *
 * Every access is wrapped in try/catch because localStorage throws in Safari
 * private browsing and when a browser blocks storage entirely - a game should
 * not fail to load over a nicety like remembering a nickname.
 */

const NAME_KEY = 'atlas-rally:player-name';
const ROOM_KEY = 'atlas-rally:last-room';

export function savePlayerName(name: string): void {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    /* storage unavailable - not worth surfacing */
  }
}

export function loadPlayerName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export interface LastRoom {
  code: string;
  roomId: string;
  playerId: string;
}

export function saveLastRoom(room: LastRoom): void {
  try {
    localStorage.setItem(ROOM_KEY, JSON.stringify(room));
  } catch {
    /* ignore */
  }
}

export function loadLastRoom(): LastRoom | null {
  try {
    const raw = localStorage.getItem(ROOM_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastRoom>;
    if (!parsed.code || !parsed.roomId || !parsed.playerId) return null;
    return parsed as LastRoom;
  } catch {
    return null;
  }
}

export function clearLastRoom(): void {
  try {
    localStorage.removeItem(ROOM_KEY);
  } catch {
    /* ignore */
  }
}
