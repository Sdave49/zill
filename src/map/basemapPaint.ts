import type maplibregl from 'maplibre-gl';
import type { MapTheme, RenderLook } from './theme';

export const WATER_RIM_LAYER_ID = 'zill-water-rim';

export const ENGLISH_LABEL_EXPRESSION: maplibregl.ExpressionSpecification = [
  'coalesce',
  ['get', 'name_en'],
  ['get', 'name:latin'],
  '',
];

export interface BasemapLayerPlan {
  readonly backgroundIds: readonly string[];
  readonly waterFillIds: readonly string[];
  readonly waterwayLineIds: readonly string[];
  readonly parkFillIds: readonly string[];
  readonly roadMajorIds: readonly string[];
  readonly roadMinorIds: readonly string[];
  readonly roadPathIds: readonly string[];
  readonly roadMajorLabelIds: readonly string[];
  readonly keptLabelIds: readonly string[];
  readonly hiddenIds: readonly string[];
}

function exprUsesNameProperty(value: unknown): boolean {
  if (typeof value === 'string') {
    return /\{name([:_][^}]*)?\}/.test(value);
  }
  if (!Array.isArray(value)) return false;
  if (
    (value[0] === 'get' || value[0] === 'has') &&
    typeof value[1] === 'string' &&
    (value[1] === 'name' || value[1].startsWith('name:') || value[1].startsWith('name_'))
  ) {
    return true;
  }
  return value.some(exprUsesNameProperty);
}

function filterStringContains(filter: unknown, needles: readonly string[]): boolean {
  if (filter === undefined || filter === null) return false;
  const serialized = JSON.stringify(filter);
  for (let i = 0; i < needles.length; i++) {
    if (serialized.includes(`"${needles[i]!}"`)) return true;
  }
  return false;
}

/**
 * Classifies basemap layers from OpenFreeMap Positron by `source-layer`, `type`, and `filter`.
 * Confirmed Positron layer IDs share identical filters for `*_casing`, `*_inner`, and `*_subtle`
 * transportation lines, so those variants are distinguished explicitly via their suffix.
 */
export function classifyBasemapLayers(map: maplibregl.Map): BasemapLayerPlan {
  const layers = map.getStyle().layers ?? [];
  const backgroundIds: string[] = [];
  const waterFillIds: string[] = [];
  const waterwayLineIds: string[] = [];
  const parkFillIds: string[] = [];
  const roadMajorIds: string[] = [];
  const roadMinorIds: string[] = [];
  const roadPathIds: string[] = [];
  const roadMajorLabelIds: string[] = [];
  const keptLabelIds: string[] = [];
  const hiddenIds: string[] = [];

  for (const layer of layers) {
    if (layer.id.startsWith('zill-')) continue;
    const sourceLayer = 'source-layer' in layer ? layer['source-layer'] : undefined;
    const filter = 'filter' in layer ? layer.filter : undefined;

    if (layer.type === 'background') {
      backgroundIds.push(layer.id);
      continue;
    }

    if (sourceLayer === 'building' || sourceLayer === 'landuse' || sourceLayer === 'poi' ||
        sourceLayer === 'housenumber' || sourceLayer === 'boundary' ||
        sourceLayer === 'aeroway' || sourceLayer === 'aerodrome_label') {
      hiddenIds.push(layer.id);
      continue;
    }

    if (sourceLayer === 'water' && layer.type === 'fill') {
      waterFillIds.push(layer.id);
      continue;
    }

    if (sourceLayer === 'waterway' && layer.type === 'line') {
      waterwayLineIds.push(layer.id);
      continue;
    }

    if (sourceLayer === 'park' && layer.type === 'fill') {
      parkFillIds.push(layer.id);
      continue;
    }

    if (sourceLayer === 'landcover' && layer.type === 'fill') {
      if (filterStringContains(filter, ['wood', 'grass'])) {
        parkFillIds.push(layer.id);
      } else {
        hiddenIds.push(layer.id);
      }
      continue;
    }

    if (sourceLayer === 'transportation') {
      if (layer.type !== 'line') {
        hiddenIds.push(layer.id);
        continue;
      }
      // Confirmed Positron casing / rail / transit / tunnel / subtle duplicate lines.
      const isCasing = layer.id.includes('casing');
      const isSubtle = layer.id.includes('subtle');
      const isRailOrTransit = filterStringContains(filter, ['rail', 'transit']);
      const isPier = filterStringContains(filter, ['pier']);
      const isTunnel = filterStringContains(filter, ['tunnel']);
      if (isCasing || isSubtle || isRailOrTransit || isPier || isTunnel) {
        hiddenIds.push(layer.id);
      } else if (filterStringContains(filter, ['path'])) {
        roadPathIds.push(layer.id);
      } else if (filterStringContains(filter, ['minor', 'service', 'track'])) {
        roadMinorIds.push(layer.id);
      } else if (filterStringContains(filter, ['primary', 'secondary', 'tertiary', 'trunk', 'motorway'])) {
        roadMajorIds.push(layer.id);
      } else {
        hiddenIds.push(layer.id);
      }
      continue;
    }

    if (sourceLayer === 'transportation_name') {
      if (
        layer.type === 'symbol' &&
        filterStringContains(filter, ['primary', 'secondary', 'tertiary', 'trunk']) &&
        !filterStringContains(filter, ['minor', 'service', 'track', 'path', 'ref_length', 'network'])
      ) {
        roadMajorLabelIds.push(layer.id);
      } else {
        hiddenIds.push(layer.id);
      }
      continue;
    }

    if (layer.type === 'symbol' && (sourceLayer === 'water_name' || sourceLayer === 'place' || sourceLayer === 'waterway')) {
      keptLabelIds.push(layer.id);
      continue;
    }
  }

  return {
    backgroundIds,
    waterFillIds,
    waterwayLineIds,
    parkFillIds,
    roadMajorIds,
    roadMinorIds,
    roadPathIds,
    roadMajorLabelIds,
    keptLabelIds,
    hiddenIds,
  };
}

function setVisibility(map: maplibregl.Map, ids: readonly string[], visible: boolean): void {
  const value = visible ? 'visible' : 'none';
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i]!;
    if (map.getLayer(id)) {
      map.setLayoutProperty(id, 'visibility', value);
    }
  }
}

function setPaintSafe(map: maplibregl.Map, layerId: string, prop: string, value: unknown): void {
  if (!map.getLayer(layerId)) return;
  try {
    map.setPaintProperty(layerId, prop, value);
  } catch {
    // Fallback minimal styles may lack specific paint properties.
  }
}

/**
 * Applies static visibility, line width, zoom range and English label overrides per spec A6.
 */
export function applyBasemapStructure(
  map: maplibregl.Map,
  plan: BasemapLayerPlan,
  showOpaqueFills: boolean,
): void {
  setVisibility(map, plan.hiddenIds, false);
  setVisibility(map, plan.backgroundIds, showOpaqueFills);
  setVisibility(map, plan.waterFillIds, showOpaqueFills);
  setVisibility(map, plan.parkFillIds, showOpaqueFills);

  for (const id of plan.waterwayLineIds) {
    setPaintSafe(map, id, 'line-width', 1);
  }
  for (const id of plan.parkFillIds) {
    setPaintSafe(map, id, 'fill-opacity', 0.75);
  }
  for (const id of plan.roadMajorIds) {
    setPaintSafe(map, id, 'line-width', 1.5);
    setPaintSafe(map, id, 'line-opacity', 1);
  }
  for (const id of plan.roadMinorIds) {
    setPaintSafe(map, id, 'line-width', 0.75);
    setPaintSafe(map, id, 'line-opacity', 1);
  }
  for (const id of plan.roadPathIds) {
    setPaintSafe(map, id, 'line-width', 0.5);
    setPaintSafe(map, id, 'line-opacity', 0.6);
  }

  const styleLayers = map.getStyle().layers ?? [];
  for (const id of plan.roadMajorLabelIds) {
    if (!map.getLayer(id)) continue;
    map.setLayerZoomRange(id, 15.5, 24);
    const raw = styleLayers.find((l) => l.id === id);
    if (raw && raw.type === 'symbol' && exprUsesNameProperty(raw.layout?.['text-field'])) {
      map.setLayoutProperty(id, 'text-field', ENGLISH_LABEL_EXPRESSION);
    }
    setPaintSafe(map, id, 'text-halo-width', 1);
  }

  for (const id of plan.keptLabelIds) {
    const raw = styleLayers.find((l) => l.id === id);
    if (raw && raw.type === 'symbol' && exprUsesNameProperty(raw.layout?.['text-field'])) {
      map.setLayoutProperty(id, 'text-field', ENGLISH_LABEL_EXPRESSION);
    }
    setPaintSafe(map, id, 'text-halo-width', 1);
  }
}

/**
 * Toggles opaque basemap background / water / park fills so Satellite imagery remains visible
 * without opaque fills covering or tinting it, and restores them when switching back to Map.
 */
export function setBasemapOpaqueFillsVisible(
  map: maplibregl.Map,
  plan: BasemapLayerPlan,
  visible: boolean,
): void {
  setVisibility(map, plan.backgroundIds, visible);
  setVisibility(map, plan.waterFillIds, visible);
  setVisibility(map, plan.parkFillIds, visible);
  if (map.getLayer(WATER_RIM_LAYER_ID)) {
    map.setLayoutProperty(WATER_RIM_LAYER_ID, 'visibility', visible ? 'visible' : 'none');
  }
}

/**
 * Adds a delicate inner shoreline rim line above the basemap water fill so Marina canals
 * and Burj Khalifa Lake read like architectural glass water.
 */
export function ensureWaterRimLayer(
  map: maplibregl.Map,
  plan: BasemapLayerPlan,
  visible: boolean,
): void {
  if (map.getLayer(WATER_RIM_LAYER_ID)) return;
  const firstWaterId = plan.waterFillIds[0];
  if (!firstWaterId) return;
  const raw = (map.getStyle().layers ?? []).find((l) => l.id === firstWaterId);
  if (!raw || raw.type !== 'fill' || !('source' in raw) || typeof raw.source !== 'string') return;
  const sourceLayer = 'source-layer' in raw ? raw['source-layer'] : undefined;
  if (typeof sourceLayer !== 'string') return;

  const layers = map.getStyle().layers ?? [];
  const waterIdx = layers.findIndex((l) => l.id === firstWaterId);
  const beforeId = waterIdx >= 0 && waterIdx + 1 < layers.length ? layers[waterIdx + 1]!.id : undefined;

  map.addLayer(
    {
      id: WATER_RIM_LAYER_ID,
      type: 'line',
      source: raw.source,
      'source-layer': sourceLayer,
      filter: 'filter' in raw && raw.filter ? (raw.filter as maplibregl.FilterSpecification) : undefined,
      layout: {
        visibility: visible ? 'visible' : 'none',
        'line-join': 'round',
      },
      paint: {
        'line-color': '#7EC4BA',
        'line-width': 1.4,
        'line-opacity': 0.55,
      },
    },
    beforeId,
  );
}

/**
 * Updates basemap colours from the computed MapTheme and RenderLook. Safe to call once per frame.
 */
export function applyBasemapTheme(
  map: maplibregl.Map,
  plan: BasemapLayerPlan,
  theme: MapTheme,
  look?: RenderLook,
): void {
  const waterColor = look ? look.waterDeep : theme.water;
  const rimColor = look ? look.waterRim : theme.water;
  for (const id of plan.backgroundIds) {
    setPaintSafe(map, id, 'background-color', theme.ground);
  }
  for (const id of plan.waterFillIds) {
    setPaintSafe(map, id, 'fill-color', waterColor);
    setPaintSafe(map, id, 'fill-opacity', 1);
  }
  if (map.getLayer(WATER_RIM_LAYER_ID)) {
    setPaintSafe(map, WATER_RIM_LAYER_ID, 'line-color', rimColor);
  }
  for (const id of plan.waterwayLineIds) {
    setPaintSafe(map, id, 'line-color', waterColor);
  }
  for (const id of plan.parkFillIds) {
    setPaintSafe(map, id, 'fill-color', theme.park);
    setPaintSafe(map, id, 'fill-opacity', 0.75);
  }
  for (const id of plan.roadMajorIds) {
    setPaintSafe(map, id, 'line-color', theme.road);
  }
  for (const id of plan.roadMinorIds) {
    setPaintSafe(map, id, 'line-color', theme.road);
  }
  for (const id of plan.roadPathIds) {
    setPaintSafe(map, id, 'line-color', theme.road);
  }
  for (const id of plan.roadMajorLabelIds) {
    setPaintSafe(map, id, 'text-color', theme.labelColor);
    setPaintSafe(map, id, 'text-halo-color', theme.labelHalo);
  }
  for (const id of plan.keptLabelIds) {
    setPaintSafe(map, id, 'text-color', theme.labelColor);
    setPaintSafe(map, id, 'text-halo-color', theme.labelHalo);
  }
}
