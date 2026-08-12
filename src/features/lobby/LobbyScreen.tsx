import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';

import { Button, Card } from '@/components/ui';
import { Modal } from '@/components/ui/Modal';
import { RoomHeader } from '@/features/lobby/RoomHeader';
import { TeamBoard } from '@/features/lobby/TeamBoard';
import { MatchSettings } from '@/features/lobby/MatchSettings';
import { useGameStore, selectIsHost, selectLocalPlayer } from '@/store/gameStore';
import * as api from '@/services/gameService';
import { GameError } from '@/services/gameService';
import { clearLastRoom } from '@/lib/session';

export function LobbyScreen() {
  const navigate = useNavigate();
  const state = useGameStore();
  const isHost = selectIsHost(state);
  const localPlayer = selectLocalPlayer(state);

  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const playersOnTeams = state.players.filter((p) => p.teamId);
  const readyCount = playersOnTeams.filter((p) => p.isReady).length;
  const canStart = playersOnTeams.length >= 1;

  async function toggleReady() {
    if (!localPlayer || !state.roomId) return;
    setError(null);
    try {
      await api.setReady(state.roomId, !localPlayer.isReady);
    } catch (err) {
      setError(err instanceof GameError ? err.message : 'Could not update ready state.');
    }
  }

  async function start() {
    if (!state.roomId) return;
    setError(null);
    setStarting(true);
    try {
      const result = await api.startMatch(state.roomId);

      // Stage 2 needs street imagery seeded into the database. Say so plainly
      // rather than quietly playing a shorter match than the host configured.
      if (result.stageTwoRounds < (state.room?.config.stageTwoRounds ?? 0)) {
        setNotice(
          result.stageTwoRounds === 0
            ? 'No street imagery is set up yet, so this match is flags only. Run `npm run seed:mapillary` to enable Stage 2.'
            : `Only ${result.stageTwoRounds} street location(s) were available, so Stage 2 is shorter than configured.`,
        );
      }
    } catch (err) {
      setError(err instanceof GameError ? err.message : 'Could not start the match.');
      setStarting(false);
    }
  }

  async function leave() {
    if (!state.roomId) return;
    setLeaving(true);
    try {
      await api.leaveRoom(state.roomId);
    } catch {
      // Leaving is best-effort; the heartbeat timeout will clean us up anyway.
    }
    clearLastRoom();
    navigate('/', { replace: true });
  }

  return (
    <main className="mx-auto min-h-dvh w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-8">
      <RoomHeader />

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="grid gap-5 lg:grid-cols-[1fr_360px]"
      >
        <div className="order-2 lg:order-1">
          <TeamBoard />
        </div>

        <div className="order-1 space-y-4 lg:order-2">
          <MatchSettings isHost={isHost} />

          <Card>
            {error ? (
              <p role="alert" className="mb-3 text-sm text-danger-400">
                {error}
              </p>
            ) : null}

            <div className="mb-4 flex items-center justify-between text-sm">
              <span className="text-slate-400">Ready</span>
              <span className="numeric font-display text-lg font-bold text-white">
                {readyCount}
                <span className="text-slate-500">/{playersOnTeams.length}</span>
              </span>
            </div>

            {localPlayer ? (
              <Button
                variant={localPlayer.isReady ? 'secondary' : 'success'}
                size="lg"
                fullWidth
                onClick={toggleReady}
                disabled={!localPlayer.teamId}
                className="mb-3"
              >
                {!localPlayer.teamId
                  ? 'Join a team first'
                  : localPlayer.isReady
                    ? "I'm not ready"
                    : "I'm ready"}
              </Button>
            ) : null}

            {isHost ? (
              <>
                <Button
                  size="xl"
                  fullWidth
                  onClick={start}
                  loading={starting}
                  disabled={!canStart}
                >
                  Start match
                </Button>
                {!canStart ? (
                  <p className="mt-2 text-center text-xs text-slate-500">
                    At least one player needs to be on a team.
                  </p>
                ) : readyCount < playersOnTeams.length ? (
                  <p className="mt-2 text-center text-xs text-slate-500">
                    {playersOnTeams.length - readyCount} player(s) not ready - you can start
                    anyway.
                  </p>
                ) : null}
              </>
            ) : (
              <p className="rounded-lg bg-white/4 px-3 py-3 text-center text-sm text-slate-400">
                Waiting for the host to start
              </p>
            )}

            <Button variant="ghost" size="sm" fullWidth onClick={leave} loading={leaving} className="mt-3">
              Leave room
            </Button>
          </Card>
        </div>
      </motion.div>

      <Modal open={Boolean(notice)} onClose={() => setNotice(null)} title="Heads up">
        <p className="mb-5 text-sm text-slate-300">{notice}</p>
        <Button fullWidth onClick={() => setNotice(null)}>
          Got it
        </Button>
      </Modal>
    </main>
  );
}
