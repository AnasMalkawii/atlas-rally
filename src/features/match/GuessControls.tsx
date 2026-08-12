import { motion, AnimatePresence } from 'framer-motion';

import { Button } from '@/components/ui';
import type { Guessing } from '@/hooks/useGuessing';

/**
 * The bottom bar: place a pin, then lock it in.
 *
 * The lock is deliberately a separate, explicit action. Scoring on the first
 * tap would punish the extremely common "tap roughly, then refine" gesture,
 * and committing early is the moment of tension the whole round builds to.
 *
 * Locked state is a dead end by design - once you commit, there is nothing
 * left to do but watch the clock, so the bar says exactly that.
 */
export function GuessControls({
  guessing,
  teamColor,
}: {
  guessing: Guessing;
  teamColor?: string;
}) {
  return (
    <div className="p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4">
      <AnimatePresence mode="wait">
        {guessing.locked ? (
          <motion.div
            key="locked"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="glass-strong mx-auto flex max-w-md items-center justify-center gap-2.5 rounded-2xl px-5 py-3.5"
          >
            <span
              className="size-2.5 rounded-full"
              style={{
                backgroundColor: teamColor ?? '#4ade80',
                boxShadow: `0 0 12px ${teamColor ?? '#4ade80'}`,
              }}
              aria-hidden="true"
            />
            <span className="font-display font-bold text-white">Guess locked in</span>
            <span className="text-sm text-slate-400">- waiting for the others</span>
          </motion.div>
        ) : (
          <motion.div
            key="active"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="mx-auto max-w-md"
          >
            {guessing.error ? (
              <p
                role="alert"
                className="mb-2 rounded-lg border border-danger-400/30 bg-danger-400/12 px-3 py-2 text-center text-sm text-danger-400"
              >
                {guessing.error}
              </p>
            ) : null}

            <Button
              size="xl"
              fullWidth
              onClick={guessing.lock}
              disabled={!guessing.pin || !guessing.canPlace}
              loading={guessing.submitting}
              // `lock` plays its own two-note confirmation once the server
              // actually accepts the guess - a click here as well would fire
              // twice, and would celebrate before anything was committed.
              sound={null}
              className="shadow-2xl"
            >
              {guessing.pin ? 'Lock guess' : 'Tap the map to place your pin'}
            </Button>

            {guessing.pin ? (
              <p className="mt-2 text-center text-xs text-slate-500">
                Drag the pin to adjust - locking is final
              </p>
            ) : null}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
