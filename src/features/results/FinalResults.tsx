import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';

import { Badge, Button, Card } from '@/components/ui';
import { Wordmark } from '@/components/game/Wordmark';
import { useSoundOnce } from '@/hooks/useSound';
import { useGameStore, selectIsHost } from '@/store/gameStore';
import * as api from '@/services/gameService';
import { computeStandings, medalFor, ordinal } from '@/utils/standings';
import { formatDistance } from '@/utils/geo';
import { clearLastRoom } from '@/lib/session';
import { cn } from '@/lib/cn';

/**
 * Final standings.
 *
 * The podium is the payoff for the whole match, so it gets the space: medals,
 * a staggered reveal from third place upward, and confetti for the winner.
 * Detailed per-team numbers sit below for the people who want them.
 */
export function FinalResults() {
  const navigate = useNavigate();
  const state = useGameStore();
  const isHost = selectIsHost(state);
  const [leaving, setLeaving] = useState(false);

  const standings = useMemo(
    () =>
      computeStandings(
        state.teams.map((t) => ({ id: t.id, name: t.name, color: t.color })),
        state.scores.map((s) => ({
          roundId: s.roundId,
          teamId: s.teamId,
          stage: s.stage,
          roundNumber: s.roundNumber,
          points: s.points,
          distanceKm: s.distanceKm,
          bestPlayerId: s.bestPlayerId,
        })),
      ),
    [state.teams, state.scores],
  );

  const winner = standings[0];
  const nobodyScored = standings.length > 0 && standings.every((t) => t.totalScore === 0);

  // A fanfare over "nobody scored" would be mocking. Same rule as the confetti.
  useSoundOnce(standings.length > 0 && !nobodyScored, 'victory');

  // Best individual guess across the whole match - a nice consolation for
  // someone whose team lost but who personally nailed one round.
  const bestPlayer = useMemo(() => {
    let best: { name: string; distanceKm: number; points: number } | null = null;
    for (const guess of state.guesses) {
      if (guess.distanceKm === null || guess.points === null) continue;
      if (!best || guess.distanceKm < best.distanceKm) {
        const player = state.players.find((p) => p.id === guess.playerId);
        if (player) best = { name: player.name, distanceKm: guess.distanceKm, points: guess.points };
      }
    }
    return best;
  }, [state.guesses, state.players]);

  async function playAgain() {
    if (!state.roomId) return;
    try {
      await api.returnToLobby(state.roomId);
    } catch {
      /* the host may have already reset it */
    }
  }

  async function exit() {
    setLeaving(true);
    if (state.roomId) {
      try {
        await api.leaveRoom(state.roomId);
      } catch {
        /* best effort */
      }
    }
    clearLastRoom();
    navigate('/', { replace: true });
  }

  return (
    <main className="relative min-h-dvh overflow-hidden px-4 py-8 sm:px-6">
      {nobodyScored ? null : <Confetti />}

      <div className="relative mx-auto max-w-4xl">
        <Wordmark compact className="mb-8 justify-center" />

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="mb-8 text-center"
        >
          <p className="mb-2 text-xs font-bold tracking-[0.32em] text-slate-500 uppercase">
            Final standings
          </p>
          {!winner ? (
            <h1 className="font-display text-3xl font-bold text-white">No scores recorded</h1>
          ) : nobodyScored ? (
            // Everyone timed out, or the whole room disconnected. Declaring a
            // winner on zero points - let alone handing out a gold medal - reads
            // as a bug rather than a result.
            <>
              <h1 className="font-display text-3xl font-bold text-white sm:text-4xl">
                Nobody found the world
              </h1>
              <p className="mt-2 text-slate-400">No guesses landed this match.</p>
            </>
          ) : (
            <>
              <h1 className="font-display text-4xl font-extrabold sm:text-5xl">
                <span style={{ color: winner.color }}>{winner.teamName}</span>
              </h1>
              <p className="mt-2 text-slate-400">
                wins with{' '}
                <span className="numeric font-bold text-white">
                  {winner.totalScore.toLocaleString('en-US')}
                </span>{' '}
                points
              </p>
            </>
          )}
        </motion.div>

        {/* --- Podium ---------------------------------------------------------- */}
        <ul className="mb-6 space-y-2.5">
          {standings.map((team, index) => {
            // A medal has to be earned. Tied-on-zero teams all share rank 1,
            // which would otherwise hand every one of them a gold.
            const medal = team.totalScore > 0 ? medalFor(team.rank) : null;

            return (
              <motion.li
                key={team.teamId}
                initial={{ opacity: 0, x: -24 }}
                animate={{ opacity: 1, x: 0 }}
                // Reveal downward from first place; the winner lands first.
                transition={{ delay: 0.25 + index * 0.11, type: 'spring', damping: 20 }}
              >
                <Card
                  strong={team.rank === 1 && !nobodyScored}
                  padded={false}
                  className={cn(
                    'p-4 transition-shadow',
                    team.rank === 1 && !nobodyScored && 'ring-1 ring-signal-400/45',
                  )}
                >
                  <div className="flex items-center gap-3">
                    <span className="w-9 shrink-0 text-center text-2xl">
                      {medal ?? (
                        <span className="numeric text-base font-bold text-slate-600">
                          {ordinal(team.rank)}
                        </span>
                      )}
                    </span>

                    <span
                      className="size-3 shrink-0 rounded-full"
                      style={{
                        backgroundColor: team.color,
                        boxShadow: `0 0 14px ${team.color}90`,
                      }}
                      aria-hidden="true"
                    />

                    <div className="min-w-0 flex-1">
                      <p className="truncate font-display text-lg font-bold text-white">
                        {team.teamName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {team.roundsWon} round{team.roundsWon === 1 ? '' : 's'} won
                        {team.averageDistanceKm !== null
                          ? ` - avg ${formatDistance(team.averageDistanceKm)}`
                          : ''}
                      </p>
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="numeric font-display text-2xl font-extrabold text-white">
                        {team.totalScore.toLocaleString('en-US')}
                      </p>
                      <p className="numeric text-[11px] text-slate-500">
                        {team.stageOneScore.toLocaleString('en-US')} +{' '}
                        {team.stageTwoScore.toLocaleString('en-US')}
                      </p>
                    </div>
                  </div>
                </Card>
              </motion.li>
            );
          })}
        </ul>

        {/* --- Highlights ------------------------------------------------------ */}
        {bestPlayer ? (
          <Card className="mb-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="text-2xl">🎯</span>
                <div>
                  <p className="text-xs tracking-wider text-slate-500 uppercase">
                    Closest guess of the match
                  </p>
                  <p className="font-semibold text-white">{bestPlayer.name}</p>
                </div>
              </div>
              <Badge tone="success">{formatDistance(bestPlayer.distanceKm)} away</Badge>
            </div>
          </Card>
        ) : null}

        {/* --- Actions --------------------------------------------------------- */}
        <div className="flex flex-col gap-3 sm:flex-row">
          {isHost ? (
            <Button size="lg" fullWidth onClick={playAgain}>
              Back to the lobby
            </Button>
          ) : (
            <p className="flex-1 rounded-xl bg-white/4 px-4 py-3 text-center text-sm text-slate-400">
              Waiting for the host to start another match
            </p>
          )}
          <Button variant="ghost" size="lg" onClick={exit} loading={leaving}>
            Leave
          </Button>
        </div>
      </div>
    </main>
  );
}

/**
 * Cheap CSS confetti. No library, no canvas, no runtime cost worth measuring -
 * and it respects prefers-reduced-motion via the global rule in index.css.
 */
function Confetti() {
  const [pieces] = useState(() =>
    Array.from({ length: 44 }, (_, i) => ({
      id: i,
      left: Math.random() * 100,
      delay: Math.random() * 2.4,
      duration: 2.6 + Math.random() * 2,
      color: ['#38bdf8', '#fbbf24', '#4ade80', '#fb7185', '#a78bfa'][i % 5],
      size: 6 + Math.random() * 7,
    })),
  );

  const [visible, setVisible] = useState(true);
  useEffect(() => {
    // Stop after the celebration lands so the DOM does not keep animating for
    // however long people sit on this screen.
    const id = window.setTimeout(() => setVisible(false), 7000);
    return () => window.clearTimeout(id);
  }, []);

  if (!visible) return null;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {pieces.map((piece) => (
        <span
          key={piece.id}
          className="absolute top-0 block rounded-sm"
          style={{
            left: `${piece.left}%`,
            width: piece.size,
            height: piece.size * 0.55,
            backgroundColor: piece.color,
            animation: `confetti ${piece.duration}s ease-out ${piece.delay}s forwards`,
          }}
        />
      ))}
    </div>
  );
}
