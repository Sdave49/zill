import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { FeatureCollection, GeoJsonProperties, LineString, Point, Polygon } from 'geojson';
import { ZONES } from '../data/zones';
import { buildShadowPolygons } from '../engine/shadowLayer';
import { getSunState } from '../engine/solar';
import type { ZoneRuntime } from '../engine/runtime';
import type { SnapGaps } from '../hooks/useRouting';
import type { BBox, ComparisonOutcome, LngLat, SeasonId, ZoneId } from '../types/geo';
import { COPY } from '../ui/copy';
import {
  buildingsFC,
  emptyFC,
  gapFC,
  routeFC,
  shadowsFC,
  shortestFC,
  type EmptyProps,
} from './geojson';
import { addZillLayers, SOURCE_IDS } from './layers';
import { FALLBACK_STYLE, STYLE_URL } from './style';

const STYLE_TIMEOUT_MS = 6000;
const BOUNDS_PAD_DEG = 0.01;
const FALLBACK_ATTRIBUTION =
  '<a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a>, <a href="https://openmaptiles.org" target="_blank" rel="noreferrer">OpenMapTiles</a>, <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>';

export interface MapViewProps {
  readonly zone: ZoneId;
  readonly runtime: ZoneRuntime | null;
  readonly season: SeasonId;
  readonly minutes: number;
  readonly isDay: boolean;
  readonly outcome: ComparisonOutcome | null;
  readonly gaps: SnapGaps;
  readonly from: LngLat | null;
  readonly to: LngLat | null;
  readonly fitKey: string;
  readonly onTilesDown: () => void;
}

function paddedMaxBounds(bbox: BBox): [[number, number], [number, number]] {
  return [
    [bbox[0] - BOUNDS_PAD_DEG, bbox[1] - BOUNDS_PAD_DEG],
    [bbox[2] + BOUNDS_PAD_DEG, bbox[3] + BOUNDS_PAD_DEG],
  ];
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function createPinElement(label: string, fillHex: string, ariaLabel: string): HTMLDivElement {
  const el = document.createElement('div');
  el.textContent = label;
  el.setAttribute('aria-label', ariaLabel);
  el.style.width = '28px';
  el.style.height = '28px';
  el.style.borderRadius = '9999px';
  el.style.backgroundColor = fillHex;
  el.style.color = '#FFFDF9';
  el.style.border = '2px solid #FFFDF9';
  el.style.display = 'flex';
  el.style.alignItems = 'center';
  el.style.justifyContent = 'center';
  el.style.fontFamily = 'var(--font-sans)';
  el.style.fontSize = '12px';
  el.style.fontWeight = '600';
  el.style.lineHeight = '1';
  el.style.boxShadow = '0 1px 3px rgb(28 36 48 / 0.28)';
  el.style.userSelect = 'none';
  return el;
}

function setGeoJsonSource<G extends Polygon | LineString | Point, P extends GeoJsonProperties>(
  map: maplibregl.Map,
  sourceId: string,
  data: FeatureCollection<G, P>,
): void {
  const source = map.getSource(sourceId) as maplibregl.GeoJSONSource | undefined;
  if (source) {
    source.setData(data);
  }
}

export function MapView({
  zone,
  runtime,
  season,
  minutes,
  isDay,
  outcome,
  gaps,
  from,
  to,
  fitKey,
  onTilesDown,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const layersReadyRef = useRef(false);
  const styleLoadedRef = useRef(false);
  const anyTileLoadedRef = useRef(false);
  const fellBackRef = useRef(false);
  const startMarkerRef = useRef<maplibregl.Marker | null>(null);
  const endMarkerRef = useRef<maplibregl.Marker | null>(null);

  const shadowCacheRef = useRef<Map<string, FeatureCollection<Polygon, EmptyProps>>>(new Map());
  const cachedRuntimeRef = useRef<ZoneRuntime | null>(null);
  const shadowRafRef = useRef<number | null>(null);

  const initialZoneRef = useRef<ZoneId>(zone);
  const lastZoneRef = useRef<ZoneId>(zone);
  const lastFittedKeyRef = useRef<string | null>(null);
  const onTilesDownRef = useRef(onTilesDown);
  onTilesDownRef.current = onTilesDown;

  const latestRef = useRef({ runtime, season, minutes, isDay, outcome, gaps });
  latestRef.current = { runtime, season, minutes, isDay, outcome, gaps };

  const syncBuildings = (map: maplibregl.Map) => {
    const activeRuntime = latestRef.current.runtime;
    if (!activeRuntime) {
      setGeoJsonSource(map, SOURCE_IDS.buildings, emptyFC<Polygon>());
      return;
    }
    setGeoJsonSource(map, SOURCE_IDS.buildings, buildingsFC(activeRuntime.dataset.buildings));
  };

  const syncShadowsNow = (map: maplibregl.Map) => {
    const { runtime: activeRuntime, season: activeSeason, minutes: activeMinutes } =
      latestRef.current;
    if (!activeRuntime) {
      setGeoJsonSource(map, SOURCE_IDS.shadows, emptyFC<Polygon>());
      return;
    }
    if (cachedRuntimeRef.current !== activeRuntime) {
      shadowCacheRef.current.clear();
      cachedRuntimeRef.current = activeRuntime;
    }
    const cacheKey = `${activeSeason}|${activeMinutes}`;
    let fc = shadowCacheRef.current.get(cacheKey);
    if (!fc) {
      const sun = getSunState(activeSeason, activeMinutes, activeRuntime.dataset.meta.center);
      fc = sun.isDay ? shadowsFC(buildShadowPolygons(activeRuntime, sun)) : emptyFC<Polygon>();
      shadowCacheRef.current.set(cacheKey, fc);
    }
    setGeoJsonSource(map, SOURCE_IDS.shadows, fc);
  };

  const syncRoutes = (map: maplibregl.Map) => {
    const { isDay: activeIsDay, outcome: activeOutcome, gaps: activeGaps } = latestRef.current;
    if (!activeOutcome || !activeOutcome.ok) {
      setGeoJsonSource(map, SOURCE_IDS.shortest, emptyFC<LineString>());
      setGeoJsonSource(map, SOURCE_IDS.cool, emptyFC<LineString>());
      setGeoJsonSource(map, SOURCE_IDS.gap, emptyFC<LineString>());
      return;
    }

    const segments: [LngLat, LngLat][] = [];
    if (activeGaps.startGap) {
      segments.push([activeGaps.startGap[0], activeGaps.startGap[1]]);
    }
    if (activeGaps.endGap) {
      segments.push([activeGaps.endGap[0], activeGaps.endGap[1]]);
    }
    setGeoJsonSource(map, SOURCE_IDS.gap, gapFC(segments));

    if (!activeIsDay) {
      setGeoJsonSource(map, SOURCE_IDS.shortest, shortestFC(activeOutcome.value.shortest.coords));
      setGeoJsonSource(map, SOURCE_IDS.cool, emptyFC<LineString>());
      return;
    }

    if (activeOutcome.value.identical) {
      setGeoJsonSource(map, SOURCE_IDS.shortest, emptyFC<LineString>());
      setGeoJsonSource(map, SOURCE_IDS.cool, routeFC(activeOutcome.value.cool.runs));
      return;
    }

    setGeoJsonSource(map, SOURCE_IDS.shortest, shortestFC(activeOutcome.value.shortest.coords));
    setGeoJsonSource(map, SOURCE_IDS.cool, routeFC(activeOutcome.value.cool.runs));
  };

  const syncHubs = (map: maplibregl.Map) => {
    setGeoJsonSource(map, SOURCE_IDS.hubs, emptyFC<Point>());
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const initialConfig = ZONES[initialZoneRef.current];
    layersReadyRef.current = false;
    styleLoadedRef.current = false;
    anyTileLoadedRef.current = false;
    fellBackRef.current = false;
    let disposed = false;

    const map = new maplibregl.Map({
      container,
      style: STYLE_URL,
      center: [initialConfig.center[0], initialConfig.center[1]],
      zoom: initialConfig.zoom,
      pitch: initialConfig.pitch,
      bearing: initialConfig.bearing,
      maxBounds: paddedMaxBounds(initialConfig.bbox),
      attributionControl: false,
    });
    mapRef.current = map;

    const attribControl = new maplibregl.AttributionControl({
      compact: false,
    });
    let activeAttrib: maplibregl.AttributionControl = attribControl;
    map.addControl(activeAttrib, 'bottom-right');

    const switchToFallback = () => {
      if (disposed || fellBackRef.current) return;
      fellBackRef.current = true;
      layersReadyRef.current = false;
      window.clearTimeout(styleTimerId);
      map.removeControl(activeAttrib);
      activeAttrib = new maplibregl.AttributionControl({
        compact: false,
        customAttribution: FALLBACK_ATTRIBUTION,
      });
      map.addControl(activeAttrib, 'bottom-right');
      map.setStyle(FALLBACK_STYLE);
      onTilesDownRef.current();
    };

    const styleTimerId = window.setTimeout(() => {
      if (!styleLoadedRef.current) {
        switchToFallback();
      }
    }, STYLE_TIMEOUT_MS);

    map.on('style.load', () => {
      if (disposed) return;
      if (!fellBackRef.current) {
        styleLoadedRef.current = true;
        window.clearTimeout(styleTimerId);
      }
      addZillLayers(map);
      layersReadyRef.current = true;
      syncBuildings(map);
      syncShadowsNow(map);
      syncRoutes(map);
      syncHubs(map);
    });

    map.on('sourcedata', (event) => {
      if (disposed || fellBackRef.current) return;
      if (event.sourceId && !event.sourceId.startsWith('zill-') && event.isSourceLoaded) {
        anyTileLoadedRef.current = true;
      }
    });

    map.on('error', (event) => {
      if (disposed || fellBackRef.current) return;
      const errName = event.error instanceof Error ? event.error.name : '';
      if (errName === 'AbortError') return;
      if (!styleLoadedRef.current) {
        switchToFallback();
        return;
      }
      const sourceId = 'sourceId' in event ? event.sourceId : undefined;
      if (
        !anyTileLoadedRef.current &&
        typeof sourceId === 'string' &&
        !sourceId.startsWith('zill-')
      ) {
        switchToFallback();
      }
    });

    return () => {
      disposed = true;
      window.clearTimeout(styleTimerId);
      if (shadowRafRef.current !== null) {
        window.cancelAnimationFrame(shadowRafRef.current);
        shadowRafRef.current = null;
      }
      startMarkerRef.current?.remove();
      startMarkerRef.current = null;
      endMarkerRef.current?.remove();
      endMarkerRef.current = null;
      layersReadyRef.current = false;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || zone === lastZoneRef.current) return;
    lastZoneRef.current = zone;
    lastFittedKeyRef.current = null;

    const cfg = ZONES[zone];
    map.setMaxBounds(paddedMaxBounds(cfg.bbox));
    const camera = {
      center: [cfg.center[0], cfg.center[1]] as [number, number],
      zoom: cfg.zoom,
      pitch: cfg.pitch,
      bearing: cfg.bearing,
    };
    if (prefersReducedMotion()) {
      map.jumpTo(camera);
    } else {
      map.flyTo({ ...camera, duration: 600 });
    }
  }, [zone]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !layersReadyRef.current) return;
    syncBuildings(map);
  }, [runtime]);

  useEffect(() => {
    if (shadowRafRef.current !== null) return;
    shadowRafRef.current = window.requestAnimationFrame(() => {
      shadowRafRef.current = null;
      const map = mapRef.current;
      if (!map || !layersReadyRef.current) return;
      syncShadowsNow(map);
    });
  }, [runtime, season, minutes]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !layersReadyRef.current) return;
    syncRoutes(map);
  }, [isDay, outcome, gaps]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (from) {
      if (!startMarkerRef.current) {
        startMarkerRef.current = new maplibregl.Marker({
          element: createPinElement(COPY.markers.start, '#1C2430', 'Start'),
        })
          .setLngLat([from[0], from[1]])
          .addTo(map);
      } else {
        startMarkerRef.current.setLngLat([from[0], from[1]]);
      }
    } else if (startMarkerRef.current) {
      startMarkerRef.current.remove();
      startMarkerRef.current = null;
    }

    if (to) {
      if (!endMarkerRef.current) {
        endMarkerRef.current = new maplibregl.Marker({
          element: createPinElement(COPY.markers.end, '#0F6B63', 'Destination'),
        })
          .setLngLat([to[0], to[1]])
          .addTo(map);
      } else {
        endMarkerRef.current.setLngLat([to[0], to[1]]);
      }
    } else if (endMarkerRef.current) {
      endMarkerRef.current.remove();
      endMarkerRef.current = null;
    }
  }, [from, to]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !outcome || !outcome.ok) return;
    if (lastFittedKeyRef.current === fitKey) return;
    const coords = isDay ? outcome.value.cool.coords : outcome.value.shortest.coords;
    if (coords.length === 0) return;

    lastFittedKeyRef.current = fitKey;
    const bounds = new maplibregl.LngLatBounds();
    for (let i = 0; i < coords.length; i++) {
      const pt = coords[i]!;
      bounds.extend([pt[0], pt[1]]);
    }
    for (let i = 0; i < outcome.value.shortest.coords.length; i++) {
      const pt = outcome.value.shortest.coords[i]!;
      bounds.extend([pt[0], pt[1]]);
    }
    if (from) bounds.extend([from[0], from[1]]);
    if (to) bounds.extend([to[0], to[1]]);

    const cfg = ZONES[zone];
    map.fitBounds(bounds, {
      padding: { top: 96, bottom: 148, left: 64, right: 64 },
      pitch: cfg.pitch,
      bearing: cfg.bearing,
      maxZoom: 16.5,
      duration: prefersReducedMotion() ? 0 : 600,
    });
  }, [fitKey, outcome, isDay, from, to, zone]);

  return <div ref={containerRef} className="fixed inset-0 z-0 h-full w-full" />;
}
