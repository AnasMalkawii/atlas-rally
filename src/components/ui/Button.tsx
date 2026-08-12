import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { playSound, type SoundName } from '@/lib/sound';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
type Size = 'sm' | 'md' | 'lg' | 'xl';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  fullWidth?: boolean;
  leftIcon?: ReactNode;
  /**
   * Which sound this button makes. Defaults to the generic UI click.
   * Pass `null` for buttons whose own handler plays something better - the
   * Lock button, for instance, plays its own two-note confirmation.
   */
  sound?: SoundName | null;
}

const VARIANTS: Record<Variant, string> = {
  // The lifted inset highlight is what makes the primary button read as a
  // physical key rather than a coloured rectangle.
  primary:
    'bg-gradient-to-b from-beacon-400 to-beacon-600 text-abyss-950 font-bold ' +
    'shadow-[0_1px_0_0_rgba(255,255,255,.45)_inset,0_10px_26px_-10px_rgba(56,189,248,.75)] ' +
    'hover:from-beacon-300 hover:to-beacon-500 active:translate-y-px',
  secondary:
    'bg-white/6 text-slate-100 border border-white/12 backdrop-blur-sm ' +
    'hover:bg-white/12 hover:border-white/20 active:translate-y-px',
  ghost: 'text-slate-300 hover:text-white hover:bg-white/8',
  danger:
    'bg-gradient-to-b from-danger-400 to-danger-500 text-white font-bold ' +
    'shadow-[0_1px_0_0_rgba(255,255,255,.35)_inset,0_10px_26px_-10px_rgba(244,63,94,.7)] ' +
    'hover:brightness-110 active:translate-y-px',
  success:
    'bg-gradient-to-b from-success-400 to-success-500 text-abyss-950 font-bold ' +
    'shadow-[0_1px_0_0_rgba(255,255,255,.45)_inset,0_10px_26px_-10px_rgba(34,197,94,.7)] ' +
    'hover:brightness-110 active:translate-y-px',
};

const SIZES: Record<Size, string> = {
  sm: 'h-9 px-3.5 text-sm rounded-lg gap-1.5',
  md: 'h-11 px-5 text-[15px] rounded-xl gap-2',
  // Tall enough to be a comfortable thumb target on a phone.
  lg: 'h-13 px-7 text-base rounded-xl gap-2.5',
  xl: 'h-16 px-9 text-lg rounded-2xl gap-3',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    fullWidth = false,
    leftIcon,
    sound = 'click',
    className,
    children,
    disabled,
    onClick,
    ...props
  },
  ref,
) {
  return (
    <button
      ref={ref}
      onClick={(event) => {
        // Sound first, so the feedback is immediate even if the handler awaits
        // a network round trip.
        if (sound) playSound(sound);
        onClick?.(event);
      }}
      // aria-busy rather than swapping the label: screen readers announce the
      // state change without the accessible name flickering.
      aria-busy={loading || undefined}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center font-semibold',
        'transition-all duration-150 select-none whitespace-nowrap',
        'disabled:opacity-45 disabled:pointer-events-none',
        VARIANTS[variant],
        SIZES[size],
        fullWidth && 'w-full',
        className,
      )}
      {...props}
    >
      {loading ? (
        <span
          className="size-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent"
          aria-hidden="true"
        />
      ) : (
        leftIcon
      )}
      {children}
    </button>
  );
});
