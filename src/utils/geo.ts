/**
 * Geographic maths.
 *
 * A hand-rolled Haversine implementation is used rather than pulling in
 * Turf.js: the game needs exactly one function from it, and @turf/distance
 * plus its helpers costs far more bundle weight than twelve lines of
 * trigonometry. The formula is standard and covered by tests against known
 * city-to-city distances.
 */

export interface LatLng {
  lat: number;
  lng: number;
}

/** Mean Earth radius in kilometres (IUGG). */
export const EARTH_RADIUS_KM = 6371.0088;

const DEG_TO_RAD = Math.PI / 180;

/**
 * Great-circle distance between two points, in kilometres.
 *
 * Haversine is numerically stable for the small distances where the simpler
 * spherical law of cosines degrades, which matters here because a pinpoint
 * guess in Stage 2 can legitimately be a few metres out.
 */
export function haversineDistanceKm(a: LatLng, b: LatLng): number {
  const lat1 = a.lat * DEG_TO_RAD;
  const lat2 = b.lat * DEG_TO_RAD;
  const dLat = (b.lat - a.lat) * DEG_TO_RAD;
  const dLng = (b.lng - a.lng) * DEG_TO_RAD;

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);

  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;

  // clamp guards against floating point pushing h a hair above 1 for
  // antipodal points, which would make asin/sqrt produce NaN.
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Longitudes wrap. A player who pans the world map three times to the right
 * and clicks is at lng 900, which is geographically identical to lng 180 but
 * would break distance maths and database checks. Normalise to [-180, 180].
 */
export function normalizeLng(lng: number): number {
  if (lng >= -180 && lng <= 180) return lng;
  const wrapped = ((((lng + 180) % 360) + 360) % 360) - 180;
  return wrapped;
}

/** Latitude cannot wrap; Web Mercator cannot render beyond ~85 anyway. */
export function clampLat(lat: number): number {
  return Math.min(90, Math.max(-90, lat));
}

export function normalizeLatLng(point: LatLng): LatLng {
  return { lat: clampLat(point.lat), lng: normalizeLng(point.lng) };
}

export function isValidLatLng(point: unknown): point is LatLng {
  if (typeof point !== 'object' || point === null) return false;
  const candidate = point as Partial<LatLng>;
  return (
    typeof candidate.lat === 'number' &&
    typeof candidate.lng === 'number' &&
    Number.isFinite(candidate.lat) &&
    Number.isFinite(candidate.lng) &&
    candidate.lat >= -90 &&
    candidate.lat <= 90 &&
    candidate.lng >= -180 &&
    candidate.lng <= 180
  );
}

/**
 * Build the shortest-path line between two points for drawing on the results
 * map. Without this, a guess in Japan and an answer in California render as a
 * line stretching backwards across the entire world.
 */
export function shortestPathLine(from: LatLng, to: LatLng): [[number, number], [number, number]] {
  const fromLng = normalizeLng(from.lng);
  let toLng = normalizeLng(to.lng);

  const delta = toLng - fromLng;
  if (delta > 180) toLng -= 360;
  else if (delta < -180) toLng += 360;

  return [
    [fromLng, from.lat],
    [toLng, to.lat],
  ];
}

/**
 * Midpoint along the great circle, used to anchor the distance label drawn on
 * the results map.
 */
export function midpoint(a: LatLng, b: LatLng): LatLng {
  const [start, end] = shortestPathLine(a, b);
  return { lat: (start[1] + end[1]) / 2, lng: normalizeLng((start[0] + end[0]) / 2) };
}

/** Human-readable distance. Sub-kilometre guesses deserve metres. */
export function formatDistance(km: number): string {
  if (!Number.isFinite(km)) return '-';
  if (km < 1) return `${Math.round(km * 1000)} m`;
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km).toLocaleString('en-US')} km`;
}
