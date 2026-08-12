/**
 * Small UI primitives.
 *
 * Grouped in one module because each is a handful of lines and splitting them
 * into eight files would be ceremony without benefit. Anything that grows past
 * ~60 lines or gains real behaviour graduates to its own file, as Button and
 * Modal already have.
 */

import {
  forwardRef,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type LabelHTMLAttributes,
  type ReactNode,
} from 'react';
import { cn } from '@/lib/cn';

export { Button } from './Button';
export type { ButtonProps } from './Button';

// -----------------------------------------------------------------------------
// Card
// -----------------------------------------------------------------------------

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  strong?: boolean;
  padded?: boolean;
}

export function Card({ strong, padded = true, className, children, ...props }: CardProps) {
  return (
    <div
      className={cn(
        strong ? 'glass-strong' : 'glass',
        'rounded-2xl',
        padded && 'p-5 sm:p-6',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

// -----------------------------------------------------------------------------
// Input
// -----------------------------------------------------------------------------

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  error?: string | null;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, error, ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      aria-invalid={error ? true : undefined}
      className={cn(
        'w-full rounded-xl border bg-abyss-950/55 px-4 text-slate-100',
        // 16px minimum: anything smaller makes iOS Safari zoom on focus.
        'h-12 text-base placeholder:text-slate-500',
        'transition-colors outline-none',
        'focus:border-beacon-400/70 focus:ring-2 focus:ring-beacon-400/25',
        error ? 'border-danger-400/70' : 'border-white/12 hover:border-white/20',
        className,
      )}
      {...props}
    />
  );
});

export function Label({ className, children, ...props }: LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn(
        'mb-1.5 block text-xs font-semibold tracking-wider text-slate-400 uppercase',
        className,
      )}
      {...props}
    >
      {children}
    </label>
  );
}

export function FieldError({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="mt-1.5 text-sm text-danger-400">
      {children}
    </p>
  );
}

// -----------------------------------------------------------------------------
// Badge
// -----------------------------------------------------------------------------

type BadgeTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger';

const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: 'bg-white/8 text-slate-300 border-white/12',
  accent: 'bg-beacon-400/15 text-beacon-300 border-beacon-400/30',
  success: 'bg-success-400/15 text-success-400 border-success-400/30',
  warning: 'bg-signal-400/15 text-signal-300 border-signal-400/30',
  danger: 'bg-danger-400/15 text-danger-400 border-danger-400/30',
};

export function Badge({
  tone = 'neutral',
  className,
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1',
        'text-[11px] font-semibold tracking-wide uppercase',
        BADGE_TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

// -----------------------------------------------------------------------------
// Feedback states
// -----------------------------------------------------------------------------

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      role="status"
      aria-label="Loading"
      className={cn(
        'inline-block size-5 animate-spin rounded-full',
        'border-2 border-beacon-400/30 border-t-beacon-400',
        className,
      )}
    />
  );
}

export function LoadingState({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-14 text-slate-400">
      <Spinner className="size-7" />
      <p className="text-sm">{label}</p>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      {icon ? <div className="mb-1 text-3xl opacity-60">{icon}</div> : null}
      <h3 className="text-base font-semibold text-slate-200">{title}</h3>
      {description ? <p className="max-w-sm text-sm text-slate-400">{description}</p> : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton rounded-lg', className)} aria-hidden="true" />;
}

// -----------------------------------------------------------------------------
// Layout
// -----------------------------------------------------------------------------

export function SectionTitle({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h2 className="text-xs font-bold tracking-[0.14em] text-slate-400 uppercase">{children}</h2>
      {hint ? <span className="text-xs text-slate-500">{hint}</span> : null}
    </div>
  );
}

export function Divider({ className }: { className?: string }) {
  return <div className={cn('h-px bg-white/8', className)} />;
}
