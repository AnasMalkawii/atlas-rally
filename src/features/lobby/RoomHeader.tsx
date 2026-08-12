import { useState } from 'react';
import { Badge, Button } from '@/components/ui';
import { SoundToggle } from '@/components/ui/SoundToggle';
import { Wordmark } from '@/components/game/Wordmark';
import { useGameStore } from '@/store/gameStore';
import { cn } from '@/lib/cn';

/**
 * Room identity bar: the code, a way to share it, and connection health.
 *
 * The code is the single most important thing on this screen - it is what the
 * host reads out loud - so it gets display type, wide letter-spacing, and a
 * one-tap copy that falls back to a share sheet on mobile.
 */
export function RoomHeader() {
  const room = useGameStore((s) => s.room);
  const connection = useGameStore((s) => s.connection);
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);

  if (!room) return null;

  const joinUrl = `${window.location.origin}/?code=${room.code}`;

  async function copy(text: string, kind: 'code' | 'link') {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      window.setTimeout(() => setCopied(null), 1800);
    } catch {
      // Clipboard is blocked outside a secure context or without permission.
      // The code is on screen in large type, so this is a graceful nothing.
    }
  }

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Atlas Rally',
          text: `Join my game - room code ${room!.code}`,
          url: joinUrl,
        });
        return;
      } catch {
        // User dismissed the share sheet.
        return;
      }
    }
    void copy(joinUrl, 'link');
  }

  return (
    <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <Wordmark compact />

      <div className="flex items-center gap-2">
        <ConnectionPill status={connection} />

        <button
          onClick={() => copy(room.code, 'code')}
          className={cn(
            'group flex items-center gap-3 rounded-xl border border-white/12 bg-white/5 px-4 py-2',
            'transition-colors hover:border-beacon-400/40 hover:bg-white/10',
          )}
          aria-label={`Room code ${room.code.split('').join(' ')}. Activate to copy.`}
        >
          <span className="text-left">
            <span className="block text-[10px] tracking-wider text-slate-500 uppercase">
              Room code
            </span>
            <span className="room-code font-display text-xl text-beacon-300">{room.code}</span>
          </span>
          <span className="text-xs text-slate-500 group-hover:text-beacon-300">
            {copied === 'code' ? '✓' : '⧉'}
          </span>
        </button>

        <Button variant="secondary" size="sm" onClick={share}>
          {copied === 'link' ? 'Link copied' : 'Share'}
        </Button>

        <SoundToggle />
      </div>
    </header>
  );
}

function ConnectionPill({ status }: { status: string }) {
  if (status === 'connected') {
    return (
      <Badge tone="success">
        <span className="size-1.5 rounded-full bg-current" />
        Live
      </Badge>
    );
  }
  if (status === 'reconnecting' || status === 'connecting') {
    return (
      <Badge tone="warning">
        <span className="size-1.5 animate-pulse rounded-full bg-current" />
        Reconnecting
      </Badge>
    );
  }
  return (
    <Badge tone="danger">
      <span className="size-1.5 rounded-full bg-current" />
      Offline
    </Badge>
  );
}
