import type maplibregl from 'maplibre-gl';
import type { FeatureCollection, LineString, Point, Polygon } from 'geojson';
import {
  applyBasemapStructure,
  classifyBasemapLayers,
  setBasemapOpaqueFillsVisible,
  type BasemapLayerPlan,
} from './basemapPaint';
import { addShadeGapLayers, setShadeGapLayersVisible } from './shadeGapLayers';
import { SATELLITE_TILE_URL, type BasemapMode } from './style';

export type MapTabMode = 'shadegap' | 'route';

export const SOURCE_IDS = {
  satellite: 'zill-satellite',
  shadows: 'zill-shadows',
  buildings: 'zill-buildings',
  gap: 'zill-gap',
  shortest: 'zill-shortest',
  cool: 'zill-cool',
  hubs: 'zill-hubs',
} as const;

export const LAYER_IDS = {
  satellite: 'zill-satellite',
  shadows: 'zill-shadows',
  buildings: 'zill-buildings',
  buildingsTall: 'zill-buildings-tall',
  gap: 'zill-gap',
  shortest: 'zill-shortest',
  coolCasing: 'zill-cool-casing',
  cool: 'zill-cool',
  acStripe: 'zill-ac-stripe',
  hubs: 'zill-hubs',
} as const;

const ROUTE_ONLY_LAYER_IDS: readonly string[] = [
  LAYER_IDS.buildings,
  LAYER_IDS.buildingsTall,
  LAYER_IDS.gap,
  LAYER_IDS.shortest,
  LAYER_IDS.coolCasing,
  LAYER_IDS.cool,
  LAYER_IDS.acStripe,
  LAYER_IDS.hubs,
];

const EMPTY_POLY: FeatureCollection<Polygon> = { type: 'FeatureCollection', features: [] };
const EMPTY_LINE: FeatureCollection<LineString> = { type: 'FeatureCollection', features: [] };
const EMPTY_POINT: FeatureCollection<Point> = { type: 'FeatureCollection', features: [] };

const ROUTE_TOWER_COLORS: maplibregl.ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['get', 'h'],
  0,
  '#E6DAC3',
  20,
  '#DFD0B6',
  60,
  '#D6CDBB',
  140,
  '#C3CBC4',
  250,
  '#A9BEC0',
  450,
  '#CFC6AC',
];

function findFirstSymbolLayerId(map: maplibregl.Map): string | undefined {
  const layers = map.getStyle().layers ?? [];
  for (const layer of layers) {
    if (layer.type === 'symbol') return layer.id;
  }
  return undefined;
}

function ensureSource(
  map: maplibregl.Map,
  id: string,
  emptyData: FeatureCollection<Polygon | LineString | Point>,
): void {
  if (!map.getSource(id)) {
    map.addSource(id, { type: 'geojson', data: emptyData });
  }
}

export interface AddZillLayersOptions {
  readonly basemap?: BasemapMode;
  readonly allowSatellite?: boolean;
  readonly activeTab?: MapTabMode;
}

/**
 * Classifies basemap layers per spec A6, applies visibility/English overrides,
 * and adds both Route and Shade Gap layer stacks with strict bottom-to-top order.
 */
export function addZillLayers(
  map: maplibregl.Map,
  options: AddZillLayersOptions = {},
): BasemapLayerPlan {
  const basemap: BasemapMode = options.basemap ?? 'map';
  const allowSatellite = options.allowSatellite ?? true;
  const activeTab: MapTabMode = options.activeTab ?? 'route';
  const showSat = basemap === 'satellite' && allowSatellite;

  const plan = classifyBasemapLayers(map);
  applyBasemapStructure(map, plan, !showSat);

  ensureSource(map, SOURCE_IDS.shadows, EMPTY_POLY);
  ensureSource(map, SOURCE_IDS.buildings, EMPTY_POLY);
  ensureSource(map, SOURCE_IDS.gap, EMPTY_LINE);
  ensureSource(map, SOURCE_IDS.shortest, EMPTY_LINE);
  ensureSource(map, SOURCE_IDS.cool, EMPTY_LINE);
  ensureSource(map, SOURCE_IDS.hubs, EMPTY_POINT);

  const beforeSymbol = findFirstSymbolLayerId(map);

  if (allowSatellite) {
    if (!map.getSource(SOURCE_IDS.satellite)) {
      map.addSource(SOURCE_IDS.satellite, {
        type: 'raster',
        tiles: [SATELLITE_TILE_URL],
        tileSize: 256,
        maxzoom: 19,
      });
    }

    if (!map.getLayer(LAYER_IDS.satellite)) {
      map.addLayer(
        {
          id: LAYER_IDS.satellite,
          type: 'raster',
          source: SOURCE_IDS.satellite,
          layout: {
            visibility: showSat ? 'visible' : 'none',
          },
          paint: {
            'raster-opacity': 0.96,
            'raster-fade-duration': 200,
          },
        },
        beforeSymbol,
      );
    }
  }

  if (!map.getLayer(LAYER_IDS.shadows)) {
    map.addLayer(
      {
        id: LAYER_IDS.shadows,
        type: 'fill',
        source: SOURCE_IDS.shadows,
        paint: {
          'fill-color': '#2B3A45',
          'fill-opacity': showSat ? 0.34 : 0.20,
        },
      },
      beforeSymbol,
    );
  }

  const routeVis = activeTab === 'route' ? 'visible' : 'none';

  // Spec A8: buildings under 150 m opaque, 150 m+ in a second layer at opacity 0.84.
  if (!map.getLayer(LAYER_IDS.buildings)) {
    map.addLayer(
      {
        id: LAYER_IDS.buildings,
        type: 'fill-extrusion',
        source: SOURCE_IDS.buildings,
        filter: ['<', ['get', 'h'], 150],
        layout: { visibility: routeVis },
        paint: {
          'fill-extrusion-color': ROUTE_TOWER_COLORS,
          'fill-extrusion-height': ['get', 'h'],
          'fill-extrusion-base': 0,
          'fill-extrusion-vertical-gradient': true,
          'fill-extrusion-opacity': 1,
        },
      },
      beforeSymbol,
    );
  }

  if (!map.getLayer(LAYER_IDS.buildingsTall)) {
    map.addLayer(
      {
        id: LAYER_IDS.buildingsTall,
        type: 'fill-extrusion',
        source: SOURCE_IDS.buildings,
        filter: ['>=', ['get', 'h'], 150],
        layout: { visibility: routeVis },
        paint: {
          'fill-extrusion-color': ROUTE_TOWER_COLORS,
          'fill-extrusion-height': ['get', 'h'],
          'fill-extrusion-base': 0,
          'fill-extrusion-vertical-gradient': true,
          'fill-extrusion-opacity': 0.84,
        },
      },
      beforeSymbol,
    );
  }

  if (!map.getLayer(LAYER_IDS.gap)) {
    map.addLayer({
      id: LAYER_IDS.gap,
      type: 'line',
      source: SOURCE_IDS.gap,
      layout: { visibility: routeVis, 'line-cap': 'butt', 'line-join': 'round' },
      paint: {
        'line-color': '#52635C',
        'line-width': 2,
        'line-dasharray': [2, 2],
      },
    });
  }

  if (!map.getLayer(LAYER_IDS.shortest)) {
    map.addLayer({
      id: LAYER_IDS.shortest,
      type: 'line',
      source: SOURCE_IDS.shortest,
      layout: { visibility: routeVis, 'line-cap': 'butt', 'line-join': 'round' },
      paint: {
        'line-color': '#D9532F',
        'line-width': 4,
        'line-dasharray': [2, 1.5],
      },
    });
  }

  if (!map.getLayer(LAYER_IDS.coolCasing)) {
    map.addLayer({
      id: LAYER_IDS.coolCasing,
      type: 'line',
      source: SOURCE_IDS.cool,
      layout: { visibility: routeVis, 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#F6F1E6',
        'line-width': 9,
      },
    });
  }

  if (!map.getLayer(LAYER_IDS.cool)) {
    map.addLayer({
      id: LAYER_IDS.cool,
      type: 'line',
      source: SOURCE_IDS.cool,
      layout: { visibility: routeVis, 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': [
          'match',
          ['get', 'kind'],
          'sun',
          '#E8A33D',
          'shade',
          '#0D9488',
          'ac',
          '#0284C7',
          '#0D9488',
        ],
        'line-width': 6,
      },
    });
  }

  if (!map.getLayer(LAYER_IDS.acStripe)) {
    map.addLayer({
      id: LAYER_IDS.acStripe,
      type: 'line',
      source: SOURCE_IDS.cool,
      filter: ['==', ['get', 'kind'], 'ac'],
      layout: { visibility: routeVis, 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#F6F1E6',
        'line-width': 2,
      },
    });
  }

  if (!map.getLayer(LAYER_IDS.hubs)) {
    map.addLayer({
      id: LAYER_IDS.hubs,
      type: 'circle',
      source: SOURCE_IDS.hubs,
      layout: { visibility: routeVis },
      paint: {
        'circle-radius': 7,
        'circle-color': ['match', ['get', 'access'], 'riders', '#14302A', '#0284C7'],
        'circle-stroke-width': 2,
        'circle-stroke-color': '#F6F1E6',
      },
    });
  }

  addShadeGapLayers(map, beforeSymbol, activeTab === 'shadegap');

  return plan;
}

export function setActiveTabLayers(map: maplibregl.Map, activeTab: MapTabMode): void {
  const routeVal = activeTab === 'route' ? 'visible' : 'none';
  for (const id of ROUTE_ONLY_LAYER_IDS) {
    if (map.getLayer(id)) {
      map.setLayoutProperty(id, 'visibility', routeVal);
    }
  }
  setShadeGapLayersVisible(map, activeTab === 'shadegap');
}

export function setBasemapVisibility(
  map: maplibregl.Map,
  plan: BasemapLayerPlan,
  basemap: BasemapMode,
): void {
  const showSat = basemap === 'satellite';
  setBasemapOpaqueFillsVisible(map, plan, !showSat);
  if (map.getLayer(LAYER_IDS.satellite)) {
    map.setLayoutProperty(LAYER_IDS.satellite, 'visibility', showSat ? 'visible' : 'none');
  }
  if (map.getLayer(LAYER_IDS.shadows)) {
    map.setPaintProperty(LAYER_IDS.shadows, 'fill-opacity', showSat ? 0.34 : 0.20);
  }
}
