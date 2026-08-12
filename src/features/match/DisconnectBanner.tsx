import { AnimatePresence, motion } from 'framer-motion';
import { useGameStore } from '@/store/gameStore';

/**
 * Connection warning during a live match.
 *
 * Worth its own component because a dropped connection mid-round is the single
 * most confusing thing that can happen: the timer keeps ticking (it is derived
 * from a server deadline, not from a local countdown) while nothing else
 * updates. Saying so explicitly turns "the game froze" into "my wifi blipped".
 *
 * Reassurance is accurate, not soothing noise: a locked guess really is safe,
 * because it was committed server-side the moment it was locked.
 */
export function DisconnectBanner() {
  const connection = useGameStore((s) => s.connection);
  const degraded = connection === 'reconnecting' || connection === 'offline';

  return (
    <AnimatePresence>
      {degraded ? (
        <motion.div
          initial={{ opacity: 0, y: -40 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -40 }}
          role="status"
          aria-live="polite"
          className="fixed inset-x-0 top-0 z-50 flex justify-center p-2"
        >
          <div className="glass-strong flex items-center gap-2.5 rounded-full border-signal-400/30 px-4 py-2">
            <span className="size-2 animate-pulse rounded-full bg-signal-400" aria-hidden="true" />
            <span className="text-sm text-slate-200">
              {connection === 'offline' ? 'Offline' : 'Reconnecting'} - your locked guesses are
              safe
            </span>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
