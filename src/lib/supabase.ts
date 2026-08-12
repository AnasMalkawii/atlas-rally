/**
 * Supabase client + anonymous identity.
 *
 * There are no accounts in Atlas Rally: a player types a name and a room code
 * and starts playing. But the server still needs to know *who is calling* in
 * order to enforce "you cannot guess for another player" or "only the host may
 * start". Supabase anonymous auth solves both at once - it mints a real JWT
 * with a stable user id, persisted in localStorage, with no signup flow.
 *
 * That persisted session is also the reconnection story: refresh the page or
 * come back after a dropped connection, and `join_room` recognises the same
 * user id and hands back the existing seat instead of creating a new one.
 */

import { createClient, type SupabaseClient, type Session } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

/**
 * Whether the app has been configured at all. Checked at startup so a missing
 * .env produces a clear setup screen instead of a blank page and a console
 * error nobody will read.
 */
export const isSupabaseConfigured = Boolean(
  url && anonKey && !url.includes('your-project-ref') && !anonKey.includes('your-anon'),
);

export const supabase: SupabaseClient = createClient(
  url ?? 'https://placeholder.supabase.co',
  anonKey ?? 'placeholder-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      storageKey: 'atlas-rally-auth',
    },
    realtime: {
      params: {
        // 24 players each emitting guess updates is comfortably under this;
        // the cap exists to stay polite on the free plan's message budget.
        eventsPerSecond: 20,
      },
    },
  },
);

let signInPromise: Promise<Session | null> | null = null;

/**
 * Returns a session, creating an anonymous one on first use.
 *
 * Concurrent callers share a single in-flight request - without this, mounting
 * two components that both need auth would race and create two anonymous
 * users, the second silently replacing the first and orphaning the player's
 * seat in their room.
 */
export async function ensureSession(): Promise<Session | null> {
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session;

  if (!signInPromise) {
    signInPromise = supabase.auth
      .signInAnonymously()
      .then(({ data: signIn, error }) => {
        if (error) throw error;
        return signIn.session;
      })
      .finally(() => {
        signInPromise = null;
      });
  }

  return signInPromise;
}

export async function getUserId(): Promise<string | null> {
  const session = await ensureSession();
  return session?.user?.id ?? null;
}

/**
 * Turns a Supabase/Postgres error into something a player can act on.
 *
 * The RPCs raise messages written for humans ("That team is full"), so the
 * common case is simply passing the message through. This function exists to
 * catch the cases where it is not - network failures and raw Postgres codes.
 */
export function friendlyError(error: unknown): string {
  if (!error) return 'Something went wrong.';

  if (typeof error === 'object' && error !== null) {
    const e = error as { message?: string; code?: string; details?: string };

    if (e.code === 'PGRST301' || e.message?.includes('JWT')) {
      return 'Your session expired. Refresh the page to reconnect.';
    }
    if (e.message?.includes('Failed to fetch') || e.message?.includes('NetworkError')) {
      return 'Cannot reach the server. Check your connection.';
    }
    if (e.message) {
      // Postgres prefixes raised exceptions; strip that noise.
      return e.message.replace(/^(ERROR|error):\s*/i, '');
    }
    if (e.details) return e.details;
  }

  return typeof error === 'string' ? error : 'Something went wrong.';
}
