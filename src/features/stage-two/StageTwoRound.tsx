import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { GuessMap } from '@/components/map/GuessMap';
import { MatchHud } from '@/features/match/MatchHud';
import { GuessControls } from '@/features/match/GuessControls';
import { StreetViewer } from '@/features/stage-two/StreetViewer';
import { useGuessing } from '@/hooks/useGuessing';
import {
  useGameStore,
  selectCurrentRound,
  selectTeamById,
  selectLocalPlayer,
} from '@/store/gameStore';
import { isStageTwoPayload } from '@/types/game';
import * as api from '@/services/gameService';

/**
 * Stage 2: explore street imagery, then place a pin.
 *
 * The transition is the heart of this stage and is driven entirely by the
 * server's phase. In `split` mode the imagery is *unmounted* the instant the
 * exploration deadline passes - not hidden behind an overlay - so there is no
 * way to keep studying it during the guessing window. In `combined` mode the
 * map is available throughout and the imagery stays up until the very end.
 */
export function StageTwoRound() {
  const state = useGameStore();
  const match = state.match;
  const round = selectCurrentRound(state);
  const localPlayer = selectLocalPlayer(state);
  const team = selectTeamById(state, localPlayer?.teamId ?? null);
  const guessing = useGuessing();

  const [rerolling, setRerolling] = useState(false);
  // One reroll attempt per round from this client; the server enforces a hard
  // cap too. Without this, several clients failing at once would each ask for
  // a new location and restart the timer repeatedly.
  const rerollAttempted = useRef<string | null>(null);

  const combined = match?.config.stageTwoTimerMode === 'combined';
  const exploring = match?.phase === 'STAGE_2_EXPLORING';
  const showImagery = exploring;
  const showMap = combined ? true : match?.phase === 'STAGE_2_GUESSING';

  useEffect(() => {
    rerollAttempted.current = null;
  }, [round?.id]);

  const handleUnavailable = useCallback(async () => {
    if (!round || rerollAttempted.current === round.id) return;
    rerollAttempted.current = round.id;

    setRerolling(true);
    try {
      await api.rerollStreetRound(round.id);
    } catch {
      // If no alternative exists the round simply continues; players will
      // still get the map and can guess blind rather than losing the round.
    } finally {
      setRerolling(false);
    }
  }, [round]);

  if (!match || !round || !isStageTwoPayload(round.payload)) return null;

  return (
    <main className="relative h-dvh w-full overflow-hidden">
      {/* --- Imagery --------------------------------------------------------- */}
      <AnimatePresence>
        {showImagery ? (
          <motion.div
            key={`imagery-${round.payload.mapillaryImageId}`}
            className="absolute inset-0 z-10"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            // Fading out as the map fades in makes the handover feel authored
            // rather than like a glitch.
            exit={{ opacity: 0, scale: 1.04 }}
            transition={{ duration: 0.45 }}
          >
            <ErrorBoundary
              label="street viewer"
              fallback={
                <div className="grid h-full place-items-center bg-abyss-850 px-6 text-center text-slate-400">
                  <p>Street imagery could not be displayed. The map will appear shortly.</p>
                </div>
              }
            >
              <StreetViewer
                imageId={round.payload.mapillaryImageId}
                onUnavailable={handleUnavailable}
              />
            </ErrorBoundary>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* --- Map ------------------------------------------------------------- */}
      {/* Mounted underneath the imagery in combined mode so it is instantly
          ready when the imagery lifts, with no tile pop-in. */}
      <div className={showMap ? 'absolute inset-0 z-0' : 'pointer-events-none absolute inset-0 -z-10 opacity-0'}>
        <ErrorBoundary label="guess map">
          <GuessMap
            value={guessing.pin}
            onChange={guessing.place}
            disabled={!guessing.canPlace}
            accentColor={team?.color}
          />
        </ErrorBoundary>
      </div>

      {/* --- HUD -------------------------------------------------------------- */}
      <div className="absolute inset-x-0 top-0 z-30">
        <MatchHud />
      </div>

      {/* --- Phase banner ------------------------------------------------------ */}
      <AnimatePresence>
        {match.phase === 'STAGE_2_GUESSING' && !combined ? (
          <motion.div
            key="guess-now"
            initial={{ opacity: 0, y: -18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ type: 'spring', damping: 20, stiffness: 260 }}
            className="pointer-events-none absolute inset-x-0 top-24 z-20 flex justify-center px-4"
          >
            <div className="glass-strong rounded-xl px-5 py-2.5 text-center">
              <p className="font-display text-sm font-bold text-white">Where were you?</p>
              <p className="text-xs text-slate-400">Place your pin before the clock runs out</p>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {rerolling ? (
        <div className="absolute inset-x-0 top-24 z-30 flex justify-center px-4">
          <div className="glass rounded-lg px-4 py-2 text-sm text-slate-300">
            Finding a different location...
          </div>
        </div>
      ) : null}

      {/* --- Controls ---------------------------------------------------------- */}
      {/* During exploration in split mode there is nothing to lock yet, so the
          bar stays out of the way of the imagery. */}
      {showMap ? (
        <div className="absolute inset-x-0 bottom-0 z-30">
          <GuessControls guessing={guessing} teamColor={team?.color} />
        </div>
      ) : (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <p className="glass mx-auto max-w-sm rounded-xl px-4 py-2.5 text-center text-sm text-slate-300">
            Look around - the map appears when time is up
          </p>
        </div>
      )}
    </main>
  );
}
