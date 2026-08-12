import { useMemo } from 'react';
import { motion } from 'framer-motion';

import { Badge, Button, Card } from '@/components/ui';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { ResultsMap, type ResultMarker } from '@/components/map/ResultsMap';
import { Flag } from '@/components/game/Flag';
import { useCountdown } from '@/hooks/useCountdown';
import { useSoundOnce } from '@/hooks/useSound';
import { useGameStore, selectDisplayRound, selectIsHost } from '@/store/gameStore';
import * as api from '@/services/gameService';
import { computeStandings } from '@/utils/standings';
import { formatDistance } from '@/utils/geo';
import { SCORING } from '@/config/game';
import { cn } from '@/lib/cn';

/**
 * The reveal between rounds.
 *
 * Ordering here is deliberate: the map first (where was it, how close was I),
 * then per-team results, then the running standings. That matches the order
 * players actually want the information in - the emotional beat comes before
 * the bookkeeping.
 */
export function RoundResults() {
  const state = useGameStore();
  const match = state.match;
  const round = selectDisplayRound(state);
  const isHost = selectIsHost(state);
  const countdown = useCountdown(match?.phaseEndsAt ?? null, match?.phaseStartedAt ?? null);

  const roundScores = useMemo(
    () => state.scores.filter((s) => s.roundId === round?.id),
    [state.scores, round?.id],
  );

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

  const markers = useMemo<ResultMarker[]>(() => {
    if (!round) return [];

    // One marker per *team*, using the guess that actually earned the points.
    // Plotting all 24 individual pins turns the map into confetti and makes it
    // impossible to see which team did well.
    return roundScores
      .map((score) => {
        const team = state.teams.find((t) => t.id === score.teamId);
        const guess = state.guesses.find(
          (g) => g.playerId === score.bestPlayerId && g.roundId === round.id,
        );
        if (!team || !guess?.revealedLat || !guess?.revealedLng) return null;

        return {
          id: team.id,
          lat: guess.revealedLat,
          lng: guess.revealedLng,
          label: `${team.name} - ${formatDistance(score.distanceKm ?? 0)}`,
          color: team.color,
          distanceKm: score.distanceKm,
        };
      })
      .filter((m): m is ResultMarker => m !== null);
  }, [round, roundScores, state.teams, state.guesses]);

  // Fires as the answer lands, once per round rather than on every re-render
  // (this screen re-renders on every countdown tick).
  useSoundOnce(round?.status === 'resolved', 'reveal');

  if (!match || !round) return null;

  const answer =
    round.answerLat !== null && round.answerLng !== null
      ? { lat: round.answerLat, lng: round.answerLng }
      : null;

  const topPoints = Math.max(0, ...roundScores.map((s) => s.points));
  const sortedScores = [...roundScores].sort((a, b) => b.points - a.points);

  return (
    <main className="flex h-dvh flex-col lg:flex-row">
      {/* --- Map --------------------------------------------------------------- */}
      <div className="relative h-[42dvh] shrink-0 lg:h-auto lg:flex-1">
        {answer ? (
          <ErrorBoundary label="results map">
            <ResultsMap
              answer={answer}
              answerLabel={round.answerLabel ?? 'The answer'}
              guesses={markers}
            />
          </ErrorBoundary>
        ) : (
          <div className="grid h-full place-items-center text-slate-500">Revealing...</div>
        )}

        <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-center p-3">
          <div className="glass-strong flex items-center gap-3 rounded-xl px-4 py-2.5">
            {round.answerCountryCode ? (
              <Flag code={round.answerCountryCode} className="h-7 w-10 shrink-0" />
            ) : null}
            <div>
              <p className="text-[10px] tracking-wider text-slate-500 uppercase">The answer was</p>
              <p className="font-display font-bold text-white">{round.answerLabel}</p>
            </div>
          </div>
        </div>
      </div>

      {/* --- Panel ------------------------------------------------------------- */}
      <aside className="flex min-h-0 flex-1 flex-col lg:w-[420px] lg:flex-none">
        <div className="flex items-center justify-between gap-3 border-b border-white/8 px-4 py-3">
          <div className="flex items-center gap-2">
            <Badge tone="accent">Stage {round.stage}</Badge>
            <span className="numeric text-sm font-semibold text-white">
              Round {round.roundNumber}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="numeric text-sm text-slate-400">
              Next in <span className="font-bold text-beacon-300">{countdown.seconds ?? 0}</span>
            </span>
            {isHost ? (
              <Button
                size="sm"
                onClick={() => void api.hostAdvance(match.id).catch(() => undefined)}
              >
                Next
              </Button>
            ) : null}
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          {/* --- This round ---------------------------------------------------- */}
          <section>
            <h2 className="mb-2 text-xs font-bold tracking-[0.14em] text-slate-400 uppercase">
              This round
            </h2>

            <ul className="space-y-2">
              {sortedScores.map((score, index) => {
                const team = state.teams.find((t) => t.id === score.teamId);
                if (!team) return null;

                const isWinner = score.points === topPoints && topPoints > 0;
                const bestPlayer = state.players.find((p) => p.id === score.bestPlayerId);
                const teamPlayers = state.players.filter((p) => p.teamId === team.id);

                return (
                  <motion.li
                    key={team.id}
                    initial={{ opacity: 0, x: 14 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: index * 0.07 }}
                  >
                    <Card
                      padded={false}
                      className={cn('p-3', isWinner && 'ring-1 ring-signal-400/40')}
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: team.color }}
                          aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1 truncate font-semibold text-white">
                          {team.name}
                        </span>
                        {isWinner ? <span aria-label="Round winner">👑</span> : null}
                        <span className="numeric font-display text-lg font-bold text-beacon-300">
                          +{score.points.toLocaleString('en-US')}
                        </span>
                      </div>

                      <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500">
                        <span>
                          {score.distanceKm !== null
                            ? `${formatDistance(score.distanceKm)} away`
                            : 'No guess'}
                        </span>
                        {bestPlayer ? <span>best: {bestPlayer.name}</span> : null}
                      </div>

                      {/* Individual guesses, as the brief requires - the team
                          scores on its best, but everyone sees how they did. */}
                      {teamPlayers.length > 1 ? (
                        <ul className="mt-2 space-y-1 border-t border-white/6 pt-2">
                          {teamPlayers.map((player) => {
                            const guess = state.guesses.find(
                              (g) => g.playerId === player.id && g.roundId === round.id,
                            );
                            return (
                              <li
                                key={player.id}
                                className="flex items-center justify-between text-xs"
                              >
                                <span
                                  className={cn(
                                    'truncate',
                                    player.id === score.bestPlayerId
                                      ? 'text-slate-300'
                                      : 'text-slate-500',
                                  )}
                                >
                                  {player.name}
                                </span>
                                <span className="numeric shrink-0 text-slate-500">
                                  {guess?.points != null
                                    ? `${guess.points.toLocaleString('en-US')} pts`
                                    : '-'}
                                  {guess?.distanceKm != null
                                    ? ` (${formatDistance(guess.distanceKm)})`
                                    : ''}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      ) : null}
                    </Card>
                  </motion.li>
                );
              })}
            </ul>
          </section>

          {/* --- Running total ------------------------------------------------- */}
          <section>
            <h2 className="mb-2 text-xs font-bold tracking-[0.14em] text-slate-400 uppercase">
              Standings
            </h2>

            <ul className="space-y-1.5">
              {standings.map((team) => (
                <li
                  key={team.teamId}
                  className="flex items-center gap-2.5 rounded-lg bg-white/4 px-3 py-2"
                >
                  <span className="numeric w-5 shrink-0 text-sm font-bold text-slate-500">
                    {team.rank}
                  </span>
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: team.color }}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1 truncate text-sm text-slate-200">
                    {team.teamName}
                  </span>
                  <span className="numeric text-sm font-bold text-white">
                    {team.totalScore.toLocaleString('en-US')}
                  </span>
                </li>
              ))}
            </ul>

            <p className="mt-3 text-center text-[11px] text-slate-600">
              Max {SCORING.maxPointsPerRound.toLocaleString('en-US')} per round - team scores use
              its best guess
            </p>
          </section>
        </div>
      </aside>
    </main>
  );
}
