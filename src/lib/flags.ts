/**
 * Flag asset URLs.
 *
 * Flags are served as static files from /flags rather than bundled through
 * CSS - see scripts/copy-flags.mjs for the reasoning. A match shows at most
 * fifteen flags, so fetching them individually beats shipping a catalogue of
 * three hundred to every visitor.
 */

export function flagUrl(code: string): string {
  return `/flags/${code.toLowerCase()}.svg`;
}
