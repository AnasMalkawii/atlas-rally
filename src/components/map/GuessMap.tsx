import { useCallback, useEffect, useRef } from 'react';
import maplibregl, { type Map as MapLibreMap, type Marker } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

import { buildGuessMapStyle } from '@/lib/mapStyle';
import { MAP_DEFAULTS } from '@/config/game';
import { normalizeLng } from '@/utils/geo';
import { cn } from '@/lib/cn';

export interface GuessMapProps {
  /** The player's current pin, or null if they have not placed one. */
  value: { lat: number; lng: number } | null;
  onChange: (point: { lat: number; lng: number }) => void;
  /** Locked pins cannot be moved. */
  disabled?: boolean;
  className?: string;
  /** Team colour, so a player's own pin matches their team on the results map. */
  accentColor?: string;
}

/**
 * The world map players click to guess.
 *
 * Touch support is a first-class requirement, not an afterthought:
 *  - `click` fires for taps on all modern mobile browsers, so a single handler
 *    covers mouse and touch placement
 *  - the marker is draggable, which works with touch out of the box
 *  - `cooperativeGestures` is off so one-finger panning works; the map is the
 *    whole screen on mobile, so there is no page behind it to scroll
 *  - the pin is a DOM element, so it is large enough to grab with a thumb
 */
export function GuessMap({ value, onChange, disabled, className, accentColor }: GuessMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  // Handlers live in refs so the map is created exactly once. Re-creating a
  // WebGL map on every prop change would drop tiles and reset the viewport
  // mid-round.
  const onChangeRef = useRef(onChange);
  const disabledRef = useRef(disabled);

  onChangeRef.current = onChange;
  disabledRef.current = disabled;

  const buildMarkerElement = useCallback((color: string) => {
    const el = document.createElement('div');
    el.className = 'atlas-pin';
    el.setAttribute('aria-hidden', 'true');
    el.style.cssText = [
      'width:30px',
      'height:30px',
      'cursor:grab',
      'display:grid',
      'place-items:center',
      'transform:translateY(-6px)',
    ].join(';');
    el.innerHTML = `
      <span style="
        position:absolute;width:30px;height:30px;border-radius:9999px;
        background:${color};opacity:.28;animation:pulse-ring 2s cubic-bezier(.4,0,.6,1) infinite;">
      </span>
      <span style="
        position:relative;width:15px;height:15px;border-radius:9999px;
        background:${color};border:2.5px solid #04070f;
        box-shadow:0 3px 10px rgba(0,0,0,.65);">
      </span>`;
    return el;
  }, []);

  // --- Create the map once --------------------------------------------------
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildGuessMapStyle(),
      center: MAP_DEFAULTS.center,
      zoom: MAP_DEFAULTS.zoom,
      minZoom: MAP_DEFAULTS.minZoom,
      maxZoom: MAP_DEFAULTS.maxZoom,
      attributionControl: { compact: true },
      // The globe should not be tilted or spun - it makes judging distance
      // harder without adding anything to the game.
      pitchWithRotate: false,
      dragRotate: false,
      touchZoomRotate: true,
      // Repeating the world horizontally means a player near the date line is
      // not forced to pan the long way around.
      renderWorldCopies: true,
    });

    map.touchZoomRotate.disableRotation();
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');

    map.on('click', (event) => {
      if (disabledRef.current) return;
      onChangeRef.current({
        lat: event.lngLat.lat,
        lng: normalizeLng(event.lngLat.lng),
      });
    });

    map.on('error', (event) => {
      // Tile 404s at the edges of coverage are routine; only surface real
      // failures, and never let one kill the round.
      const message = (event as unknown as { error?: { message?: string } }).error?.message;
      if (message && !message.includes('404')) {
        console.warn('[Atlas Rally: map]', message);
      }
    });

    mapRef.current = map;

    return () => {
      markerRef.current?.remove();
      markerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // --- Keep the marker in sync with the value ------------------------------
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const color = accentColor ?? '#38bdf8';

    if (!value) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }

    if (!markerRef.current) {
      const marker = new maplibregl.Marker({
        element: buildMarkerElement(color),
        draggable: !disabled,
      })
        .setLngLat([value.lng, value.lat])
        .addTo(map);

      marker.on('dragend', () => {
        const { lat, lng } = marker.getLngLat();
        onChangeRef.current({ lat, lng: normalizeLng(lng) });
      });

      markerRef.current = marker;
      return;
    }

    markerRef.current.setLngLat([value.lng, value.lat]);
    markerRef.current.setDraggable(!disabled);
  }, [value, disabled, accentColor, buildMarkerElement]);

  // --- Resize with the container -------------------------------------------
  // The map lives in a flex layout that changes when the timer bar or results
  // panel appears; without this it renders into a stale canvas size.
  useEffect(() => {
    const map = mapRef.current;
    const container = containerRef.current;
    if (!map || !container) return;

    const observer = new ResizeObserver(() => map.resize());
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={containerRef}
      className={cn('h-full w-full', disabled && 'cursor-not-allowed', className)}
      // The map is a custom control surface; give assistive tech something
      // meaningful, and let keyboard users reach MapLibre's own key handling
      // (arrows pan, +/- zoom).
      role="application"
      aria-label={
        disabled
          ? 'World map. Your guess is locked.'
          : 'World map. Click or tap to place your guess, then drag the pin to adjust.'
      }
      tabIndex={0}
    />
  );
}
