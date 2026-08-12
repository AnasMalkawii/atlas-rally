import { cn } from '@/lib/cn';

/**
 * The Atlas Rally wordmark.
 *
 * The mark is a meridian ring with a dropped pin - cartography plus the moment
 * of committing to a guess, which is the whole game in one glyph.
 */
export function Wordmark({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <svg
        viewBox="0 0 64 64"
        className={compact ? 'size-7' : 'size-9'}
        aria-hidden="true"
        fill="none"
      >
        <defs>
          <linearGradient id="atlas-mark" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#7dd3fc" />
            <stop offset="1" stopColor="#a78bfa" />
          </linearGradient>
        </defs>
        <circle cx="32" cy="32" r="19" stroke="url(#atlas-mark)" strokeWidth="3.2" />
        <ellipse cx="32" cy="32" rx="8" ry="19" stroke="url(#atlas-mark)" strokeWidth="2.4" opacity=".75" />
        <path
          d="M13 32h38M16.5 22.5h31M16.5 41.5h31"
          stroke="url(#atlas-mark)"
          strokeWidth="2.4"
          opacity=".75"
          strokeLinecap="round"
        />
        <circle cx="42" cy="21" r="5" fill="#fbbf24" stroke="#04070f" strokeWidth="2.4" />
      </svg>

      <span
        className={cn(
          'font-display leading-none font-extrabold tracking-tight',
          compact ? 'text-lg' : 'text-2xl',
        )}
      >
        <span className="text-white">ATLAS</span>{' '}
        <span className="bg-gradient-to-r from-beacon-300 to-violet-400 bg-clip-text text-transparent">
          RALLY
        </span>
      </span>
    </div>
  );
}
