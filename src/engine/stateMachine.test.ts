import { describe, it, expect } from 'vitest';
import {
  GAME_PHASES,
  PHASE_DEFINITIONS,
  advancePhase,
  assertTransition,
  canGuess,
  canTransition,
  isMatchOver,
  phaseDurationSeconds,
  shouldShowImagery,
  shouldShowMap,
  type GamePhase,
} from '@/engine/stateMachine';
import { DEFAULT_MATCH_CONFIG } from '@/config/game';

const CONFIG = {
  stageOneRounds: 3,
  stageTwoRounds: 2,
  stageTwoTimerMode: 'split' as const,
};

describe('phase table', () => {
  it('defines every phase exactly once', () => {
    expect(new Set(GAME_PHASES).size).toBe(GAME_PHASES.length);
    for (const phase of GAME_PHASES) {
      expect(PHASE_DEFINITIONS[phase]).toBeDefined();
    }
  });

  it('only ever points at phases that exist', () => {
    for (const phase of GAME_PHASES) {
      for (const next of PHASE_DEFINITIONS[phase].next) {
        expect(GAME_PHASES).toContain(next);
      }
    }
  });

  it('treats final results as terminal', () => {
    expect(PHASE_DEFINITIONS.FINAL_RESULTS.next).toHaveLength(0);
    expect(isMatchOver('FINAL_RESULTS')).toBe(true);
  });

  it('never lets the host skip a phase where players are guessing', () => {
    // Skipping a live guessing phase would let a host snipe the round from
    // under everyone; the SQL enforces this too.
    for (const phase of GAME_PHASES) {
      const definition = PHASE_DEFINITIONS[phase];
      if (definition.acceptsGuesses) expect(definition.hostSkippable).toBe(false);
    }
  });
});

describe('canTransition', () => {
  it('permits the documented transitions', () => {
    expect(canTransition('LOBBY', 'STAGE_1_INTRO')).toBe(true);
    expect(canTransition('STAGE_1_PLAYING', 'STAGE_1_RESULTS')).toBe(true);
    expect(canTransition('STAGE_1_RESULTS', 'STAGE_2_INTRO')).toBe(true);
    expect(canTransition('STAGE_2_GUESSING', 'STAGE_2_RESULTS')).toBe(true);
    expect(canTransition('STAGE_2_RESULTS', 'FINAL_RESULTS')).toBe(true);
  });

  it('rejects jumps that would skip gameplay', () => {
    expect(canTransition('LOBBY', 'FINAL_RESULTS')).toBe(false);
    expect(canTransition('STAGE_1_PLAYING', 'STAGE_2_EXPLORING')).toBe(false);
    expect(canTransition('FINAL_RESULTS', 'LOBBY')).toBe(false);
    expect(canTransition('STAGE_1_INTRO', 'STAGE_1_RESULTS')).toBe(false);
  });

  it('throws on an illegal transition', () => {
    expect(() => assertTransition('LOBBY', 'FINAL_RESULTS')).toThrow(/Illegal phase transition/);
    expect(() => assertTransition('LOBBY', 'LOBBY')).not.toThrow();
    expect(() => assertTransition('LOBBY', 'STAGE_1_INTRO')).not.toThrow();
  });
});

describe('advancePhase - round progression', () => {
  it('starts round 1 after the intro', () => {
    const result = advancePhase({ phase: 'STAGE_1_INTRO', roundNumber: 0, ...CONFIG });
    expect(result.phase).toBe('STAGE_1_PLAYING');
    expect(result.roundNumber).toBe(1);
    expect(result.startsNewRound).toBe(true);
  });

  it('goes from playing to results without changing the round number', () => {
    const result = advancePhase({ phase: 'STAGE_1_PLAYING', roundNumber: 2, ...CONFIG });
    expect(result.phase).toBe('STAGE_1_RESULTS');
    expect(result.roundNumber).toBe(2);
    expect(result.startsNewRound).toBe(false);
  });

  it('advances to the next round while rounds remain', () => {
    const result = advancePhase({ phase: 'STAGE_1_RESULTS', roundNumber: 1, ...CONFIG });
    expect(result.phase).toBe('STAGE_1_PLAYING');
    expect(result.roundNumber).toBe(2);
    expect(result.startsNewRound).toBe(true);
  });

  it('moves to stage 2 after the final stage 1 round', () => {
    const result = advancePhase({ phase: 'STAGE_1_RESULTS', roundNumber: 3, ...CONFIG });
    expect(result.phase).toBe('STAGE_2_INTRO');
    expect(result.roundNumber).toBe(1);
  });

  it('skips stage 2 entirely when it has zero rounds', () => {
    const result = advancePhase({
      phase: 'STAGE_1_RESULTS',
      roundNumber: 3,
      ...CONFIG,
      stageTwoRounds: 0,
    });
    expect(result.phase).toBe('FINAL_RESULTS');
  });

  it('runs exploring then guessing then results in stage 2', () => {
    expect(advancePhase({ phase: 'STAGE_2_EXPLORING', roundNumber: 1, ...CONFIG }).phase).toBe(
      'STAGE_2_GUESSING',
    );
    expect(advancePhase({ phase: 'STAGE_2_GUESSING', roundNumber: 1, ...CONFIG }).phase).toBe(
      'STAGE_2_RESULTS',
    );
  });

  it('ends the match after the final stage 2 round', () => {
    const result = advancePhase({ phase: 'STAGE_2_RESULTS', roundNumber: 2, ...CONFIG });
    expect(result.phase).toBe('FINAL_RESULTS');
  });

  it('is idempotent once the match is over', () => {
    const result = advancePhase({ phase: 'FINAL_RESULTS', roundNumber: 2, ...CONFIG });
    expect(result.phase).toBe('FINAL_RESULTS');
  });
});

describe('advancePhase - full match walkthrough', () => {
  it('plays a 3 + 2 match through every phase in order', () => {
    const visited: Array<{ phase: GamePhase; round: number }> = [];
    let phase: GamePhase = 'LOBBY';
    let roundNumber = 0;

    // Bounded so a broken transition table fails the test instead of hanging.
    for (let step = 0; step < 60 && phase !== 'FINAL_RESULTS'; step += 1) {
      const previous = phase;
      const result = advancePhase({ phase, roundNumber, ...CONFIG });

      // Every step the engine takes must be one the phase table allows.
      expect(canTransition(previous, result.phase)).toBe(true);

      phase = result.phase;
      roundNumber = result.roundNumber;
      visited.push({ phase, round: roundNumber });
    }

    expect(phase).toBe('FINAL_RESULTS');

    const playing = visited.filter((v) => v.phase === 'STAGE_1_PLAYING');
    const exploring = visited.filter((v) => v.phase === 'STAGE_2_EXPLORING');

    expect(playing.map((v) => v.round)).toEqual([1, 2, 3]);
    expect(exploring.map((v) => v.round)).toEqual([1, 2]);
  });

  it('handles a single-round flags-only match', () => {
    let phase: GamePhase = 'LOBBY';
    let roundNumber = 0;
    const config = { stageOneRounds: 1, stageTwoRounds: 0, stageTwoTimerMode: 'split' as const };

    const sequence: GamePhase[] = [];
    for (let step = 0; step < 20 && phase !== 'FINAL_RESULTS'; step += 1) {
      const result = advancePhase({ phase, roundNumber, ...config });
      phase = result.phase;
      roundNumber = result.roundNumber;
      sequence.push(phase);
    }

    expect(sequence).toEqual([
      'STAGE_1_INTRO',
      'STAGE_1_PLAYING',
      'STAGE_1_RESULTS',
      'FINAL_RESULTS',
    ]);
  });
});

describe('phaseDurationSeconds', () => {
  const config = {
    introSeconds: 5,
    stageOneGuessSeconds: 30,
    stageTwoExploreSeconds: 30,
    stageTwoGuessSeconds: 15,
    stageTwoTimerMode: 'split' as const,
    resultsSeconds: 12,
  };

  it('maps each timed phase to its configured duration', () => {
    expect(phaseDurationSeconds('STAGE_1_INTRO', config)).toBe(5);
    expect(phaseDurationSeconds('STAGE_1_PLAYING', config)).toBe(30);
    expect(phaseDurationSeconds('STAGE_1_RESULTS', config)).toBe(12);
    expect(phaseDurationSeconds('STAGE_2_EXPLORING', config)).toBe(30);
    expect(phaseDurationSeconds('STAGE_2_GUESSING', config)).toBe(15);
  });

  it('shortens the stage 2 guessing window in combined mode', () => {
    // In combined mode the map was available all along, so the guessing phase
    // is just a moment to commit rather than a second full timer.
    const combined = { ...config, stageTwoTimerMode: 'combined' as const };
    expect(phaseDurationSeconds('STAGE_2_GUESSING', combined)).toBe(3);
    expect(phaseDurationSeconds('STAGE_2_EXPLORING', combined)).toBe(30);
  });

  it('returns null for phases with no deadline', () => {
    expect(phaseDurationSeconds('LOBBY', config)).toBeNull();
    expect(phaseDurationSeconds('FINAL_RESULTS', config)).toBeNull();
  });

  it('accepts the shipped defaults', () => {
    expect(phaseDurationSeconds('STAGE_1_PLAYING', DEFAULT_MATCH_CONFIG)).toBe(
      DEFAULT_MATCH_CONFIG.stageOneGuessSeconds,
    );
  });
});

describe('guessing windows', () => {
  it('accepts guesses only while a round is live', () => {
    expect(canGuess('STAGE_1_PLAYING', 'split')).toBe(true);
    expect(canGuess('STAGE_2_GUESSING', 'split')).toBe(true);
    expect(canGuess('STAGE_1_RESULTS', 'split')).toBe(false);
    expect(canGuess('LOBBY', 'split')).toBe(false);
    expect(canGuess('FINAL_RESULTS', 'split')).toBe(false);
  });

  it('keeps the map closed while exploring in split mode', () => {
    expect(canGuess('STAGE_2_EXPLORING', 'split')).toBe(false);
    expect(shouldShowMap('STAGE_2_EXPLORING', 'split')).toBe(false);
  });

  it('opens the map during exploration in combined mode', () => {
    expect(canGuess('STAGE_2_EXPLORING', 'combined')).toBe(true);
    expect(shouldShowMap('STAGE_2_EXPLORING', 'combined')).toBe(true);
  });

  it('shows imagery only while exploring', () => {
    expect(shouldShowImagery('STAGE_2_EXPLORING')).toBe(true);
    expect(shouldShowImagery('STAGE_2_GUESSING')).toBe(false);
    expect(shouldShowImagery('STAGE_1_PLAYING')).toBe(false);
  });
});
