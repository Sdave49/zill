import type maplibregl from 'maplibre-gl';
import type { FeatureCollection, LineString, Point, Polygon } from 'geojson';
import {
  applyBasemapStructure,
  classifyBasemapLayers,
  ensureWaterRimLayer,
  setBasemapOpaqueFillsVisible,
  type BasemapLayerPlan,
} from './basemapPaint';
import { ensureFacadeTextures, FACADE_TEXTURE_IDS } from './facadeTextures';
import { addShadeGapLayers, SG_LAYER_IDS, SG_PALETTE, setShadeGapLayersVisible } from './shadeGapLayers';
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
  buildingsAo: 'zill-buildings-ao',
  buildingsLow: 'zill-buildings-low',
  buildingsMid: 'zill-buildings-mid',
  buildingsTall: 'zill-buildings-tall',
  buildingsRoofLow: 'zill-buildings-roof-low',
  buildingsRoofMid: 'zill-buildings-roof-mid',
  buildingsRoofTall: 'zill-buildings-roof-tall',
  gap: 'zill-gap',
  shortest: 'zill-shortest',
  coolCasing: 'zill-cool-casing',
  cool: 'zill-cool',
  acStripe: 'zill-ac-stripe',
  hubs: 'zill-hubs',
} as const;

const ROUTE_ONLY_LAYER_IDS: readonly string[] = [
  LAYER_IDS.buildingsAo,
  LAYER_IDS.buildingsLow,
  LAYER_IDS.buildingsMid,
  LAYER_IDS.buildingsTall,
  LAYER_IDS.buildingsRoofLow,
  LAYER_IDS.buildingsRoofMid,
  LAYER_IDS.buildingsRoofTall,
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
 * Classifies basemap layers per spec A6, registers procedural architectural facade textures,
 * adds shoreline water rim, contact AO collars, and Route/Shade Gap layer stacks.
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
  ensureWaterRimLayer(map, plan, !showSat);
  ensureFacadeTextures(map);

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
            'raster-fade-duration': 220,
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
          'fill-color': '#1E2E3C',
          'fill-opacity': showSat ? 0.38 : 0.34,
        },
      },
      beforeSymbol,
    );
  }

  const routeVis = activeTab === 'route' ? 'visible' : 'none';

  // Soft blurred contact ambient-occlusion collar beneath Route towers.
  if (!map.getLayer(LAYER_IDS.buildingsAo)) {
    map.addLayer(
      {
        id: LAYER_IDS.buildingsAo,
        type: 'line',
        source: SOURCE_IDS.buildings,
        layout: {
          visibility: routeVis,
          'line-join': 'round',
        },
        paint: {
          'line-color': '#1A2B36',
          'line-width': 9,
          'line-blur': 5,
          'line-opacity': showSat ? 0.05 : 0.14,
        },
      },
      beforeSymbol,
    );
  }

  // Three textured architectural tower tiers (limestone podium/mid-rise + curtain-wall high-rise).
  if (!map.getLayer(LAYER_IDS.buildingsLow)) {
    map.addLayer(
      {
        id: LAYER_IDS.buildingsLow,
        type: 'fill-extrusion',
        source: SOURCE_IDS.buildings,
        filter: ['<', ['get', 'h'], 60],
        layout: { visibility: routeVis },
        paint: {
          'fill-extrusion-pattern': FACADE_TEXTURE_IDS.routeLow,
          'fill-extrusion-height': ['get', 'h'],
          'fill-extrusion-base': 0,
          'fill-extrusion-vertical-gradient': true,
          'fill-extrusion-opacity': 1,
        },
      },
      beforeSymbol,
    );
  }

  if (!map.getLayer(LAYER_IDS.buildingsMid)) {
    map.addLayer(
      {
        id: LAYER_IDS.buildingsMid,
        type: 'fill-extrusion',
        source: SOURCE_IDS.buildings,
        filter: ['all', ['>=', ['get', 'h'], 60], ['<', ['get', 'h'], 150]],
        layout: { visibility: routeVis },
        paint: {
          'fill-extrusion-pattern': FACADE_TEXTURE_IDS.routeMid,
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
          'fill-extrusion-pattern': FACADE_TEXTURE_IDS.routeHigh,
          'fill-extrusion-height': ['get', 'h'],
          'fill-extrusion-base': 0,
          'fill-extrusion-vertical-gradient': true,
          'fill-extrusion-opacity': 0.88,
        },
      },
      beforeSymbol,
    );
  }

  // Thin solid architectural parapet/roof caps eliminate repeating window-grid artifacts on large roofs.
  const routeRoofs: readonly {
    readonly id: string;
    readonly filter: maplibregl.FilterSpecification;
    readonly color: string;
    readonly opacity: number;
  }[] = [
    { id: LAYER_IDS.buildingsRoofLow, filter: ['<', ['get', 'h'], 60], color: '#E3D5BD', opacity: 1 },
    {
      id: LAYER_IDS.buildingsRoofMid,
      filter: ['all', ['>=', ['get', 'h'], 60], ['<', ['get', 'h'], 150]],
      color: '#D2CAB9',
      opacity: 1,
    },
    { id: LAYER_IDS.buildingsRoofTall, filter: ['>=', ['get', 'h'], 150], color: '#B3C6C8', opacity: 0.88 },
  ];
  for (const roof of routeRoofs) {
    if (!map.getLayer(roof.id)) {
      map.addLayer(
        {
          id: roof.id,
          type: 'fill-extrusion',
          source: SOURCE_IDS.buildings,
          filter: roof.filter,
          layout: { visibility: routeVis },
          paint: {
            'fill-extrusion-color': roof.color,
            'fill-extrusion-base': ['get', 'h'],
            'fill-extrusion-height': ['+', ['get', 'h'], 0.35],
            'fill-extrusion-vertical-gradient': true,
            'fill-extrusion-opacity': roof.opacity,
          },
        },
        beforeSymbol,
      );
    }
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

  addShadeGapLayers(map, beforeSymbol, activeTab === 'shadegap', showSat);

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
  const aoOpacity = showSat ? 0.05 : 0.14;
  if (map.getLayer(LAYER_IDS.buildingsAo)) {
    map.setPaintProperty(LAYER_IDS.buildingsAo, 'line-opacity', aoOpacity);
  }
  if (map.getLayer(SG_LAYER_IDS.bldgAo)) {
    map.setPaintProperty(SG_LAYER_IDS.bldgAo, 'line-opacity', aoOpacity);
  }
  if (map.getLayer(SG_LAYER_IDS.blocked)) {
    map.setPaintProperty(SG_LAYER_IDS.blocked, 'line-color', showSat ? SG_PALETTE.blockedSat : SG_PALETTE.blocked);
    map.setPaintProperty(SG_LAYER_IDS.blocked, 'line-width', showSat ? 4 : 4.5);
    map.setPaintProperty(SG_LAYER_IDS.blocked, 'line-opacity', showSat ? 0.85 : 0.95);
  }
  if (map.getLayer(SG_LAYER_IDS.runnerUps)) {
    map.setPaintProperty(SG_LAYER_IDS.runnerUps, 'line-color', showSat ? SG_PALETTE.runnerUpSat : SG_PALETTE.runnerUp);
    map.setPaintProperty(SG_LAYER_IDS.runnerUps, 'line-opacity', showSat ? 0.95 : 0.92);
  }
}
