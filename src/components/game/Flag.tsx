import { useState } from 'react';
import { cn } from '@/lib/cn';
import { flagUrl } from '@/lib/flags';
import { getCountry } from '@/data/countries';

export interface FlagProps {
  /** ISO 3166-1 alpha-2, case-insensitive. */
  code: string;
  className?: string;
  /** Hides the country name from assistive tech - used during a live round. */
  hideName?: boolean;
}

/**
 * Renders a flag as an SVG image.
 *
 * Not emoji. Flag emoji are regional-indicator pairs that Windows deliberately
 * does not render - Chrome on Windows shows the letters "JO" instead of
 * Jordan's flag, which would hand the answer to every Windows player and to
 * nobody else. The SVGs come from `flag-icons` (MIT), served locally, so there
 * is no third-party request at runtime.
 */
export function Flag({ code, className, hideName }: FlagProps) {
  const normalized = code?.toLowerCase() ?? '';
  const country = getCountry(normalized);
  const [failed, setFailed] = useState(false);

  const label = hideName
    ? 'Flag of a country - guess where it is'
    : `Flag of ${country?.name ?? normalized.toUpperCase()}`;

  if (failed || !normalized) {
    return (
      <span
        className={cn('block rounded-lg bg-abyss-800 ring-1 ring-white/15', className)}
        role="img"
        aria-label={label}
      />
    );
  }

  return (
    <img
      src={flagUrl(normalized)}
      alt=""
      // The image is decorative; the accessible name lives on the wrapper role
      // so it can be suppressed during a live round without an empty alt
      // leaking the country name through the filename.
      role="img"
      aria-label={label}
      loading="eager"
      decoding="async"
      onError={() => setFailed(true)}
      className={cn('block rounded-lg object-cover shadow-2xl ring-1 ring-white/15', className)}
    />
  );
}

/** Big hero flag for the Stage 1 round screen. */
export function HeroFlag({ code }: { code: string }) {
  return (
    <div className="relative">
      {/* Colour bloom sampled from the flag itself, so the panel feels lit by
          it. Purely decorative and hidden from assistive tech. */}
      <img
        src={flagUrl(code)}
        alt=""
        aria-hidden="true"
        className="absolute inset-0 size-full scale-110 object-cover opacity-45 blur-2xl"
        onError={(e) => {
          e.currentTarget.style.display = 'none';
        }}
      />
      <Flag
        code={code}
        hideName
        className={cn(
          'relative aspect-[4/3] w-40 sm:w-52 md:w-64 lg:w-72',
          'rounded-xl ring-2 ring-white/25',
          'shadow-[0_24px_60px_-18px_rgba(0,0,0,.95)]',
        )}
      />
    </div>
  );
}
