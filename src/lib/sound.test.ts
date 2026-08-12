import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  getSoundSettings,
  isSoundEnabled,
  playSound,
  setSoundEnabled,
  setSoundVolume,
  subscribeToSound,
  toggleSound,
  resetSoundForTests,
} from '@/lib/sound';

/**
 * The audio engine is verified through its observable contract - settings,
 * persistence, and never throwing - rather than by asserting on oscillator
 * graphs. jsdom has no Web Audio implementation, which makes "does it survive
 * a browser without audio" a free and genuinely useful test.
 */

describe('sound settings', () => {
  beforeEach(() => {
    localStorage.clear();
    resetSoundForTests();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('is on by default', () => {
    expect(isSoundEnabled()).toBe(true);
    expect(getSoundSettings().volume).toBeGreaterThan(0);
  });

  it('toggles', () => {
    expect(toggleSound()).toBe(false);
    expect(isSoundEnabled()).toBe(false);
    expect(toggleSound()).toBe(true);
    expect(isSoundEnabled()).toBe(true);
  });

  it('persists the choice', () => {
    setSoundEnabled(false);
    const stored = JSON.parse(localStorage.getItem('atlas-rally:sound') ?? '{}');
    expect(stored.enabled).toBe(false);
  });

  it('clamps volume into 0..1', () => {
    setSoundVolume(5);
    expect(getSoundSettings().volume).toBe(1);
    setSoundVolume(-2);
    expect(getSoundSettings().volume).toBe(0);
    setSoundVolume(0.3);
    expect(getSoundSettings().volume).toBeCloseTo(0.3, 5);
  });

  it('notifies subscribers on change', () => {
    const seen: boolean[] = [];
    const unsubscribe = subscribeToSound((s) => seen.push(s.enabled));

    setSoundEnabled(false);
    setSoundEnabled(true);
    unsubscribe();
    setSoundEnabled(false);

    // Two updates while subscribed, none after unsubscribing.
    expect(seen).toEqual([false, true]);
  });
});

describe('playback resilience', () => {
  beforeEach(() => {
    localStorage.clear();
    resetSoundForTests();
  });

  it('never throws in an environment with no Web Audio', () => {
    // jsdom provides no AudioContext, which is exactly the situation an old or
    // locked-down browser presents. Sound must degrade to silence, not to a
    // crashed round.
    expect(() => {
      playSound('click');
      playSound('lock');
      playSound('victory');
      playSound('tick');
      playSound('reveal');
    }).not.toThrow();
  });

  it('does nothing at all when muted', () => {
    setSoundEnabled(false);
    expect(() => playSound('click')).not.toThrow();
    expect(isSoundEnabled()).toBe(false);
  });

  it('survives an unknown sound name', () => {
    expect(() => playSound('nope' as never)).not.toThrow();
  });

  it('survives localStorage being unavailable', () => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new Error('QuotaExceededError');
    };

    // Safari in private mode throws here; a nickname preference must not take
    // the game down with it.
    expect(() => setSoundEnabled(false)).not.toThrow();

    Storage.prototype.setItem = original;
  });
});

describe('countdown tick behaviour', () => {
  beforeEach(() => {
    localStorage.clear();
    resetSoundForTests();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('exposes a stable settings object', () => {
    // Returning a copy matters: React state comparisons would otherwise see
    // the same mutated reference and skip re-rendering the toggle.
    const a = getSoundSettings();
    setSoundEnabled(false);
    const b = getSoundSettings();
    expect(a).not.toBe(b);
    expect(a.enabled).toBe(true);
    expect(b.enabled).toBe(false);
  });
});
