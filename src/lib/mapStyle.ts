/**
 * Map style for the guessing map.
 *
 * Built by hand rather than by loading one of OpenFreeMap's ready-made styles,
 * for one decisive reason: **the map must not contain a single place label.**
 * A stock style renders "Jordan" across the country the player is trying to
 * find, which would turn Stage 1 into a reading exercise. Stripping symbol
 * layers out of a downloaded style would work, but it makes the game's core
 * fairness depend on the internals of a third-party file that can change
 * without warning. Owning the style makes "no labels" structural.
 *
 * Everything here is free and keyless:
 *   tiles - OpenFreeMap (https://openfreemap.org), self-hosted planet tiles
 *   data  - OpenStreetMap contributors, via the OpenMapTiles schema
 *
 * Note the absence of tile.openstreetmap.org: that is a donated community
 * service whose usage policy forbids exactly this kind of traffic.
 */

import type { StyleSpecification } from 'maplibre-gl';

const TILE_SOURCE_URL = import.meta.env.VITE_MAP_TILES_URL ?? 'https://tiles.openfreemap.org/planet';

const ATTRIBUTION =
  '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> | ' +
  '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';

/** Palette. Land must read as clearly *not* water at a glance, at world zoom. */
const COLORS = {
  water: '#050a18',
  land: '#16274a',
  landIce: '#1d3157',
  wood: '#152945',
  park: '#152b41',
  boundaryCountry: 'rgba(150, 200, 255, 0.42)',
  boundaryRegion: 'rgba(150, 200, 255, 0.14)',
  road: 'rgba(160, 200, 255, 0.16)',
  roadMajor: 'rgba(170, 210, 255, 0.26)',
  building: 'rgba(150, 190, 255, 0.09)',
};

/**
 * The guessing map style: land, water, borders, roads. No text, anywhere.
 */
export function buildGuessMapStyle(): StyleSpecification {
  return {
    version: 8,
    // A blank glyph endpoint is not needed because no layer renders text, but
    // MapLibre warns without one if any style has symbol layers. There are
    // none here, deliberately.
    sources: {
      ofm: {
        type: 'vector',
        url: TILE_SOURCE_URL,
        attribution: ATTRIBUTION,
      },
    },
    layers: [
      {
        id: 'background',
        type: 'background',
        paint: { 'background-color': COLORS.land },
      },

      // --- Water ------------------------------------------------------------
      // Drawn over the land background, so oceans, seas and large lakes cut
      // the continents out of a solid field.
      {
        id: 'water',
        type: 'fill',
        source: 'ofm',
        'source-layer': 'water',
        filter: ['!=', ['get', 'brunnel'], 'tunnel'],
        paint: { 'fill-color': COLORS.water },
      },

      // --- Natural cover ----------------------------------------------------
      {
        id: 'landcover-ice',
        type: 'fill',
        source: 'ofm',
        'source-layer': 'landcover',
        filter: ['==', ['get', 'class'], 'ice'],
        paint: { 'fill-color': COLORS.landIce, 'fill-opacity': 0.7 },
      },
      {
        id: 'landcover-wood',
        type: 'fill',
        source: 'ofm',
        'source-layer': 'landcover',
        filter: ['==', ['get', 'class'], 'wood'],
        minzoom: 4,
        paint: { 'fill-color': COLORS.wood, 'fill-opacity': 0.55 },
      },
      {
        id: 'park',
        type: 'fill',
        source: 'ofm',
        'source-layer': 'park',
        minzoom: 8,
        paint: { 'fill-color': COLORS.park, 'fill-opacity': 0.45 },
      },

      // --- Roads ------------------------------------------------------------
      // Only from zoom 6, and only the big ones until closer in. At world zoom
      // a road network is visual noise; when a player zooms into a city to
      // place a precise Stage 2 pin, it becomes the main reference.
      {
        id: 'road-major',
        type: 'line',
        source: 'ofm',
        'source-layer': 'transportation',
        minzoom: 6,
        filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk']]],
        paint: {
          'line-color': COLORS.roadMajor,
          'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.5, 12, 2, 16, 5],
        },
      },
      {
        id: 'road-minor',
        type: 'line',
        source: 'ofm',
        'source-layer': 'transportation',
        minzoom: 10,
        filter: [
          'in',
          ['get', 'class'],
          ['literal', ['primary', 'secondary', 'tertiary', 'minor', 'service']],
        ],
        paint: {
          'line-color': COLORS.road,
          'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.4, 16, 3],
        },
      },
      {
        id: 'building',
        type: 'fill',
        source: 'ofm',
        'source-layer': 'building',
        minzoom: 14,
        paint: { 'fill-color': COLORS.building },
      },

      // --- Boundaries -------------------------------------------------------
      // Drawn last so borders sit on top of everything. Maritime boundaries
      // are excluded: they clutter the oceans and help nobody.
      {
        id: 'boundary-region',
        type: 'line',
        source: 'ofm',
        'source-layer': 'boundary',
        minzoom: 4,
        filter: [
          'all',
          ['>=', ['get', 'admin_level'], 3],
          ['<=', ['get', 'admin_level'], 4],
          ['!=', ['get', 'maritime'], 1],
        ],
        paint: {
          'line-color': COLORS.boundaryRegion,
          'line-width': ['interpolate', ['linear'], ['zoom'], 4, 0.4, 10, 1],
          'line-dasharray': [2, 2],
        },
      },
      {
        id: 'boundary-country',
        type: 'line',
        source: 'ofm',
        'source-layer': 'boundary',
        filter: ['all', ['<=', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
        paint: {
          'line-color': COLORS.boundaryCountry,
          'line-width': ['interpolate', ['linear'], ['zoom'], 0, 0.5, 4, 0.9, 10, 1.8],
        },
      },
    ],
  };
}

/**
 * Fallback used when the tile server cannot be reached.
 *
 * A land-less blue rectangle would make the game unplayable, so this is not a
 * "graceful degradation" so much as an honest failure surface: the map renders
 * empty and the UI tells the player the tile server is unreachable. It exists
 * so MapLibre still initialises and the round can be sat out rather than
 * crashing the whole client.
 */
export function buildFallbackStyle(): StyleSpecification {
  return {
    version: 8,
    sources: {},
    layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#0b1226' } }],
  };
}
