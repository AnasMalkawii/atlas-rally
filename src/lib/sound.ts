/**
 * Sound effects, synthesised with the Web Audio API.
 *
 * No audio files. Every sound here is a few oscillators and an envelope, which
 * means zero bytes of assets, zero network requests, nothing to host, and no
 * licensing questions - fitting for a project whose whole premise is running
 * at no cost. It also means sounds are tunable by editing numbers rather than
 * by opening an audio editor.
 *
 * Autoplay policy: browsers refuse to start an AudioContext until the user has
 * interacted with the page. Since the first sound the game plays is a click,
 * that requirement is satisfied by construction - but `resume()` is called
 * defensively anyway, because a context created before the first gesture
 * starts life suspended.
 */

const STORAGE_KEY = 'atlas-rally:sound';

export type SoundName =
  | 'click' // any button press
  | 'toggle' // switching an option on/off
  | 'place' // dropping a pin on the map
  | 'lock' // committing a guess - the moment of no return
  | 'tick' // final seconds of a countdown
  | 'reveal' // the answer appears
  | 'score' // points counting up on the results screen
  | 'start' // a round begins
  | 'victory' // final standings
  | 'error'; // an action was refused

interface SoundSettings {
  enabled: boolean;
  /** 0..1. Applied on top of each sound's own level. */
  volume: number;
}

const DEFAULTS: SoundSettings = {
  // On by default: this is a game, and the click feedback is what the feature
  // was asked for. It is one tap to turn off and the choice is remembered.
  enabled: true,
  volume: 0.5,
};

function loadSettings(): SoundSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw) as Partial<SoundSettings>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULTS.enabled,
      volume:
        typeof parsed.volume === 'number' && parsed.volume >= 0 && parsed.volume <= 1
          ? parsed.volume
          : DEFAULTS.volume,
    };
  } catch {
    // Safari private mode throws on localStorage. Not worth failing over.
    return { ...DEFAULTS };
  }
}

let settings: SoundSettings = loadSettings();
let context: AudioContext | null = null;
let master: GainNode | null = null;

const listeners = new Set<(s: SoundSettings) => void>();

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
  listeners.forEach((fn) => fn({ ...settings }));
}

/** Lazily create the context, so a muted player never allocates audio hardware. */
function ensureContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;

  if (!context) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;

    try {
      context = new Ctor();
      master = context.createGain();
      master.gain.value = settings.volume;
      master.connect(context.destination);
    } catch {
      return null;
    }
  }

  if (context.state === 'suspended') void context.resume();
  return context;
}

// -----------------------------------------------------------------------------
// Synthesis
// -----------------------------------------------------------------------------

interface ToneSpec {
  freq: number;
  /** Frequency to glide to, if the tone should sweep. */
  toFreq?: number;
  duration: number;
  type?: OscillatorType;
  /** Peak gain before the master volume. */
  level?: number;
  /** Seconds to wait before starting, for building chords and arpeggios. */
  delay?: number;
}

function tone({ freq, toFreq, duration, type = 'sine', level = 0.2, delay = 0 }: ToneSpec) {
  const ctx = ensureContext();
  if (!ctx || !master) return;

  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (toFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, toFreq), start + duration);
  }

  // A short attack then exponential decay. Linear ramps to zero click audibly;
  // exponential cannot reach zero, hence the tiny floor.
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(level, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(gain);
  gain.connect(master);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

/** Filtered noise burst, for percussive sounds a pure tone cannot make. */
function noise(duration: number, level = 0.12, frequency = 1400) {
  const ctx = ensureContext();
  if (!ctx || !master) return;

  const frames = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
  }

  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = frequency;

  const gain = ctx.createGain();
  gain.gain.value = level;

  src.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  src.start();
}

// -----------------------------------------------------------------------------
// The sounds
// -----------------------------------------------------------------------------

const RECIPES: Record<SoundName, () => void> = {
  // Short, high, quiet. A UI click should be felt more than heard - anything
  // longer becomes grating by the fiftieth press.
  click: () => tone({ freq: 660, toFreq: 880, duration: 0.05, type: 'triangle', level: 0.1 }),

  toggle: () => tone({ freq: 520, toFreq: 780, duration: 0.07, type: 'square', level: 0.07 }),

  // A soft thud: the pin meeting the map.
  place: () => {
    tone({ freq: 300, toFreq: 180, duration: 0.1, type: 'sine', level: 0.16 });
    noise(0.05, 0.05, 900);
  },

  // Two rising notes - the round's most consequential action deserves weight.
  lock: () => {
    tone({ freq: 523.25, duration: 0.12, type: 'triangle', level: 0.18 });
    tone({ freq: 783.99, duration: 0.22, type: 'triangle', level: 0.16, delay: 0.09 });
  },

  // Dry and urgent, for the last five seconds.
  tick: () => tone({ freq: 1000, duration: 0.04, type: 'square', level: 0.07 }),

  // Falling flourish as the answer lands on the map.
  reveal: () => {
    tone({ freq: 880, duration: 0.14, type: 'sine', level: 0.14 });
    tone({ freq: 659.25, duration: 0.16, type: 'sine', level: 0.13, delay: 0.1 });
    tone({ freq: 523.25, duration: 0.3, type: 'sine', level: 0.12, delay: 0.2 });
  },

  score: () => tone({ freq: 1320, duration: 0.04, type: 'triangle', level: 0.06 }),

  start: () => {
    tone({ freq: 440, duration: 0.1, type: 'triangle', level: 0.14 });
    tone({ freq: 660, duration: 0.18, type: 'triangle', level: 0.13, delay: 0.1 });
  },

  // A major arpeggio, C-E-G-C. Unmistakably a win.
  victory: () => {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) =>
      tone({ freq, duration: 0.45, type: 'triangle', level: 0.15, delay: i * 0.11 }),
    );
  },

  // Low and short. Communicates "no" without being punishing.
  error: () => tone({ freq: 220, toFreq: 160, duration: 0.16, type: 'sawtooth', level: 0.1 }),
};

// -----------------------------------------------------------------------------
// Public API
// -----------------------------------------------------------------------------

export function playSound(name: SoundName): void {
  if (!settings.enabled) return;
  try {
    RECIPES[name]?.();
  } catch {
    // Audio must never break gameplay. A browser that refuses to make noise
    // is a browser that plays the game silently.
  }
}

export function getSoundSettings(): SoundSettings {
  return { ...settings };
}

export function isSoundEnabled(): boolean {
  return settings.enabled;
}

export function setSoundEnabled(enabled: boolean): void {
  settings = { ...settings, enabled };
  persist();
  // Confirm audibly when switching on, so the setting proves itself.
  if (enabled) playSound('toggle');
}

export function toggleSound(): boolean {
  setSoundEnabled(!settings.enabled);
  return settings.enabled;
}

export function setSoundVolume(volume: number): void {
  const clamped = Math.min(1, Math.max(0, volume));
  settings = { ...settings, volume: clamped };
  if (master) master.gain.value = clamped;
  persist();
}

/** Subscribe to setting changes. Returns an unsubscribe function. */
export function subscribeToSound(listener: (s: SoundSettings) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Test seam. */
export function resetSoundForTests(): void {
  settings = { ...DEFAULTS };
  context = null;
  master = null;
  listeners.clear();
}
