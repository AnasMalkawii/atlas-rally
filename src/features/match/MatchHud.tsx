import { Badge } from '@/components/ui';
import { TimerRing } from '@/components/game/TimerRing';
import { useCountdown } from '@/hooks/useCountdown';
import { useCountdownTicks } from '@/hooks/useSound';
import { useGameStore, selectLockProgress } from '@/store/gameStore';
import { PHASE_DEFINITIONS } from '@/engine/stateMachine';
import { cn } from '@/lib/cn';

/**
 * The persistent overlay during a round: which round this is, how long is
 * left, and how many players have committed.
 *
 * Floats over the map/imagery rather than taking layout space - on a phone,
 * every pixel of map is worth more than a header bar.
 */
export function MatchHud({ className }: { className?: string }) {
  const match = useGameStore((s) => s.match);
  const state = useGameStore();
  const countdown = useCountdown(match?.phaseEndsAt ?? null, match?.phaseStartedAt ?? null);
  const progress = selectLockProgress(state);

  // Audible final countdown, but only while something is actually at stake -
  // ticking through a results screen would be nagging rather than tense.
  const phaseIsPlayable =
    match?.phase === 'STAGE_1_PLAYING' ||
    match?.phase === 'STAGE_2_EXPLORING' ||
    match?.phase === 'STAGE_2_GUESSING';
  useCountdownTicks(phaseIsPlayable ? countdown.seconds : null);

  if (!match) return null;

  const definition = PHASE_DEFINITIONS[match.phase];
  const totalRounds =
    match.stage === 1 ? match.config.stageOneRounds : match.config.stageTwoRounds;

  return (
    <div
      className={cn(
        'pointer-events-none flex items-start justify-between gap-3 p-3 sm:p-4',
        className,
      )}
    >
      <div className="pointer-events-auto glass flex items-center gap-3 rounded-xl px-3 py-2 sm:px-4">
        <div>
          <div className="flex items-center gap-2">
            <Badge tone="accent">Stage {match.stage}</Badge>
            <span className="numeric text-sm font-semibold text-white">
              Round {match.roundNumber}
              <span className="text-slate-500">/{totalRounds}</span>
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">{definition.label}</p>
        </div>
      </div>

      <div className="pointer-events-auto flex items-center gap-3">
        {progress.total > 0 ? (
          <div className="glass hidden rounded-xl px-3 py-2 text-center sm:block">
            <div className="numeric font-display text-lg leading-none font-bold text-white">
              {progress.locked}
              <span className="text-slate-500">/{progress.total}</span>
            </div>
            <div className="mt-0.5 text-[10px] tracking-wider text-slate-500 uppercase">
              locked
            </div>
          </div>
        ) : null}

        <div className="glass rounded-xl p-1.5">
          <TimerRing
            seconds={countdown.seconds}
            progress={countdown.progress}
            size={62}
            label={definition.label}
          />
        </div>
      </div>
    </div>
  );
}
