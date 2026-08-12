import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { GuessMap } from '@/components/map/GuessMap';
import { Flag, HeroFlag } from '@/components/game/Flag';
import { MatchHud } from '@/features/match/MatchHud';
import { GuessControls } from '@/features/match/GuessControls';
import { useGuessing } from '@/hooks/useGuessing';
import { useGameStore, selectCurrentRound, selectTeamById, selectLocalPlayer } from '@/store/gameStore';
import { isStageOnePayload } from '@/types/game';

/**
 * Stage 1: a flag, a world map, and a pin.
 *
 * The flag is a floating panel over a full-bleed map rather than a split
 * layout. Splitting the screen would shrink the map on a phone to the point
 * where precise guessing becomes frustrating, and the map is where the actual
 * decision happens.
 */
export function StageOneRound() {
  const state = useGameStore();
  const round = selectCurrentRound(state);
  const localPlayer = selectLocalPlayer(state);
  const team = selectTeamById(state, localPlayer?.teamId ?? null);
  const guessing = useGuessing();

  // On a phone the flag panel can cover the part of the map you want to click,
  // so it can be collapsed to a thumbnail.
  const [flagMinimised, setFlagMinimised] = useState(false);

  if (!round || !isStageOnePayload(round.payload)) return null;

  const countryCode = round.payload.countryCode;

  return (
    <main className="relative h-dvh w-full overflow-hidden">
      <ErrorBoundary
        label="guess map"
        fallback={
          <div className="grid h-full place-items-center bg-abyss-850 px-6 text-center">
            <div>
              <p className="mb-2 text-lg font-bold text-white">The map could not load</p>
              <p className="text-sm text-slate-400">
                Your browser may not support WebGL. The round will continue without you.
              </p>
            </div>
          </div>
        }
      >
        <GuessMap
          value={guessing.pin}
          onChange={guessing.place}
          disabled={!guessing.canPlace}
          accentColor={team?.color}
        />
      </ErrorBoundary>

      {/* --- HUD ------------------------------------------------------------ */}
      <div className="absolute inset-x-0 top-0 z-20">
        <MatchHud />
      </div>

      {/* --- The flag ------------------------------------------------------- */}
      <div className="pointer-events-none absolute inset-x-0 top-20 z-10 flex justify-center px-4 sm:top-24">
        <AnimatePresence mode="wait">
          {flagMinimised ? (
            <motion.button
              key="mini"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              onClick={() => setFlagMinimised(false)}
              className="glass pointer-events-auto flex items-center gap-2 rounded-xl p-2 pr-3"
              aria-label="Show the flag"
            >
              <Flag code={countryCode} hideName className="h-8 w-11 rounded" />
              <span className="text-xs text-slate-400">Show</span>
            </motion.button>
          ) : (
            <motion.div
              key="full"
              initial={{ opacity: 0, y: -18, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.94 }}
              transition={{ type: 'spring', damping: 22, stiffness: 260 }}
              className="glass-strong pointer-events-auto relative rounded-2xl p-4 sm:p-5"
            >
              <button
                onClick={() => setFlagMinimised(true)}
                className="absolute top-2 right-2 z-10 grid size-7 place-items-center rounded-lg text-slate-500 transition-colors hover:bg-white/10 hover:text-white"
                aria-label="Minimise the flag"
              >
                −
              </button>

              <p className="mb-3 text-center text-[10px] font-bold tracking-[0.24em] text-slate-500 uppercase">
                Where is this country?
              </p>

              <div className="flex justify-center">
                <HeroFlag code={countryCode} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* --- Guess controls -------------------------------------------------- */}
      <div className="absolute inset-x-0 bottom-0 z-20">
        <GuessControls guessing={guessing} teamColor={team?.color} />
      </div>
    </main>
  );
}

