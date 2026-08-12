import { useEffect, useRef } from 'react';
import maplibregl, { type Map as MapLibreMap, type LngLatBoundsLike } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

import { buildGuessMapStyle } from '@/lib/mapStyle';
import { shortestPathLine, type LatLng } from '@/utils/geo';

export interface ResultMarker {
  id: string;
  lat: number;
  lng: number;
  label: string;
  color: string;
  distanceKm: number | null;
}

export interface ResultsMapProps {
  answer: LatLng;
  answerLabel: string;
  guesses: ResultMarker[];
  className?: string;
}

/**
 * The reveal. Shows where the answer actually was, every team's pin, and a
 * line from each pin to the truth.
 *
 * The lines are the point of this screen - "how wrong was I, and in which
 * direction" is the moment the game is actually fun. They are drawn as GeoJSON
 * rather than DOM so they follow the map through pan and zoom, and are
 * longitude-unwrapped so a guess in Japan against an answer in California
 * draws the short way across the Pacific rather than backwards around the
 * entire world.
 */
export function ResultsMap({ answer, answerLabel, guesses, className }: ResultsMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildGuessMapStyle(),
      center: [answer.lng, answer.lat],
      zoom: 1.4,
      minZoom: 0.4,
      maxZoom: 16,
      attributionControl: { compact: true },
      dragRotate: false,
      pitchWithRotate: false,
      renderWorldCopies: true,
      interactive: true,
    });

    map.touchZoomRotate.disableRotation();
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
    mapRef.current = map;

    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
    // Intentionally empty: the map instance is created once and updated below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const draw = () => {
      // --- Lines --------------------------------------------------------------
      const features = guesses.map((guess) => {
        const [from, to] = shortestPathLine({ lat: guess.lat, lng: guess.lng }, answer);
        return {
          type: 'Feature' as const,
          properties: { color: guess.color },
          geometry: { type: 'LineString' as const, coordinates: [from, to] },
        };
      });

      const data = { type: 'FeatureCollection' as const, features };
      const existing = map.getSource('guess-lines') as maplibregl.GeoJSONSource | undefined;

      if (existing) {
        existing.setData(data);
      } else {
        map.addSource('guess-lines', { type: 'geojson', data });
        map.addLayer({
          id: 'guess-lines',
          type: 'line',
          source: 'guess-lines',
          layout: { 'line-cap': 'round' },
          paint: {
            'line-color': ['get', 'color'],
            'line-width': 2,
            'line-opacity': 0.75,
            'line-dasharray': [2, 1.5],
          },
        });
      }

      // --- Markers ------------------------------------------------------------
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];

      const answerEl = document.createElement('div');
      answerEl.style.cssText = 'display:grid;place-items:center;width:38px;height:38px';
      answerEl.innerHTML = `
        <span style="position:absolute;width:38px;height:38px;border-radius:9999px;
          background:#4ade80;opacity:.25;animation:pulse-ring 2s cubic-bezier(.4,0,.6,1) infinite"></span>
        <span style="position:relative;display:grid;place-items:center;width:22px;height:22px;
          border-radius:9999px;background:#4ade80;border:3px solid #04070f;
          box-shadow:0 4px 14px rgba(0,0,0,.7);font-size:11px">📍</span>`;

      markersRef.current.push(
        new maplibregl.Marker({ element: answerEl })
          .setLngLat([answer.lng, answer.lat])
          .setPopup(
            new maplibregl.Popup({ offset: 22, closeButton: false }).setHTML(
              `<div style="font-weight:700;color:#04070f">${escapeHtml(answerLabel)}</div>`,
            ),
          )
          .addTo(map),
      );

      for (const guess of guesses) {
        const el = document.createElement('div');
        el.style.cssText = 'display:grid;place-items:center;width:22px;height:22px';
        el.innerHTML = `
          <span style="width:13px;height:13px;border-radius:9999px;background:${guess.color};
            border:2.5px solid #04070f;box-shadow:0 3px 9px rgba(0,0,0,.6)"></span>`;

        markersRef.current.push(
          new maplibregl.Marker({ element: el })
            .setLngLat([guess.lng, guess.lat])
            .setPopup(
              new maplibregl.Popup({ offset: 14, closeButton: false }).setHTML(
                `<div style="color:#04070f"><b>${escapeHtml(guess.label)}</b></div>`,
              ),
            )
            .addTo(map),
        );
      }

      // --- Frame everything ---------------------------------------------------
      const bounds = new maplibregl.LngLatBounds([answer.lng, answer.lat], [answer.lng, answer.lat]);
      for (const guess of guesses) {
        const [, to] = shortestPathLine(answer, { lat: guess.lat, lng: guess.lng });
        bounds.extend(to as [number, number]);
      }

      if (guesses.length > 0) {
        map.fitBounds(bounds as LngLatBoundsLike, {
          padding: { top: 70, bottom: 70, left: 50, right: 50 },
          maxZoom: 7,
          duration: 900,
        });
      } else {
        map.flyTo({ center: [answer.lng, answer.lat], zoom: 4, duration: 900 });
      }
    };

    if (map.isStyleLoaded()) draw();
    else map.once('load', draw);
  }, [answer, answerLabel, guesses]);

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
      className={className ?? 'h-full w-full'}
      role="img"
      aria-label={`Results map. The answer was ${answerLabel}, with ${guesses.length} team guesses shown.`}
    />
  );
}

/** Popups take raw HTML, and team names are player-supplied text. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
