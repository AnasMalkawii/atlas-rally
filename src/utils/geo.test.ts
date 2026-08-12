import { describe, it, expect } from 'vitest';
import {
  haversineDistanceKm,
  normalizeLng,
  clampLat,
  isValidLatLng,
  shortestPathLine,
  midpoint,
  formatDistance,
} from '@/utils/geo';

describe('haversineDistanceKm', () => {
  it('returns zero for identical points', () => {
    expect(haversineDistanceKm({ lat: 31.95, lng: 35.91 }, { lat: 31.95, lng: 35.91 })).toBe(0);
  });

  // Reference distances from great-circle calculators, within 0.5%.
  it.each([
    ['London to Paris', { lat: 51.5074, lng: -0.1278 }, { lat: 48.8566, lng: 2.3522 }, 343],
    ['New York to London', { lat: 40.7128, lng: -74.006 }, { lat: 51.5074, lng: -0.1278 }, 5570],
    ['Amman to Cairo', { lat: 31.9539, lng: 35.9106 }, { lat: 30.0444, lng: 31.2357 }, 494],
    ['Sydney to Tokyo', { lat: -33.8688, lng: 151.2093 }, { lat: 35.6762, lng: 139.6503 }, 7823],
    ['Cape Town to Rio', { lat: -33.9249, lng: 18.4241 }, { lat: -22.9068, lng: -43.1729 }, 6075],
  ])('%s', (_name, a, b, expected) => {
    const actual = haversineDistanceKm(a as { lat: number; lng: number }, b as { lat: number; lng: number });
    expect(Math.abs(actual - (expected as number)) / (expected as number)).toBeLessThan(0.005);
  });

  it('is symmetric', () => {
    const a = { lat: 12, lng: -34 };
    const b = { lat: -56, lng: 78 };
    expect(haversineDistanceKm(a, b)).toBeCloseTo(haversineDistanceKm(b, a), 9);
  });

  it('handles antipodal points without NaN', () => {
    // The classic failure mode: floating point pushes the sqrt argument above
    // 1 and asin returns NaN unless it is clamped.
    const distance = haversineDistanceKm({ lat: 0, lng: 0 }, { lat: 0, lng: 180 });
    expect(Number.isNaN(distance)).toBe(false);
    expect(distance).toBeCloseTo(20015, 0);
  });

  it('measures across the antimeridian by the short way', () => {
    const distance = haversineDistanceKm({ lat: 0, lng: 179 }, { lat: 0, lng: -179 });
    expect(distance).toBeLessThan(250);
  });
});

describe('normalizeLng', () => {
  it('leaves in-range values alone', () => {
    expect(normalizeLng(0)).toBe(0);
    expect(normalizeLng(-180)).toBe(-180);
    expect(normalizeLng(180)).toBe(180);
  });

  it('wraps a map panned repeatedly eastward', () => {
    expect(normalizeLng(190)).toBeCloseTo(-170, 6);
    expect(normalizeLng(-190)).toBeCloseTo(170, 6);
    expect(normalizeLng(370)).toBeCloseTo(10, 6);
    expect(normalizeLng(-370)).toBeCloseTo(-10, 6);
  });

  it('normalises the antimeridian to a single canonical value', () => {
    // Panning the world three times right yields lng 900 for the same place.
    // +180 and -180 are the same meridian; the function settles on -180 so
    // that a wrapped coordinate always compares equal to itself.
    expect(normalizeLng(900)).toBe(-180);
    expect(normalizeLng(540)).toBe(-180);
    expect(Math.abs(normalizeLng(900))).toBe(180);
  });

  it('always lands inside the valid range', () => {
    for (let lng = -1080; lng <= 1080; lng += 7) {
      const normalized = normalizeLng(lng);
      expect(normalized).toBeGreaterThanOrEqual(-180);
      expect(normalized).toBeLessThanOrEqual(180);
    }
  });
});

describe('clampLat', () => {
  it('clamps beyond the poles', () => {
    expect(clampLat(95)).toBe(90);
    expect(clampLat(-95)).toBe(-90);
    expect(clampLat(45)).toBe(45);
  });
});

describe('isValidLatLng', () => {
  it('accepts real coordinates', () => {
    expect(isValidLatLng({ lat: 0, lng: 0 })).toBe(true);
    expect(isValidLatLng({ lat: -89.9, lng: 179.9 })).toBe(true);
  });

  it('rejects anything a hostile client might send', () => {
    expect(isValidLatLng(null)).toBe(false);
    expect(isValidLatLng(undefined)).toBe(false);
    expect(isValidLatLng('0,0')).toBe(false);
    expect(isValidLatLng({ lat: 91, lng: 0 })).toBe(false);
    expect(isValidLatLng({ lat: 0, lng: 181 })).toBe(false);
    expect(isValidLatLng({ lat: NaN, lng: 0 })).toBe(false);
    expect(isValidLatLng({ lat: Infinity, lng: 0 })).toBe(false);
    expect(isValidLatLng({ lat: 0 })).toBe(false);
  });
});

describe('shortestPathLine', () => {
  it('does not wrap the long way round the world', () => {
    const [from, to] = shortestPathLine({ lat: 35, lng: 139 }, { lat: 37, lng: -122 });
    // Tokyo to San Francisco should be a ~99 degree hop east, not 261 west.
    expect(Math.abs(to[0] - from[0])).toBeLessThan(180);
  });

  it('keeps ordinary pairs untouched', () => {
    const [from, to] = shortestPathLine({ lat: 51, lng: 0 }, { lat: 48, lng: 2 });
    expect(from).toEqual([0, 51]);
    expect(to).toEqual([2, 48]);
  });
});

describe('midpoint', () => {
  it('sits halfway between two points', () => {
    const mid = midpoint({ lat: 0, lng: 0 }, { lat: 10, lng: 20 });
    expect(mid.lat).toBeCloseTo(5, 6);
    expect(mid.lng).toBeCloseTo(10, 6);
  });
});

describe('formatDistance', () => {
  it('uses metres under a kilometre', () => {
    expect(formatDistance(0)).toBe('0 m');
    expect(formatDistance(0.42)).toBe('420 m');
  });

  it('uses one decimal in the single digits', () => {
    expect(formatDistance(4.27)).toBe('4.3 km');
  });

  it('rounds and groups larger distances', () => {
    expect(formatDistance(5570.4)).toBe('5,570 km');
  });

  it('survives non-finite input', () => {
    expect(formatDistance(NaN)).toBe('-');
  });
});
