import type maplibregl from 'maplibre-gl';
import type { FeatureCollection, LineString, Point, Polygon } from 'geojson';
import { SATELLITE_TILE_URL, type BasemapMode } from './style';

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
  gap: 'zill-gap',
  shortest: 'zill-shortest',
  coolCasing: 'zill-cool-casing',
  cool: 'zill-cool',
  acStripe: 'zill-ac-stripe',
  hubs: 'zill-hubs',
} as const;

const EMPTY_POLY: FeatureCollection<Polygon> = { type: 'FeatureCollection', features: [] };
const EMPTY_LINE: FeatureCollection<LineString> = { type: 'FeatureCollection', features: [] };
const EMPTY_POINT: FeatureCollection<Point> = { type: 'FeatureCollection', features: [] };

const ENGLISH_LABEL_EXPRESSION: maplibregl.ExpressionSpecification = [
  'coalesce',
  ['get', 'name_en'],
  ['get', 'name:latin'],
  '',
];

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

function useEnglishBasemapLabels(map: maplibregl.Map): void {
  const layers = map.getStyle().layers ?? [];
  for (const layer of layers) {
    if (layer.type !== 'symbol' || layer.id.startsWith('zill-')) continue;
    const textField = layer.layout?.['text-field'];
    if (exprUsesNameProperty(textField)) {
      map.setLayoutProperty(layer.id, 'text-field', ENGLISH_LABEL_EXPRESSION);
    }
  }
}

function findFirstSymbolLayerId(map: maplibregl.Map): string | undefined {
  const layers = map.getStyle().layers ?? [];
  for (const layer of layers) {
    if (layer.type === 'symbol') return layer.id;
  }
  return undefined;
}

function hideBasemapBuildings(map: maplibregl.Map): void {
  const layers = map.getStyle().layers ?? [];
  for (const layer of layers) {
    if ('source-layer' in layer && layer['source-layer'] === 'building') {
      map.setLayoutProperty(layer.id, 'visibility', 'none');
    }
  }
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
}

/**
 * Adds Zill sources and layers in strict bottom-to-top order, placing satellite imagery,
 * shadows and 3D building extrusions below the first basemap symbol layer so street names
 * stay legible.
 */
export function addZillLayers(map: maplibregl.Map, options: AddZillLayersOptions = {}): void {
  const basemap: BasemapMode = options.basemap ?? 'map';
  const allowSatellite = options.allowSatellite ?? true;

  hideBasemapBuildings(map);
  useEnglishBasemapLabels(map);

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
            visibility: basemap === 'satellite' ? 'visible' : 'none',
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
          'fill-color': '#16243A',
          'fill-opacity': basemap === 'satellite' && allowSatellite ? 0.34 : 0.22,
        },
      },
      beforeSymbol,
    );
  }

  if (!map.getLayer(LAYER_IDS.buildings)) {
    map.addLayer(
      {
        id: LAYER_IDS.buildings,
        type: 'fill-extrusion',
        source: SOURCE_IDS.buildings,
        paint: {
          'fill-extrusion-color': [
            'interpolate',
            ['linear'],
            ['get', 'h'],
            0,
            '#E8E1D5',
            35,
            '#D8D4CA',
            120,
            '#C5CED8',
            280,
            '#9FB8CF',
            500,
            '#8BAAC7',
          ],
          'fill-extrusion-height': ['get', 'h'],
          'fill-extrusion-base': 0,
          'fill-extrusion-vertical-gradient': true,
          'fill-extrusion-opacity': 0.9,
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
      layout: {
        'line-cap': 'butt',
        'line-join': 'round',
      },
      paint: {
        'line-color': '#555F6E',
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
      layout: {
        'line-cap': 'butt',
        'line-join': 'round',
      },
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
      layout: {
        'line-cap': 'round',
        'line-join': 'round',
      },
      paint: {
        'line-color': '#FFFDF9',
        'line-width': 9,
      },
    });
  }

  if (!map.getLayer(LAYER_IDS.cool)) {
    map.addLayer({
      id: LAYER_IDS.cool,
      type: 'line',
      source: SOURCE_IDS.cool,
      layout: {
        'line-cap': 'round',
        'line-join': 'round',
      },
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
      layout: {
        'line-cap': 'round',
        'line-join': 'round',
      },
      paint: {
        'line-color': '#FFFDF9',
        'line-width': 2,
      },
    });
  }

  if (!map.getLayer(LAYER_IDS.hubs)) {
    map.addLayer({
      id: LAYER_IDS.hubs,
      type: 'circle',
      source: SOURCE_IDS.hubs,
      paint: {
        'circle-radius': 7,
        'circle-color': ['match', ['get', 'access'], 'riders', '#1C2430', '#0284C7'],
        'circle-stroke-width': 2,
        'circle-stroke-color': '#FFFDF9',
      },
    });
  }
}

export function setBasemapVisibility(map: maplibregl.Map, basemap: BasemapMode): void {
  const showSat = basemap === 'satellite';
  if (map.getLayer(LAYER_IDS.satellite)) {
    map.setLayoutProperty(LAYER_IDS.satellite, 'visibility', showSat ? 'visible' : 'none');
  }
  if (map.getLayer(LAYER_IDS.shadows)) {
    map.setPaintProperty(LAYER_IDS.shadows, 'fill-opacity', showSat ? 0.34 : 0.22);
  }
}
