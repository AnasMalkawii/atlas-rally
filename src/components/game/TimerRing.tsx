import { cn } from '@/lib/cn';

export interface TimerRingProps {
  seconds: number | null;
  /** 0..1 elapsed. Drives the ring sweep. */
  progress: number | null;
  size?: number;
  label?: string;
  className?: string;
}

/**
 * Circular countdown.
 *
 * Colour is the signal here: cyan while there is time, amber under ten
 * seconds, red under five, with a heartbeat pulse in the last five. That gives
 * a player who is concentrating on the map a read on their remaining time from
 * peripheral vision alone, without having to look at a number.
 */
export function TimerRing({ seconds, progress, size = 76, label, className }: TimerRingProps) {
  const stroke = Math.max(4, size * 0.075);
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const elapsed = progress ?? 0;

  const urgent = seconds !== null && seconds <= 5;
  const warning = seconds !== null && seconds <= 10 && !urgent;

  const color = urgent ? '#fb7185' : warning ? '#fbbf24' : '#38bdf8';

  return (
    <div
      className={cn('relative grid shrink-0 place-items-center', className)}
      style={{ width: size, height: size }}
      // A live region so a screen reader announces the countdown without the
      // player having to hunt for it - but politely, not on every tick.
      role="timer"
      aria-live="off"
      aria-label={label ? `${label}: ${seconds ?? 0} seconds remaining` : `${seconds ?? 0} seconds remaining`}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(148,197,255,.13)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * elapsed}
          style={{
            transition: 'stroke-dashoffset 90ms linear, stroke 400ms ease',
            filter: `drop-shadow(0 0 7px ${color}90)`,
          }}
        />
      </svg>

      <div className="absolute grid place-items-center">
        <span
          className={cn(
            'numeric font-display font-extrabold tabular-nums',
            urgent && 'animate-[tick_1s_ease-in-out_infinite]',
          )}
          style={{ fontSize: size * 0.33, color }}
        >
          {seconds ?? '-'}
        </span>
      </div>
    </div>
  );
}
