import { lazy, Suspense } from 'react';

import { LoadingState } from '@/components/ui';
import { useGameStore, selectCurrentRound } from '@/store/gameStore';
import { StageIntro } from '@/features/match/StageIntro';
import { StageOneRound } from '@/features/stage-one/StageOneRound';
import { RoundResults } from '@/features/results/RoundResults';
import { FinalResults } from '@/features/results/FinalResults';
import { DisconnectBanner } from '@/features/match/DisconnectBanner';

// MapillaryJS is the single heaviest dependency in the project and is only
// needed once Stage 2 begins - which for a default match is a couple of
// minutes in. Loading it lazily keeps Stage 1 quick to start.
const StageTwoRound = lazy(() =>
  import('@/features/stage-two/StageTwoRound').then((m) => ({ default: m.StageTwoRound })),
);

/**
 * Renders the screen for the current phase.
 *
 * This is the client-side face of the state machine: one switch, one screen
 * per phase, no conditional soup. Adding a phase means adding a case here and
 * a transition in the engine - nothing else in the app needs to know.
 */
export function MatchScreen() {
  const match = useGameStore((s) => s.match);
  const state = useGameStore();
  const round = selectCurrentRound(state);

  if (!match) return <LoadingState label="Starting the match" />;

  const content = (() => {
    switch (match.phase) {
      case 'STAGE_1_INTRO':
      case 'STAGE_2_INTRO':
        return <StageIntro />;

      case 'STAGE_1_PLAYING':
        // The match row can arrive a beat before the round row does.
        return round ? <StageOneRound /> : <LoadingState label="Loading the round" />;

      case 'STAGE_2_EXPLORING':
      case 'STAGE_2_GUESSING':
        return round ? (
          <Suspense fallback={<LoadingState label="Loading street imagery" />}>
            <StageTwoRound />
          </Suspense>
        ) : (
          <LoadingState label="Loading the round" />
        );

      case 'STAGE_1_RESULTS':
      case 'STAGE_2_RESULTS':
        return <RoundResults />;

      case 'FINAL_RESULTS':
        return <FinalResults />;

      default:
        return <LoadingState label="Syncing" />;
    }
  })();

  return (
    <>
      <DisconnectBanner />
      {content}
    </>
  );
}
