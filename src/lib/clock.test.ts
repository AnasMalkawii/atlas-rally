import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  recordClockSample,
  serverNow,
  msUntil,
  secondsUntil,
  clockOffsetMs,
  isClockCalibrated,
  resetClock,
} from '@/lib/clock';

describe('server clock calibration', () => {
  beforeEach(() => {
    resetClock();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-08-11T12:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    resetClock();
  });

  it('reports no offset before any sample', () => {
    expect(isClockCalibrated()).toBe(false);
    expect(clockOffsetMs()).toBe(0);
    expect(serverNow()).toBe(Date.now());
  });

  it('detects a browser clock running behind the server', () => {
    const local = Date.now();
    // The server is 30s ahead; the round trip took 100ms.
    recordClockSample(local, new Date(local + 30_000).toISOString(), local + 100);

    expect(isClockCalibrated()).toBe(true);
    // Half the round trip is attributed to each leg, so the estimate lands
    // within ~50ms of the true offset.
    expect(clockOffsetMs()).toBeGreaterThan(29_900);
    expect(clockOffsetMs()).toBeLessThan(30_100);
  });

  it('detects a browser clock running ahead of the server', () => {
    const local = Date.now();
    recordClockSample(local, new Date(local - 45_000).toISOString(), local + 60);
    expect(clockOffsetMs()).toBeLessThan(-44_900);
  });

  it('prefers the sample with the lowest round-trip time', () => {
    const local = Date.now();

    // A slow, jittery sample first...
    recordClockSample(local, new Date(local + 5_000).toISOString(), local + 4_000);
    // ...then a fast, clean one that should win.
    recordClockSample(local, new Date(local + 10_000).toISOString(), local + 40);

    expect(clockOffsetMs()).toBeGreaterThan(9_900);
  });

  it('ignores implausible samples', () => {
    const local = Date.now();

    recordClockSample(local, 'not-a-date', local + 50);
    expect(isClockCalibrated()).toBe(false);

    // Negative round trip - the clock moved backwards mid-request.
    recordClockSample(local, new Date(local).toISOString(), local - 500);
    expect(isClockCalibrated()).toBe(false);

    // Absurdly slow request; too noisy to learn anything from.
    recordClockSample(local, new Date(local).toISOString(), local + 60_000);
    expect(isClockCalibrated()).toBe(false);
  });
});

describe('deadline maths', () => {
  beforeEach(() => {
    resetClock();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-08-11T12:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    resetClock();
  });

  it('measures time remaining against the server clock, not the local one', () => {
    const deadline = new Date('2026-08-11T12:00:30.000Z').toISOString();
    expect(msUntil(deadline)).toBe(30_000);

    // The browser is 10s behind the server, so only 20s really remain.
    const local = Date.now();
    recordClockSample(local, new Date(local + 10_000).toISOString(), local + 20);

    expect(msUntil(deadline)).toBeGreaterThan(19_800);
    expect(msUntil(deadline)).toBeLessThan(20_100);
  });

  it('floors at zero rather than going negative', () => {
    const past = new Date('2026-08-11T11:59:00.000Z').toISOString();
    expect(msUntil(past)).toBe(0);
    expect(secondsUntil(past)).toBe(0);
  });

  it('rounds seconds up so the final second still shows as 1', () => {
    vi.setSystemTime(new Date('2026-08-11T12:00:00.000Z'));
    expect(secondsUntil(new Date('2026-08-11T12:00:00.400Z').toISOString())).toBe(1);
    expect(secondsUntil(new Date('2026-08-11T12:00:04.100Z').toISOString())).toBe(5);
  });

  it('returns null when there is no deadline', () => {
    expect(msUntil(null)).toBeNull();
    expect(msUntil(undefined)).toBeNull();
    expect(secondsUntil(null)).toBeNull();
    expect(msUntil('garbage')).toBeNull();
  });
});
