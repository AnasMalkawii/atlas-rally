import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { Button, Card, FieldError, Input, Label, LoadingState } from '@/components/ui';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { Wordmark } from '@/components/game/Wordmark';
import { useRoomSync } from '@/hooks/useRoomSync';
import { useGameStore } from '@/store/gameStore';
import * as api from '@/services/gameService';
import { GameError } from '@/services/gameService';
import { loadPlayerName, savePlayerName, saveLastRoom } from '@/lib/session';
import { normalizeRoomCode, validatePlayerName } from '@/utils/validation';
import { LOBBY_LIMITS } from '@/config/game';
import { LobbyScreen } from '@/features/lobby/LobbyScreen';
import { MatchScreen } from '@/features/match/MatchScreen';

type Status = 'resolving' | 'needs-join' | 'ready' | 'error';

/**
 * Owns the room lifecycle: resolve identity, join if needed, then hand off to
 * either the lobby or the match.
 *
 * The join step is separated from the home screen on purpose - it makes a
 * direct link (`/r/ABCD12`) a first-class way into a game, which is how people
 * actually share these with friends.
 */
export function RoomScreen() {
  const { code: rawCode } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const code = normalizeRoomCode(rawCode ?? '');

  const [status, setStatus] = useState<Status>('resolving');
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState(loadPlayerName());
  const [busy, setBusy] = useState(false);

  const roomId = useGameStore((s) => s.roomId);
  const room = useGameStore((s) => s.room);
  const match = useGameStore((s) => s.match);
  const setIdentity = useGameStore((s) => s.setIdentity);
  const resetStore = useGameStore((s) => s.reset);

  // Everything below only runs once identity is settled; useRoomSync ignores a
  // null roomId, so it is safe to call unconditionally at the top level.
  useRoomSync(status === 'ready' ? roomId : null);

  const resolve = useCallback(async () => {
    if (!code) {
      setStatus('error');
      setError('That room code is not valid.');
      return;
    }

    try {
      const preview = await api.findRoom(code);

      if (!preview.found || !preview.roomId) {
        setStatus('error');
        setError('That room no longer exists. It may have been closed.');
        return;
      }

      if (preview.isMember) {
        // Reconnecting: we already have a seat here.
        const playerId = await api.resolveLocalPlayerId(preview.roomId);
        if (playerId) {
          setIdentity(preview.roomId, playerId);
          saveLastRoom({ code, roomId: preview.roomId, playerId });
          setStatus('ready');
          return;
        }
      }

      if (preview.status !== 'lobby') {
        setStatus('error');
        setError('That match is already under way. Ask the host to start a new one.');
        return;
      }

      setStatus('needs-join');
    } catch (err) {
      setStatus('error');
      setError(err instanceof GameError ? err.message : 'Could not reach the server.');
    }
  }, [code, setIdentity]);

  useEffect(() => {
    resetStore();
    void resolve();
    return () => resetStore();
  }, [resolve, resetStore]);

  async function handleJoin(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const validName = validatePlayerName(name);
    if (!validName.ok) return setError(validName.error);

    setBusy(true);
    try {
      const result = await api.joinRoom(code, validName.value);
      savePlayerName(validName.value);
      saveLastRoom({ code, roomId: result.roomId, playerId: result.playerId });
      setIdentity(result.roomId, result.playerId);
      setStatus('ready');
    } catch (err) {
      setError(err instanceof GameError ? err.message : 'Could not join that room.');
      setBusy(false);
    }
  }

  // --- Resolving ------------------------------------------------------------
  if (status === 'resolving') {
    return (
      <main className="grid min-h-dvh place-items-center">
        <LoadingState label="Finding the room" />
      </main>
    );
  }

  // --- Something went wrong -------------------------------------------------
  if (status === 'error') {
    return (
      <main className="grid min-h-dvh place-items-center p-5">
        <Card strong className="w-full max-w-md text-center">
          <div className="mb-3 text-4xl">🗺️</div>
          <h1 className="mb-2 text-xl font-bold text-white">Room not available</h1>
          <p className="mb-6 text-sm text-slate-400">{error}</p>
          <Button fullWidth onClick={() => navigate('/', { replace: true })}>
            Back to the start
          </Button>
        </Card>
      </main>
    );
  }

  // --- Join form ------------------------------------------------------------
  if (status === 'needs-join') {
    return (
      <main className="grid min-h-dvh place-items-center p-5">
        <div className="w-full max-w-md">
          <Wordmark className="mb-6 justify-center" />
          <Card strong>
            <form onSubmit={handleJoin} noValidate>
              <p className="mb-1 text-xs tracking-wider text-slate-400 uppercase">Joining room</p>
              <p className="room-code mb-5 text-2xl text-beacon-300">{code}</p>

              <Label htmlFor="join-name">Your name</Label>
              <Input
                id="join-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ali"
                maxLength={LOBBY_LIMITS.maxPlayerNameLength}
                autoComplete="nickname"
                autoFocus
                error={error}
              />
              <FieldError>{error}</FieldError>

              <Button type="submit" size="lg" fullWidth loading={busy} className="mt-5">
                Join the game
              </Button>
            </form>
          </Card>
        </div>
      </main>
    );
  }

  // --- In the room ----------------------------------------------------------
  if (!room) {
    return (
      <main className="grid min-h-dvh place-items-center">
        <LoadingState label="Syncing the lobby" />
      </main>
    );
  }

  const inMatch = Boolean(match && match.status !== 'abandoned' && room.status !== 'lobby');

  return (
    <ErrorBoundary label={inMatch ? 'match' : 'lobby'}>
      {inMatch ? <MatchScreen /> : <LobbyScreen />}
    </ErrorBoundary>
  );
}
