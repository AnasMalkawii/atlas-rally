/**
 * React bindings for the sound system.
 *
 * The audio engine itself is framework-free (src/lib/sound.ts); this is the
 * thin layer that lets components read and change the setting and re-render
 * when it changes.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getSoundSettings,
  playSound,
  setSoundEnabled,
  setSoundVolume,
  subscribeToSound,
  toggleSound,
  type SoundName,
} from '@/lib/sound';

export function useSound() {
  const [settings, setSettings] = useState(getSoundSettings);

  useEffect(() => subscribeToSound(setSettings), []);

  return {
    enabled: settings.enabled,
    volume: settings.volume,
    play: playSound,
    toggle: toggleSound,
    setEnabled: setSoundEnabled,
    setVolume: setSoundVolume,
  };
}

/**
 * Plays a sound once, when `active` first becomes true.
 *
 * Used for moments rather than actions - the answer being revealed, a match
 * being won. Without the latch these would retrigger on every re-render, and
 * a results screen re-renders on every countdown tick.
 */
export function useSoundOnce(active: boolean, name: SoundName): void {
  const fired = useRef(false);

  useEffect(() => {
    if (active && !fired.current) {
      fired.current = true;
      playSound(name);
    } else if (!active) {
      fired.current = false;
    }
  }, [active, name]);
}

/**
 * Ticks through the final seconds of a countdown.
 *
 * Fires once per whole second below the threshold, driven by the value the UI
 * is already rendering, so the audible tick and the visible number never
 * disagree.
 */
export function useCountdownTicks(seconds: number | null, threshold = 5): void {
  const lastTicked = useRef<number | null>(null);
  const play = useCallback(() => playSound('tick'), []);

  useEffect(() => {
    if (seconds === null || seconds > threshold || seconds <= 0) {
      if (seconds === null || seconds > threshold) lastTicked.current = null;
      return;
    }
    if (lastTicked.current !== seconds) {
      lastTicked.current = seconds;
      play();
    }
  }, [seconds, threshold, play]);
}
