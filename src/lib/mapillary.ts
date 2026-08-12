/**
 * Mapillary configuration.
 *
 * The token is a public client token by design: MapillaryJS runs in the
 * browser and must authenticate from there. Mapillary client tokens are
 * read-only and free, with no credit card and no overage billing.
 */

export const MAPILLARY_TOKEN = import.meta.env.VITE_MAPILLARY_TOKEN;

/**
 * Whether Stage 2 can run at all.
 *
 * Checked before mounting the viewer so a missing token produces a clear
 * setup message rather than an opaque failure inside a WebGL canvas.
 */
export const isMapillaryConfigured = Boolean(
  MAPILLARY_TOKEN && MAPILLARY_TOKEN.startsWith('MLY|') && !MAPILLARY_TOKEN.includes('your'),
);
