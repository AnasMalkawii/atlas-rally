import { useEffect, useRef, useState } from 'react';
import { Viewer, type ViewerOptions } from 'mapillary-js';
import 'mapillary-js/dist/mapillary.css';

import { Button } from '@/components/ui';
import { cn } from '@/lib/cn';
import { MAPILLARY_TOKEN, isMapillaryConfigured } from '@/lib/mapillary';

export interface StreetViewerProps {
  imageId: string;
  /** Called when the imagery cannot be shown, so the round can be re-rolled. */
  onUnavailable: () => void;
  className?: string;
}

/**
 * MapillaryJS panorama viewer.
 *
 * Free, open, and crucially not Google Street View. Mapillary's imagery is
 * crowd-sourced, which means coverage is patchy - so every failure path here
 * leads somewhere useful rather than to a broken round:
 *
 *   - a missing token          -> clear configuration message
 *   - an image that won't load -> onUnavailable(), and the server picks a new
 *                                 location and restarts the clock
 *   - a WebGL failure          -> same, rather than a blank screen
 *
 * The viewer's own navigation is left enabled so players can walk along a
 * sequence, look around and zoom, which is the whole point of the stage.
 */
export function StreetViewer({ imageId, onUnavailable, className }: StreetViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<Viewer | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const onUnavailableRef = useRef(onUnavailable);
  onUnavailableRef.current = onUnavailable;

  useEffect(() => {
    if (!containerRef.current || !isMapillaryConfigured) return;

    setStatus('loading');
    let disposed = false;

    // Coverage gaps sometimes hang rather than error. Treat "still nothing
    // after 12 seconds" as a failure so a player is never left staring at a
    // spinner while their exploration timer drains.
    const timeout = window.setTimeout(() => {
      if (!disposed && viewerRef.current) {
        setStatus((current) => {
          if (current === 'loading') {
            onUnavailableRef.current();
            return 'failed';
          }
          return current;
        });
      }
    }, 12_000);

    let viewer: Viewer | null = null;

    try {
      const options: ViewerOptions = {
        accessToken: MAPILLARY_TOKEN,
        container: containerRef.current,
        imageId,
        component: {
          // Cover shows a "click to load" placard; we want it immersive at once.
          cover: false,

          // The spatial component draws a 3D mini-map of nearby imagery, which
          // would show the player exactly where they are - the one thing this
          // stage must never reveal.
          spatial: false,

          // Navigation: arrows to walk the sequence, drag/scroll to look and
          // zoom, arrow keys for keyboard players.
          direction: true,
          sequence: true,
          pointer: true,
          keyboard: true,
          bearing: true,

          // Mapillary's licence requires attribution to stay visible.
          attribution: true,
        },
        trackResize: true,
      };

      viewer = new Viewer(options);
      viewerRef.current = viewer;

      viewer.on('image', () => {
        if (!disposed) setStatus('ready');
      });

      viewer.on('load', () => {
        if (!disposed) setStatus('ready');
      });
    } catch (error) {
      console.warn('[Atlas Rally: mapillary]', error);
      if (!disposed) {
        setStatus('failed');
        onUnavailableRef.current();
      }
    }

    return () => {
      disposed = true;
      window.clearTimeout(timeout);
      try {
        viewer?.remove();
      } catch {
        /* already torn down */
      }
      viewerRef.current = null;
    };
  }, [imageId]);

  if (!isMapillaryConfigured) {
    return (
      <div className={cn('grid h-full place-items-center bg-abyss-850 px-6', className)}>
        <div className="max-w-sm text-center">
          <div className="mb-3 text-4xl">🔑</div>
          <h2 className="mb-2 text-lg font-bold text-white">Street imagery not configured</h2>
          <p className="text-sm text-slate-400">
            Stage 2 needs a free Mapillary client token in{' '}
            <code className="text-beacon-300">VITE_MAPILLARY_TOKEN</code>. See the README for the
            two-minute setup.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={cn('relative h-full w-full bg-abyss-950', className)}>
      <div
        ref={containerRef}
        className="h-full w-full"
        role="application"
        aria-label="Street level imagery. Drag to look around, scroll to zoom, click arrows to move."
      />

      {status === 'loading' ? (
        <div className="absolute inset-0 grid place-items-center bg-abyss-950/85 backdrop-blur-sm">
          <div className="text-center">
            <div className="mx-auto mb-4 size-9 animate-spin rounded-full border-2 border-beacon-400/30 border-t-beacon-400" />
            <p className="text-sm text-slate-400">Dropping you somewhere on Earth</p>
          </div>
        </div>
      ) : null}

      {status === 'failed' ? (
        <div className="absolute inset-0 grid place-items-center bg-abyss-950/92 px-6">
          <div className="max-w-sm text-center">
            <div className="mb-3 text-4xl">🌫️</div>
            <h2 className="mb-2 text-lg font-bold text-white">This spot has no imagery</h2>
            <p className="mb-4 text-sm text-slate-400">
              Finding you somewhere else. If nothing appears, you can still guess when the map
              comes up.
            </p>
            <Button variant="secondary" size="sm" onClick={() => onUnavailableRef.current()}>
              Try another location
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
