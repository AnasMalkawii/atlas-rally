import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';

import { Button, Card, FieldError, Input, Label } from '@/components/ui';
import { Wordmark } from '@/components/game/Wordmark';
import { createRoom, findRoom, GameError } from '@/services/gameService';
import { normalizeRoomCode, validatePlayerName, validateRoomCode } from '@/utils/validation';
import { savePlayerName, loadPlayerName } from '@/lib/session';
import { LOBBY_LIMITS } from '@/config/game';

type Mode = 'menu' | 'create' | 'join';

export function HomeScreen() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [mode, setMode] = useState<Mode>('menu');
  const [name, setName] = useState(loadPlayerName());
  const [code, setCode] = useState(() => normalizeRoomCode(searchParams.get('code') ?? ''));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // A shared link like /?code=ABCD12 should land straight on the join form.
  useEffect(() => {
    if (searchParams.get('code')) setMode('join');
  }, [searchParams]);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const validName = validatePlayerName(name);
    if (!validName.ok) return setError(validName.error);

    setBusy(true);
    try {
      savePlayerName(validName.value);
      const result = await createRoom(validName.value);
      navigate(`/r/${result.code}`, { replace: true });
    } catch (err) {
      setError(err instanceof GameError ? err.message : 'Could not create a room.');
      setBusy(false);
    }
  }

  async function handleJoin(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const validName = validatePlayerName(name);
    if (!validName.ok) return setError(validName.error);

    const validCode = validateRoomCode(code);
    if (!validCode.ok) return setError(validCode.error);

    setBusy(true);
    try {
      // Check the room exists before navigating, so a typo produces a clear
      // message here rather than a dead-end screen.
      const preview = await findRoom(validCode.value);
      if (!preview.found) {
        setError('No room with that code. Check it with the host.');
        setBusy(false);
        return;
      }

      savePlayerName(validName.value);
      navigate(`/r/${validCode.value}`, { replace: true });
    } catch (err) {
      setError(err instanceof GameError ? err.message : 'Could not reach the server.');
      setBusy(false);
    }
  }

  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-5 py-10">
      {/* Decorative meridians. Purely atmospheric, hidden from assistive tech. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.13]"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 50%, transparent 28%, rgba(56,189,248,.5) 28.4%, transparent 29%),' +
            'radial-gradient(circle at 50% 50%, transparent 44%, rgba(167,139,250,.4) 44.4%, transparent 45%),' +
            'radial-gradient(circle at 50% 50%, transparent 62%, rgba(56,189,248,.3) 62.4%, transparent 63%)',
          backgroundSize: '150vmax 150vmax',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
        }}
      />

      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="relative w-full max-w-md"
      >
        <div className="mb-8 text-center">
          <Wordmark className="mb-5 justify-center" />
          <h1 className="font-display text-3xl leading-[1.1] font-extrabold text-white sm:text-4xl">
            Where in the world
            <br />
            <span className="bg-gradient-to-r from-beacon-300 via-beacon-400 to-violet-400 bg-clip-text text-transparent">
              are you?
            </span>
          </h1>
          <p className="mx-auto mt-3 max-w-sm text-[15px] text-slate-400">
            Flags, streets, and a ticking clock. Pin the map faster than your friends - up to
            eight teams, no account needed.
          </p>
        </div>

        <Card strong>
          {mode === 'menu' ? (
            <div className="space-y-3">
              <Button size="xl" fullWidth onClick={() => setMode('create')}>
                Create a game
              </Button>
              <Button size="xl" variant="secondary" fullWidth onClick={() => setMode('join')}>
                Join with a code
              </Button>
            </div>
          ) : null}

          {mode === 'create' ? (
            <form onSubmit={handleCreate} noValidate>
              <h2 className="mb-4 text-lg font-bold text-white">Create a game</h2>

              <Label htmlFor="host-name">Your name</Label>
              <Input
                id="host-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Anas"
                maxLength={LOBBY_LIMITS.maxPlayerNameLength}
                autoComplete="nickname"
                autoFocus
                error={error}
              />
              <FieldError>{error}</FieldError>

              <div className="mt-5 flex gap-3">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setMode('menu');
                    setError(null);
                  }}
                >
                  Back
                </Button>
                <Button type="submit" fullWidth loading={busy}>
                  Create room
                </Button>
              </div>
            </form>
          ) : null}

          {mode === 'join' ? (
            <form onSubmit={handleJoin} noValidate>
              <h2 className="mb-4 text-lg font-bold text-white">Join a game</h2>

              <Label htmlFor="room-code">Room code</Label>
              <Input
                id="room-code"
                value={code}
                onChange={(e) => setCode(normalizeRoomCode(e.target.value))}
                placeholder="ABCD12"
                // inputMode + autoCapitalize keep phone keyboards sensible for
                // a field that only ever contains uppercase letters and digits.
                inputMode="text"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                maxLength={LOBBY_LIMITS.roomCodeLength}
                autoFocus
                className="room-code text-center text-xl"
              />

              <div className="mt-4">
                <Label htmlFor="player-name">Your name</Label>
                <Input
                  id="player-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Sara"
                  maxLength={LOBBY_LIMITS.maxPlayerNameLength}
                  autoComplete="nickname"
                  error={error}
                />
              </div>
              <FieldError>{error}</FieldError>

              <div className="mt-5 flex gap-3">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setMode('menu');
                    setError(null);
                  }}
                >
                  Back
                </Button>
                <Button type="submit" fullWidth loading={busy}>
                  Join room
                </Button>
              </div>
            </form>
          ) : null}
        </Card>

        <ul className="mt-7 grid grid-cols-3 gap-3 text-center text-xs text-slate-500">
          <li>
            <div className="mb-1 text-lg">🚩</div>
            Stage 1 - Flags
          </li>
          <li>
            <div className="mb-1 text-lg">🛣️</div>
            Stage 2 - Streets
          </li>
          <li>
            <div className="mb-1 text-lg">🏆</div>
            Team scoring
          </li>
        </ul>
      </motion.div>
    </main>
  );
}
