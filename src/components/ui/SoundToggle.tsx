import { useSound } from '@/hooks/useSound';
import { cn } from '@/lib/cn';

/**
 * Mute button.
 *
 * Deliberately always reachable from the room header rather than buried in a
 * settings modal: the moment someone wants sound off is the moment it is
 * already annoying them, and making them hunt for it is the wrong answer.
 */
export function SoundToggle({ className }: { className?: string }) {
  const { enabled, toggle } = useSound();

  return (
    <button
      type="button"
      onClick={toggle}
      // The label states the action, the pressed state exposes the value, so a
      // screen reader announces both "mute" and whether sound is currently on.
      aria-label={enabled ? 'Mute sound effects' : 'Unmute sound effects'}
      aria-pressed={enabled}
      title={enabled ? 'Sound on' : 'Sound off'}
      className={cn(
        'grid size-9 shrink-0 place-items-center rounded-xl border transition-colors',
        enabled
          ? 'border-white/12 bg-white/6 text-slate-200 hover:bg-white/12'
          : 'border-white/8 bg-transparent text-slate-500 hover:text-slate-300',
        className,
      )}
    >
      {enabled ? <SpeakerOnIcon /> : <SpeakerOffIcon />}
    </button>
  );
}

function SpeakerOnIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M11 5 6 9H3v6h3l5 4z" strokeLinejoin="round" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" strokeLinecap="round" />
      <path d="M18.5 5.5a9 9 0 0 1 0 13" strokeLinecap="round" opacity=".55" />
    </svg>
  );
}

function SpeakerOffIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M11 5 6 9H3v6h3l5 4z" strokeLinejoin="round" />
      <path d="m16 9 5 6M21 9l-5 6" strokeLinecap="round" />
    </svg>
  );
}
