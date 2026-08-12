import { motion } from 'framer-motion';

import { Button } from '@/components/ui';
import { useCountdown } from '@/hooks/useCountdown';
import { useSoundOnce } from '@/hooks/useSound';
import { useGameStore, selectIsHost } from '@/store/gameStore';
import * as api from '@/services/gameService';

/**
 * Full-screen splash between stages.
 *
 * Its real job is pacing: the jump from a results table straight into a live
 * timer is jarring, and this gives everyone a beat to look up from their phone
 * before the next round starts counting down.
 */
export function StageIntro() {
  const match = useGameStore((s) => s.match);
  const state = useGameStore();
  const isHost = selectIsHost(state);
  const countdown = useCountdown(match?.phaseEndsAt ?? null, match?.phaseStartedAt ?? null);

  useSoundOnce(Boolean(match), 'start');

  if (!match) return null;

  const isStageOne = match.phase === 'STAGE_1_INTRO';
  const rounds = isStageOne ? match.config.stageOneRounds : match.config.stageTwoRounds;

  return (
    <main className="grid min-h-dvh place-items-center px-6">
      <motion.div
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="text-center"
      >
        <motion.div
          className="mb-5 text-6xl sm:text-7xl"
          initial={{ rotate: -8, y: -10 }}
          animate={{ rotate: 0, y: 0 }}
          transition={{ type: 'spring', damping: 12, stiffness: 180 }}
        >
          {isStageOne ? '🚩' : '🛣️'}
        </motion.div>

        <p className="mb-2 text-xs font-bold tracking-[0.32em] text-beacon-400 uppercase">
          Stage {isStageOne ? 'One' : 'Two'}
        </p>

        <h1 className="font-display text-4xl font-extrabold text-white sm:text-6xl">
          {isStageOne ? 'Flags' : 'Streets'}
        </h1>

        <p className="mx-auto mt-4 max-w-md text-[15px] text-slate-400">
          {isStageOne
            ? 'A flag appears. Drop your pin where that country sits on the map - the closer you land, the more you score.'
            : 'You are dropped into a street somewhere on Earth. Look around, then pin where you think you are.'}
        </p>

        <p className="numeric mt-6 text-sm text-slate-500">
          {rounds} round{rounds === 1 ? '' : 's'} - starting in{' '}
          <span className="font-bold text-beacon-300">{countdown.seconds ?? 0}</span>
        </p>

        {isHost ? (
          <Button
            variant="secondary"
            className="mt-6"
            onClick={() => void api.hostAdvance(match.id).catch(() => undefined)}
          >
            Skip
          </Button>
        ) : null}
      </motion.div>
    </main>
  );
}
