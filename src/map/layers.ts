import type maplibregl from 'maplibre-gl';
import type { FeatureCollection, LineString, Point, Polygon } from 'geojson';

export const SOURCE_IDS = {
  shadows: 'zill-shadows',
  buildings: 'zill-buildings',
  gap: 'zill-gap',
  shortest: 'zill-shortest',
  cool: 'zill-cool',
  hubs: 'zill-hubs',
} as const;

export const LAYER_IDS = {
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

/**
 * Adds Zill sources and layers in strict bottom-to-top order, placing shadows and
 * 3D building extrusions below the first basemap symbol layer so street names stay legible.
 */
export function addZillLayers(map: maplibregl.Map): void {
  hideBasemapBuildings(map);

  ensureSource(map, SOURCE_IDS.shadows, EMPTY_POLY);
  ensureSource(map, SOURCE_IDS.buildings, EMPTY_POLY);
  ensureSource(map, SOURCE_IDS.gap, EMPTY_LINE);
  ensureSource(map, SOURCE_IDS.shortest, EMPTY_LINE);
  ensureSource(map, SOURCE_IDS.cool, EMPTY_LINE);
  ensureSource(map, SOURCE_IDS.hubs, EMPTY_POINT);

  const beforeSymbol = findFirstSymbolLayerId(map);

  if (!map.getLayer(LAYER_IDS.shadows)) {
    map.addLayer(
      {
        id: LAYER_IDS.shadows,
        type: 'fill',
        source: SOURCE_IDS.shadows,
        paint: {
          'fill-color': '#16243A',
          'fill-opacity': 0.22,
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
            '#E6E0D4',
            40,
            '#D8D5CE',
            150,
            '#C5D0DA',
            400,
            '#B4C6D6',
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
