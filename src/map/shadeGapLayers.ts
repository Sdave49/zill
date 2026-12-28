import type maplibregl from 'maplibre-gl';
import type { Feature, FeatureCollection, LineString, Point, Polygon } from 'geojson';
import { createProjection } from '../engine/projection';
import type { DestinationCategory } from '../engine/shadeGap/types';
import type { Building, CoolingHub, LngLat } from '../types/geo';
import type { EmptyProps } from './geojson';

export type ShadeGapBuildingCategory = DestinationCategory | 'neutral';

export const SG_SOURCE_IDS = {
  buildings: 'zill-sg-buildings',
  icons: 'zill-sg-icons',
  selected: 'zill-sg-selected',
  stations: 'zill-sg-stations',
  canopyPrimary: 'zill-sg-canopy-primary',
  canopySecondary: 'zill-sg-canopy-secondary',
  canopyLinesPrimary: 'zill-sg-canopy-lines-primary',
  canopyLinesSecondary: 'zill-sg-canopy-lines-secondary',
  canopyPostsPrimary: 'zill-sg-canopy-posts-primary',
  canopyPostsSecondary: 'zill-sg-canopy-posts-secondary',
  witnessBefore: 'zill-sg-witness-before',
  witnessAfter: 'zill-sg-witness-after',
} as const;

export const SG_LAYER_IDS = {
  bldgNeutral: 'zill-sg-bldg-neutral',
  bldgNotCounted: 'zill-sg-bldg-not-counted',
  bldgTooFar: 'zill-sg-bldg-too-far',
  bldgReachable: 'zill-sg-bldg-reachable',
  bldgLost: 'zill-sg-bldg-lost',
  bldgReconnected: 'zill-sg-bldg-reconnected',
  selectedOutline: 'zill-sg-selected-outline',
  icons: 'zill-sg-icons',
  stations: 'zill-sg-stations',
  canopyLinesSecondary: 'zill-sg-canopy-lines-secondary',
  canopyLinesPrimary: 'zill-sg-canopy-lines-primary',
  canopyPostsSecondary: 'zill-sg-canopy-posts-secondary',
  canopyPostsPrimary: 'zill-sg-canopy-posts-primary',
  canopySlabSecondary: 'zill-sg-canopy-slab-secondary',
  canopySlabPrimary: 'zill-sg-canopy-slab-primary',
  witnessBefore: 'zill-sg-witness-before',
  witnessAfterCasing: 'zill-sg-witness-after-casing',
  witnessAfter: 'zill-sg-witness-after',
} as const;

export const SG_CLICKABLE_BUILDING_LAYERS: readonly string[] = [
  SG_LAYER_IDS.bldgReconnected,
  SG_LAYER_IDS.bldgLost,
  SG_LAYER_IDS.bldgReachable,
  SG_LAYER_IDS.bldgTooFar,
  SG_LAYER_IDS.bldgNotCounted,
  SG_LAYER_IDS.bldgNeutral,
];

export const SG_PALETTE = {
  reachable: '#2F7563',
  lostToSun: '#B8664A',
  reconnected: '#E2AE48',
  tooFar: '#D5CDBB',
  notCounted: '#EAE5D9',
  neutral: '#DDD6C7',
  canopySlab: '#FFF3D6',
  canopyLine: '#C99A3E',
  canopyPost: '#9E7B33',
  witnessBefore: '#B8664A',
  witnessAfter: '#2F7563',
  witnessCasing: '#F6F1E6',
  station: '#14302A',
} as const;

const ICON_LOST = 'sg-icon-lost';
const ICON_RECONNECTED = 'sg-icon-reconnected';

const EMPTY_POLY: FeatureCollection<Polygon, EmptyProps> = { type: 'FeatureCollection', features: [] };
const EMPTY_LINE: FeatureCollection<LineString, EmptyProps> = { type: 'FeatureCollection', features: [] };
const EMPTY_POINT: FeatureCollection<Point, EmptyProps> = { type: 'FeatureCollection', features: [] };

export interface SgBuildingProps {
  readonly id: string;
  readonly h: number;
  readonly cat: ShadeGapBuildingCategory;
}

export interface SgIconProps {
  readonly cat: 'lostToSun' | 'reconnected';
}

export interface CanopySegmentInput {
  readonly edgeIndex: number;
  readonly coordinates: readonly [LngLat, LngLat];
  readonly lengthM: number;
  readonly progress: number;
}

function closeRing(ring: readonly LngLat[]): [number, number][] {
  const closed: [number, number][] = ring.map(([lng, lat]) => [lng, lat]);
  const first = closed[0];
  const last = closed[closed.length - 1];
  if (first && last && (first[0] !== last[0] || first[1] !== last[1])) {
    closed.push([first[0], first[1]]);
  }
  return closed;
}

function buildingCentroid(ring: readonly LngLat[]): LngLat {
  let sumLng = 0;
  let sumLat = 0;
  for (let i = 0; i < ring.length; i++) {
    sumLng += ring[i]![0];
    sumLat += ring[i]![1];
  }
  const n = ring.length || 1;
  return [sumLng / n, sumLat / n];
}

export function sgBuildingsFC(
  buildings: readonly Building[],
  categories: Readonly<Record<string, DestinationCategory>> | null,
): FeatureCollection<Polygon, SgBuildingProps> {
  const features: Feature<Polygon, SgBuildingProps>[] = [];
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i]!;
    if (b.ring.length < 3) continue;
    const cat: ShadeGapBuildingCategory = categories ? (categories[b.id] ?? 'neutral') : 'neutral';
    features.push({
      type: 'Feature',
      properties: { id: b.id, h: b.heightM, cat },
      geometry: {
        type: 'Polygon',
        coordinates: [closeRing(b.ring)],
      },
    });
  }
  return { type: 'FeatureCollection', features };
}

export function sgIconsFC(
  buildings: readonly Building[],
  categories: Readonly<Record<string, DestinationCategory>> | null,
): FeatureCollection<Point, SgIconProps> {
  if (!categories) return { type: 'FeatureCollection', features: [] };
  const features: Feature<Point, SgIconProps>[] = [];
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i]!;
    if (b.ring.length < 3) continue;
    const cat = categories[b.id];
    if (cat !== 'lostToSun' && cat !== 'reconnected') continue;
    const [lng, lat] = buildingCentroid(b.ring);
    features.push({
      type: 'Feature',
      properties: { cat },
      geometry: {
        type: 'Point',
        coordinates: [lng, lat],
      },
    });
  }
  return { type: 'FeatureCollection', features };
}

export function sgSelectedBuildingFC(
  buildings: readonly Building[],
  selectedId: string | null,
): FeatureCollection<LineString, EmptyProps> {
  if (!selectedId) return EMPTY_LINE;
  const found = buildings.find((b) => b.id === selectedId);
  if (!found || found.ring.length < 3) return EMPTY_LINE;
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'LineString',
          coordinates: closeRing(found.ring),
        },
      },
    ],
  };
}

export function sgStationsFC(hubs: readonly CoolingHub[]): FeatureCollection<Point, EmptyProps> {
  const features: Feature<Point, EmptyProps>[] = [];
  for (let i = 0; i < hubs.length; i++) {
    const hub = hubs[i]!;
    if (hub.kind !== 'metro-station') continue;
    features.push({
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'Point',
        coordinates: [hub.location[0], hub.location[1]],
      },
    });
  }
  return { type: 'FeatureCollection', features };
}

export function buildCanopyGeoJson(canopies: readonly CanopySegmentInput[]): {
  readonly slabs: FeatureCollection<Polygon, EmptyProps>;
  readonly lines: FeatureCollection<LineString, EmptyProps>;
  readonly posts: FeatureCollection<Polygon, EmptyProps>;
} {
  const slabFeatures: Feature<Polygon, EmptyProps>[] = [];
  const lineFeatures: Feature<LineString, EmptyProps>[] = [];
  const postFeatures: Feature<Polygon, EmptyProps>[] = [];

  for (let i = 0; i < canopies.length; i++) {
    const c = canopies[i]!;
    const p = Math.min(1, Math.max(0.02, c.progress));
    const [a, b] = c.coordinates;
    const proj = createProjection(a);
    const [bx, by] = proj.toLocal(b);
    const len = Math.hypot(bx, by);
    if (len < 0.2) continue;

    const ux = bx / len;
    const uy = by / len;
    const nx = -uy;
    const ny = ux;
    const curLen = len * p;
    const halfWidth = 2.0; // 4 m wide slab per A10

    const p0 = proj.toLngLat([nx * halfWidth, ny * halfWidth]);
    const p1 = proj.toLngLat([-nx * halfWidth, -ny * halfWidth]);
    const p2 = proj.toLngLat([ux * curLen - nx * halfWidth, uy * curLen - ny * halfWidth]);
    const p3 = proj.toLngLat([ux * curLen + nx * halfWidth, uy * curLen + ny * halfWidth]);

    slabFeatures.push({
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'Polygon',
        coordinates: [[
          [p0[0], p0[1]],
          [p1[0], p1[1]],
          [p2[0], p2[1]],
          [p3[0], p3[1]],
          [p0[0], p0[1]],
        ]],
      },
    });

    const endPt = proj.toLngLat([ux * curLen, uy * curLen]);
    lineFeatures.push({
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'LineString',
        coordinates: [
          [a[0], a[1]],
          [endPt[0], endPt[1]],
        ],
      },
    });

    // Three thin 0.3 m posts per 20 m along the canopy centreline.
    const postCount = Math.max(2, Math.round((Math.max(c.lengthM, len) / 20) * 3));
    const postHalf = 0.15;
    for (let k = 0; k < postCount; k++) {
      const frac = postCount === 1 ? 0.5 : k / (postCount - 1);
      const dist = frac * len;
      if (dist > curLen) continue;
      const cx = ux * dist;
      const cy = uy * dist;
      const c0 = proj.toLngLat([cx - ux * postHalf - nx * postHalf, cy - uy * postHalf - ny * postHalf]);
      const c1 = proj.toLngLat([cx + ux * postHalf - nx * postHalf, cy + uy * postHalf - ny * postHalf]);
      const c2 = proj.toLngLat([cx + ux * postHalf + nx * postHalf, cy + uy * postHalf + ny * postHalf]);
      const c3 = proj.toLngLat([cx - ux * postHalf + nx * postHalf, cy - uy * postHalf + ny * postHalf]);
      postFeatures.push({
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'Polygon',
          coordinates: [[
            [c0[0], c0[1]],
            [c1[0], c1[1]],
            [c2[0], c2[1]],
            [c3[0], c3[1]],
            [c0[0], c0[1]],
          ]],
        },
      });
    }
  }

  return {
    slabs: { type: 'FeatureCollection', features: slabFeatures },
    lines: { type: 'FeatureCollection', features: lineFeatures },
    posts: { type: 'FeatureCollection', features: postFeatures },
  };
}

/** Slices a polyline to fraction [0, 1] of its cumulative arc length for animated path drawing. */
export function slicePolyline(
  coords: readonly LngLat[],
  progress: number,
): FeatureCollection<LineString, EmptyProps> {
  if (coords.length < 2 || progress <= 0) return EMPTY_LINE;
  if (progress >= 1) {
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: coords.map(([lng, lat]) => [lng, lat]),
          },
        },
      ],
    };
  }

  const segLengths: number[] = [];
  let total = 0;
  for (let i = 1; i < coords.length; i++) {
    const a = coords[i - 1]!;
    const b = coords[i]!;
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segLengths.push(d);
    total += d;
  }
  if (total <= 0) return EMPTY_LINE;

  const target = total * progress;
  const out: [number, number][] = [[coords[0]![0], coords[0]![1]]];
  let acc = 0;
  for (let i = 0; i < segLengths.length; i++) {
    const segLen = segLengths[i]!;
    const a = coords[i]!;
    const b = coords[i + 1]!;
    if (acc + segLen <= target) {
      out.push([b[0], b[1]]);
      acc += segLen;
    } else {
      const rem = segLen > 0 ? (target - acc) / segLen : 0;
      out.push([a[0] + (b[0] - a[0]) * rem, a[1] + (b[1] - a[1]) * rem]);
      break;
    }
  }
  if (out.length < 2) return EMPTY_LINE;

  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: out },
      },
    ],
  };
}

function registerCanvasIcon(
  map: maplibregl.Map,
  id: string,
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
): void {
  if (map.hasImage(id)) return;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  draw(ctx, size);
  const imgData = ctx.getImageData(0, 0, size, size);
  map.addImage(id, { width: size, height: size, data: imgData.data }, { pixelRatio: 2 });
}

function ensureShadeGapIcons(map: maplibregl.Map): void {
  registerCanvasIcon(map, ICON_LOST, 24, (ctx, s) => {
    const mid = s / 2;
    const r = 7;
    ctx.beginPath();
    ctx.moveTo(mid, mid - r);
    ctx.lineTo(mid + r, mid);
    ctx.lineTo(mid, mid + r);
    ctx.lineTo(mid - r, mid);
    ctx.closePath();
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = '#F6F1E6';
    ctx.stroke();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#8F4428';
    ctx.stroke();
  });

  registerCanvasIcon(map, ICON_RECONNECTED, 24, (ctx, s) => {
    const mid = s / 2;
    ctx.beginPath();
    ctx.arc(mid, mid, 6.2, 0, Math.PI * 2);
    ctx.fillStyle = '#F6F1E6';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(mid, mid, 4.4, 0, Math.PI * 2);
    ctx.fillStyle = '#7A5410';
    ctx.fill();
  });
}

function ensureSource(
  map: maplibregl.Map,
  id: string,
  empty: FeatureCollection<Polygon | LineString | Point, EmptyProps>,
): void {
  if (!map.getSource(id)) {
    map.addSource(id, { type: 'geojson', data: empty });
  }
}

export function addShadeGapLayers(
  map: maplibregl.Map,
  beforeSymbol: string | undefined,
  visible: boolean,
): void {
  ensureShadeGapIcons(map);

  ensureSource(map, SG_SOURCE_IDS.buildings, EMPTY_POLY);
  ensureSource(map, SG_SOURCE_IDS.icons, EMPTY_POINT);
  ensureSource(map, SG_SOURCE_IDS.selected, EMPTY_LINE);
  ensureSource(map, SG_SOURCE_IDS.stations, EMPTY_POINT);
  ensureSource(map, SG_SOURCE_IDS.canopyPrimary, EMPTY_POLY);
  ensureSource(map, SG_SOURCE_IDS.canopySecondary, EMPTY_POLY);
  ensureSource(map, SG_SOURCE_IDS.canopyLinesPrimary, EMPTY_LINE);
  ensureSource(map, SG_SOURCE_IDS.canopyLinesSecondary, EMPTY_LINE);
  ensureSource(map, SG_SOURCE_IDS.canopyPostsPrimary, EMPTY_POLY);
  ensureSource(map, SG_SOURCE_IDS.canopyPostsSecondary, EMPTY_POLY);
  ensureSource(map, SG_SOURCE_IDS.witnessBefore, EMPTY_LINE);
  ensureSource(map, SG_SOURCE_IDS.witnessAfter, EMPTY_LINE);

  const vis = visible ? 'visible' : 'none';

  const buildingLayers: readonly {
    readonly id: string;
    readonly cat: ShadeGapBuildingCategory;
    readonly color: string;
    readonly opacity: number;
  }[] = [
    { id: SG_LAYER_IDS.bldgNeutral, cat: 'neutral', color: SG_PALETTE.neutral, opacity: 0.55 },
    { id: SG_LAYER_IDS.bldgNotCounted, cat: 'notCounted', color: SG_PALETTE.notCounted, opacity: 0.30 },
    { id: SG_LAYER_IDS.bldgTooFar, cat: 'tooFar', color: SG_PALETTE.tooFar, opacity: 0.60 },
    { id: SG_LAYER_IDS.bldgReachable, cat: 'reachable', color: SG_PALETTE.reachable, opacity: 0.88 },
    { id: SG_LAYER_IDS.bldgLost, cat: 'lostToSun', color: SG_PALETTE.lostToSun, opacity: 0.95 },
    { id: SG_LAYER_IDS.bldgReconnected, cat: 'reconnected', color: SG_PALETTE.reconnected, opacity: 1.0 },
  ];

  for (const spec of buildingLayers) {
    if (!map.getLayer(spec.id)) {
      map.addLayer(
        {
          id: spec.id,
          type: 'fill-extrusion',
          source: SG_SOURCE_IDS.buildings,
          filter: ['==', ['get', 'cat'], spec.cat],
          layout: { visibility: vis },
          paint: {
            'fill-extrusion-color': spec.color,
            'fill-extrusion-height': ['get', 'h'],
            'fill-extrusion-base': 0,
            'fill-extrusion-vertical-gradient': true,
            'fill-extrusion-opacity': spec.opacity,
          },
        },
        beforeSymbol,
      );
    }
  }

  if (!map.getLayer(SG_LAYER_IDS.canopyLinesSecondary)) {
    map.addLayer({
      id: SG_LAYER_IDS.canopyLinesSecondary,
      type: 'line',
      source: SG_SOURCE_IDS.canopyLinesSecondary,
      layout: { visibility: vis, 'line-cap': 'butt', 'line-join': 'round' },
      paint: {
        'line-color': SG_PALETTE.canopyLine,
        'line-width': 2,
        'line-opacity': 0.45,
      },
    });
  }

  if (!map.getLayer(SG_LAYER_IDS.canopyLinesPrimary)) {
    map.addLayer({
      id: SG_LAYER_IDS.canopyLinesPrimary,
      type: 'line',
      source: SG_SOURCE_IDS.canopyLinesPrimary,
      layout: { visibility: vis, 'line-cap': 'butt', 'line-join': 'round' },
      paint: {
        'line-color': SG_PALETTE.canopyLine,
        'line-width': 2,
        'line-opacity': 1,
      },
    });
  }

  if (!map.getLayer(SG_LAYER_IDS.canopyPostsSecondary)) {
    map.addLayer({
      id: SG_LAYER_IDS.canopyPostsSecondary,
      type: 'fill-extrusion',
      source: SG_SOURCE_IDS.canopyPostsSecondary,
      layout: { visibility: vis },
      paint: {
        'fill-extrusion-color': SG_PALETTE.canopyPost,
        'fill-extrusion-base': 0,
        'fill-extrusion-height': 4.2,
        'fill-extrusion-opacity': 0.45,
      },
    });
  }

  if (!map.getLayer(SG_LAYER_IDS.canopyPostsPrimary)) {
    map.addLayer({
      id: SG_LAYER_IDS.canopyPostsPrimary,
      type: 'fill-extrusion',
      source: SG_SOURCE_IDS.canopyPostsPrimary,
      layout: { visibility: vis },
      paint: {
        'fill-extrusion-color': SG_PALETTE.canopyPost,
        'fill-extrusion-base': 0,
        'fill-extrusion-height': 4.2,
        'fill-extrusion-opacity': 0.96,
      },
    });
  }

  if (!map.getLayer(SG_LAYER_IDS.canopySlabSecondary)) {
    map.addLayer({
      id: SG_LAYER_IDS.canopySlabSecondary,
      type: 'fill-extrusion',
      source: SG_SOURCE_IDS.canopySecondary,
      layout: { visibility: vis },
      paint: {
        'fill-extrusion-color': SG_PALETTE.canopySlab,
        'fill-extrusion-base': 4.2,
        'fill-extrusion-height': 4.7,
        'fill-extrusion-opacity': 0.45,
      },
    });
  }

  if (!map.getLayer(SG_LAYER_IDS.canopySlabPrimary)) {
    map.addLayer({
      id: SG_LAYER_IDS.canopySlabPrimary,
      type: 'fill-extrusion',
      source: SG_SOURCE_IDS.canopyPrimary,
      layout: { visibility: vis },
      paint: {
        'fill-extrusion-color': SG_PALETTE.canopySlab,
        'fill-extrusion-base': 4.2,
        'fill-extrusion-height': 4.7,
        'fill-extrusion-opacity': 0.96,
      },
    });
  }

  if (!map.getLayer(SG_LAYER_IDS.selectedOutline)) {
    map.addLayer({
      id: SG_LAYER_IDS.selectedOutline,
      type: 'line',
      source: SG_SOURCE_IDS.selected,
      layout: { visibility: vis, 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#14302A',
        'line-width': 2.5,
      },
    });
  }

  if (!map.getLayer(SG_LAYER_IDS.witnessBefore)) {
    map.addLayer({
      id: SG_LAYER_IDS.witnessBefore,
      type: 'line',
      source: SG_SOURCE_IDS.witnessBefore,
      layout: { visibility: vis, 'line-cap': 'butt', 'line-join': 'round' },
      paint: {
        'line-color': SG_PALETTE.witnessBefore,
        'line-width': 4,
        'line-dasharray': [2, 1.5],
      },
    });
  }

  if (!map.getLayer(SG_LAYER_IDS.witnessAfterCasing)) {
    map.addLayer({
      id: SG_LAYER_IDS.witnessAfterCasing,
      type: 'line',
      source: SG_SOURCE_IDS.witnessAfter,
      layout: { visibility: vis, 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': SG_PALETTE.witnessCasing,
        'line-width': 9,
      },
    });
  }

  if (!map.getLayer(SG_LAYER_IDS.witnessAfter)) {
    map.addLayer({
      id: SG_LAYER_IDS.witnessAfter,
      type: 'line',
      source: SG_SOURCE_IDS.witnessAfter,
      layout: { visibility: vis, 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': SG_PALETTE.witnessAfter,
        'line-width': 6,
      },
    });
  }

  if (!map.getLayer(SG_LAYER_IDS.stations)) {
    map.addLayer({
      id: SG_LAYER_IDS.stations,
      type: 'circle',
      source: SG_SOURCE_IDS.stations,
      layout: { visibility: vis },
      paint: {
        'circle-radius': 6,
        'circle-color': SG_PALETTE.station,
        'circle-stroke-width': 2,
        'circle-stroke-color': '#F6F1E6',
      },
    });
  }

  if (!map.getLayer(SG_LAYER_IDS.icons)) {
    map.addLayer({
      id: SG_LAYER_IDS.icons,
      type: 'symbol',
      source: SG_SOURCE_IDS.icons,
      layout: {
        visibility: vis,
        'icon-image': [
          'match',
          ['get', 'cat'],
          'lostToSun',
          ICON_LOST,
          'reconnected',
          ICON_RECONNECTED,
          '',
        ],
        'icon-size': 0.9,
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
    });
  }
}

export function setShadeGapLayersVisible(map: maplibregl.Map, visible: boolean): void {
  const value = visible ? 'visible' : 'none';
  for (const id of Object.values(SG_LAYER_IDS)) {
    if (map.getLayer(id)) {
      map.setLayoutProperty(id, 'visibility', value);
    }
  }
}
