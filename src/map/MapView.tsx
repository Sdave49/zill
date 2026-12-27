import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { FeatureCollection, GeoJsonProperties, LineString, Point, Polygon } from 'geojson';
import { ZONES } from '../data/zones';
import type { ZoneRuntime } from '../engine/runtime';
import { buildShadowPolygons } from '../engine/shadowLayer';
import { getSunState } from '../engine/solar';
import type { SnapGaps } from '../hooks/useRouting';
import type {
  BBox,
  ComparisonOutcome,
  CoolingHub,
  HubRoute,
  LngLat,
  SeasonId,
  SunState,
  ZoneId,
} from '../types/geo';
import { COPY } from '../ui/copy';
import { computeLightSpec, computeSkySpec } from './atmosphere';
import {
  buildingsFC,
  emptyFC,
  gapFC,
  hubsFC,
  routeFC,
  shadowsFC,
  shortestFC,
  type EmptyProps,
} from './geojson';
import { addZillLayers, LAYER_IDS, setBasemapVisibility, SOURCE_IDS } from './layers';
import { SkyOverlay, type SkyOverlayHandle } from './SkyOverlay';
import {
  FALLBACK_STYLE,
  SATELLITE_ATTRIBUTION,
  STYLE_URL,
  type BasemapMode,
} from './style';

const STYLE_TIMEOUT_MS = 6000;
const SHADOW_THROTTLE_MS = 33;
const MAX_SHADOW_CACHE_ENTRIES = 320;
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
  readonly hubTarget: boolean;
  readonly hubRoute: HubRoute | null;
  readonly eligibleHubs: readonly CoolingHub[];
  readonly gaps: SnapGaps;
  readonly from: LngLat | null;
  readonly to: LngLat | null;
  readonly fitKey: string;
  readonly commitSeq: number;
  readonly basemap: BasemapMode;
  readonly onTilesDown: () => void;
  readonly onSatelliteError?: () => void;
  readonly onMapClick: (point: LngLat) => void;
  readonly onMoveFrom: (point: LngLat) => void;
  readonly onMoveTo: (point: LngLat) => void;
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
  el.style.cursor = 'grab';
  return el;
}

function createHubPopupElement(hubs: readonly CoolingHub[]): HTMLDivElement {
  const root = document.createElement('div');
  root.className = 'zill-hub-popup';

  hubs.forEach((hub, idx) => {
    const section = document.createElement('div');
    if (idx > 0) {
      section.style.borderTop = '1px solid var(--color-line)';
      section.style.marginTop = '8px';
      section.style.paddingTop = '8px';
    }

    const title = document.createElement('div');
    title.textContent = hub.name;
    title.style.fontWeight = '600';
    title.style.fontSize = '13px';
    title.style.lineHeight = '18px';
    title.style.color = 'var(--color-ink)';
    section.appendChild(title);

    const access = document.createElement('div');
    access.textContent =
      hub.access === 'riders' ? COPY.hub.ridersOnly : COPY.hub.openToEveryone;
    access.style.fontSize = '12px';
    access.style.lineHeight = '16px';
    access.style.color =
      hub.access === 'riders' ? 'var(--color-ink)' : 'var(--color-indoor-ink)';
    access.style.fontWeight = '500';
    access.style.marginTop = '2px';
    section.appendChild(access);

    if (hub.id === 'dmcc-riders-summer') {
      const seasonNote = document.createElement('div');
      seasonNote.textContent = COPY.hub.dmccSummer2026;
      seasonNote.style.fontSize = '12px';
      seasonNote.style.lineHeight = '16px';
      seasonNote.style.color = 'var(--color-muted)';
      seasonNote.style.marginTop = '2px';
      section.appendChild(seasonNote);
    }

    if (hub.amenities.length > 0) {
      const amenities = document.createElement('div');
      amenities.textContent = hub.amenities.map((a) => COPY.hub.amenities[a]).join(', ');
      amenities.style.fontSize = '12px';
      amenities.style.lineHeight = '16px';
      amenities.style.color = 'var(--color-muted)';
      amenities.style.marginTop = '4px';
      section.appendChild(amenities);
    }

    if (hub.sourceUrl.startsWith('https://')) {
      const link = document.createElement('a');
      link.href = hub.sourceUrl;
      link.target = '_blank';
      link.rel = 'noreferrer noopener';
      link.textContent = COPY.hub.source;
      link.style.display = 'inline-block';
      link.style.marginTop = '6px';
      link.style.fontSize = '12px';
      link.style.lineHeight = '16px';
      link.style.fontWeight = '500';
      link.style.color = 'var(--color-oasis-ink)';
      link.style.textDecoration = 'underline';
      section.appendChild(link);
    }

    root.appendChild(section);
  });

  return root;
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

function applySkyAtmosphere(map: maplibregl.Map, sun: SunState): void {
  if (typeof map.setSky !== 'function') return;
  try {
    map.setSky(computeSkySpec(sun));
  } catch {
    // Minimal/fallback styles may not support sky rendering.
  }
}

function fitPadding(): { top: number; bottom: number; left: number; right: number } {
  const width = window.innerWidth;
  if (width < 900) {
    return { top: 88, bottom: 290, left: 40, right: 40 };
  }
  const side = width >= 1100 ? 380 : 340;
  return { top: 96, bottom: 148, left: side, right: side };
}

export function MapView({
  zone,
  runtime,
  season,
  minutes,
  isDay,
  outcome,
  hubTarget,
  hubRoute,
  eligibleHubs,
  gaps,
  from,
  to,
  fitKey,
  commitSeq,
  basemap,
  onTilesDown,
  onSatelliteError,
  onMapClick,
  onMoveFrom,
  onMoveTo,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const skyRef = useRef<SkyOverlayHandle | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const attribControlRef = useRef<maplibregl.AttributionControl | null>(null);
  const layersReadyRef = useRef(false);
  const styleLoadedRef = useRef(false);
  const anyTileLoadedRef = useRef(false);
  const anySatelliteTileLoadedRef = useRef(false);
  const fellBackRef = useRef(false);
  const startMarkerRef = useRef<maplibregl.Marker | null>(null);
  const endMarkerRef = useRef<maplibregl.Marker | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const draggingPinRef = useRef(false);
  const lastDragEndAtRef = useRef(0);
  const lastSunRef = useRef<SunState | null>(null);
  const lastSkyAltRef = useRef<number>(Number.NaN);
  const lastSkyDayRef = useRef<boolean | null>(null);
  const lastCamBearingRef = useRef<number>(Number.NaN);
  const lastCamPitchRef = useRef<number>(Number.NaN);

  const shadowCacheRef = useRef<Map<string, FeatureCollection<Polygon, EmptyProps>>>(new Map());
  const shadowRafRef = useRef<number | null>(null);
  const shadowTimerRef = useRef<number | null>(null);
  const lastShadowAtRef = useRef<number>(0);

  const initialZoneRef = useRef<ZoneId>(zone);
  const lastZoneRef = useRef<ZoneId>(zone);
  const lastFittedKeyRef = useRef<string | null>(null);
  const prevCommitSeqRef = useRef<number>(commitSeq);
  const prevRuntimeRef = useRef<ZoneRuntime | null>(runtime);

  const onTilesDownRef = useRef(onTilesDown);
  onTilesDownRef.current = onTilesDown;
  const onSatelliteErrorRef = useRef(onSatelliteError);
  onSatelliteErrorRef.current = onSatelliteError;
  const onMapClickRef = useRef(onMapClick);
  onMapClickRef.current = onMapClick;
  const onMoveFromRef = useRef(onMoveFrom);
  onMoveFromRef.current = onMoveFrom;
  const onMoveToRef = useRef(onMoveTo);
  onMoveToRef.current = onMoveTo;

  const latestRef = useRef({
    zone,
    runtime,
    season,
    minutes,
    isDay,
    outcome,
    hubTarget,
    hubRoute,
    eligibleHubs,
    gaps,
    basemap,
  });
  latestRef.current = {
    zone,
    runtime,
    season,
    minutes,
    isDay,
    outcome,
    hubTarget,
    hubRoute,
    eligibleHubs,
    gaps,
    basemap,
  };

  const replaceAttribution = (map: maplibregl.Map, customAttribution?: string) => {
    if (attribControlRef.current) {
      map.removeControl(attribControlRef.current);
    }
    const next = new maplibregl.AttributionControl(
      customAttribution ? { compact: false, customAttribution } : { compact: false },
    );
    attribControlRef.current = next;
    map.addControl(next, 'bottom-right');
  };

  const syncBuildings = (map: maplibregl.Map) => {
    const activeRuntime = latestRef.current.runtime;
    if (!activeRuntime) {
      setGeoJsonSource(map, SOURCE_IDS.buildings, emptyFC<Polygon>());
      return;
    }
    setGeoJsonSource(map, SOURCE_IDS.buildings, buildingsFC(activeRuntime.dataset.buildings));
  };

  const syncShadowsNow = (map: maplibregl.Map) => {
    const {
      zone: activeZone,
      runtime: activeRuntime,
      season: activeSeason,
      minutes: activeMinutes,
    } = latestRef.current;
    const center = activeRuntime ? activeRuntime.dataset.meta.center : ZONES[activeZone].center;
    const sun = getSunState(activeSeason, activeMinutes, center);
    lastSunRef.current = sun;
    lastCamBearingRef.current = map.getBearing();
    lastCamPitchRef.current = map.getPitch();
    if (
      !Number.isFinite(lastSkyAltRef.current) ||
      Math.abs(sun.altitudeDeg - lastSkyAltRef.current) >= 0.25 ||
      lastSkyDayRef.current !== sun.isDay
    ) {
      lastSkyAltRef.current = sun.altitudeDeg;
      lastSkyDayRef.current = sun.isDay;
      applySkyAtmosphere(map, sun);
    }
    if (typeof map.setLight === 'function') {
      map.setLight(computeLightSpec(sun));
    }
    skyRef.current?.update(sun, map.getBearing(), map.getPitch());

    if (!activeRuntime) {
      setGeoJsonSource(map, SOURCE_IDS.shadows, emptyFC<Polygon>());
      return;
    }

    const cacheKey = `${activeZone}|${activeSeason}|${activeMinutes}`;
    let fc = shadowCacheRef.current.get(cacheKey);
    if (!fc) {
      fc = sun.isDay ? shadowsFC(buildShadowPolygons(activeRuntime, sun)) : emptyFC<Polygon>();
      if (shadowCacheRef.current.size >= MAX_SHADOW_CACHE_ENTRIES) {
        const oldestKey = shadowCacheRef.current.keys().next().value;
        if (oldestKey !== undefined) {
          shadowCacheRef.current.delete(oldestKey);
        }
      }
      shadowCacheRef.current.set(cacheKey, fc);
    }
    lastShadowAtRef.current = performance.now();
    setGeoJsonSource(map, SOURCE_IDS.shadows, fc);
  };

  const syncRoutes = (map: maplibregl.Map) => {
    const {
      isDay: activeIsDay,
      outcome: activeOutcome,
      hubTarget: activeHubTarget,
      hubRoute: activeHubRoute,
      gaps: activeGaps,
    } = latestRef.current;

    if (activeHubTarget) {
      setGeoJsonSource(map, SOURCE_IDS.shortest, emptyFC<LineString>());
      if (!activeHubRoute) {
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
      setGeoJsonSource(map, SOURCE_IDS.cool, routeFC(activeHubRoute.route.runs));
      return;
    }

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
    const { eligibleHubs: hubs, hubTarget: activeHubTarget, hubRoute: activeHubRoute } =
      latestRef.current;
    setGeoJsonSource(map, SOURCE_IDS.hubs, hubsFC(hubs));
    if (map.getLayer(LAYER_IDS.hubs)) {
      const activeHubId = activeHubTarget && activeHubRoute ? activeHubRoute.hub.id : '';
      map.setPaintProperty(LAYER_IDS.hubs, 'circle-radius', [
        'case',
        ['==', ['get', 'id'], activeHubId],
        10,
        7,
      ]);
    }
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const initialConfig = ZONES[initialZoneRef.current];
    layersReadyRef.current = false;
    styleLoadedRef.current = false;
    anyTileLoadedRef.current = false;
    anySatelliteTileLoadedRef.current = false;
    fellBackRef.current = false;
    let disposed = false;

    const map = new maplibregl.Map({
      container,
      style: STYLE_URL,
      center: [initialConfig.center[0], initialConfig.center[1]],
      zoom: initialConfig.zoom,
      pitch: initialConfig.pitch,
      bearing: initialConfig.bearing,
      maxPitch: 72,
      maxBounds: paddedMaxBounds(initialConfig.bbox),
      attributionControl: false,
    });
    mapRef.current = map;

    replaceAttribution(
      map,
      latestRef.current.basemap === 'satellite' ? SATELLITE_ATTRIBUTION : undefined,
    );

    const switchToFallback = () => {
      if (disposed || fellBackRef.current) return;
      fellBackRef.current = true;
      layersReadyRef.current = false;
      window.clearTimeout(styleTimerId);
      replaceAttribution(map, FALLBACK_ATTRIBUTION);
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
      lastSkyAltRef.current = Number.NaN;
      lastSkyDayRef.current = null;
      const allowSatellite = !fellBackRef.current;
      if (allowSatellite) {
        styleLoadedRef.current = true;
        window.clearTimeout(styleTimerId);
      }
      addZillLayers(map, {
        basemap: allowSatellite ? latestRef.current.basemap : 'map',
        allowSatellite,
      });
      layersReadyRef.current = true;
      syncBuildings(map);
      syncShadowsNow(map);
      syncRoutes(map);
      syncHubs(map);
    });

    map.on('move', () => {
      if (disposed) return;
      const sun = lastSunRef.current;
      if (!sun) return;
      const bearing = map.getBearing();
      const pitch = map.getPitch();
      if (
        Math.abs(bearing - lastCamBearingRef.current) < 0.05 &&
        Math.abs(pitch - lastCamPitchRef.current) < 0.05
      ) {
        return;
      }
      lastCamBearingRef.current = bearing;
      lastCamPitchRef.current = pitch;
      skyRef.current?.update(sun, bearing, pitch);
    });

    map.on('click', (event) => {
      if (disposed || !layersReadyRef.current) return;
      if (draggingPinRef.current || performance.now() - lastDragEndAtRef.current < 250) return;
      const hubFeatures = map.queryRenderedFeatures(event.point, {
        layers: [LAYER_IDS.hubs],
      });
      if (hubFeatures.length > 0) {
        const seen = new Set<string>();
        const matchedHubs: CoolingHub[] = [];
        for (const feature of hubFeatures) {
          const id = feature.properties?.id;
          if (typeof id !== 'string' || seen.has(id)) continue;
          seen.add(id);
          const found = latestRef.current.eligibleHubs.find((hub) => hub.id === id);
          if (found) matchedHubs.push(found);
        }
        if (matchedHubs.length > 0) {
          popupRef.current?.remove();
          const anchor = matchedHubs[0]!.location;
          popupRef.current = new maplibregl.Popup({
            offset: 12,
            closeButton: true,
            maxWidth: '260px',
          })
            .setLngLat([anchor[0], anchor[1]])
            .setDOMContent(createHubPopupElement(matchedHubs))
            .addTo(map);
        }
        return;
      }

      popupRef.current?.remove();
      popupRef.current = null;
      onMapClickRef.current([event.lngLat.lng, event.lngLat.lat]);
    });

    map.on('mouseenter', LAYER_IDS.hubs, () => {
      map.getCanvas().style.cursor = 'pointer';
    });

    map.on('mouseleave', LAYER_IDS.hubs, () => {
      map.getCanvas().style.cursor = '';
    });

    map.on('sourcedata', (event) => {
      if (disposed || fellBackRef.current) return;
      if (event.sourceId === SOURCE_IDS.satellite) {
        if (event.tile && event.tile.state === 'loaded') {
          anySatelliteTileLoadedRef.current = true;
        }
        return;
      }
      if (event.sourceId && !event.sourceId.startsWith('zill-') && event.isSourceLoaded) {
        anyTileLoadedRef.current = true;
      }
    });

    map.on('error', (event) => {
      if (disposed || fellBackRef.current) return;
      const errName = event.error instanceof Error ? event.error.name : '';
      if (errName === 'AbortError') return;
      const sourceId = 'sourceId' in event ? event.sourceId : undefined;
      const errMsg = event.error instanceof Error ? event.error.message : '';
      if (sourceId === SOURCE_IDS.satellite || /arcgisonline\.com/i.test(errMsg)) {
        if (!anySatelliteTileLoadedRef.current) {
          onSatelliteErrorRef.current?.();
        }
        return;
      }
      if (!styleLoadedRef.current) {
        switchToFallback();
        return;
      }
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
      if (shadowTimerRef.current !== null) {
        window.clearTimeout(shadowTimerRef.current);
        shadowTimerRef.current = null;
      }
      popupRef.current?.remove();
      popupRef.current = null;
      startMarkerRef.current?.remove();
      startMarkerRef.current = null;
      endMarkerRef.current?.remove();
      endMarkerRef.current = null;
      layersReadyRef.current = false;
      attribControlRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || fellBackRef.current || !layersReadyRef.current) return;
    setBasemapVisibility(map, basemap);
    replaceAttribution(map, basemap === 'satellite' ? SATELLITE_ATTRIBUTION : undefined);
  }, [basemap]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || zone === lastZoneRef.current) return;
    lastZoneRef.current = zone;
    lastFittedKeyRef.current = null;
    popupRef.current?.remove();
    popupRef.current = null;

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
    const flushNow = () => {
      if (shadowRafRef.current !== null) return;
      shadowRafRef.current = window.requestAnimationFrame(() => {
        shadowRafRef.current = null;
        const map = mapRef.current;
        if (!map || !layersReadyRef.current) return;
        syncShadowsNow(map);
      });
    };

    const forceFlush =
      prevCommitSeqRef.current !== commitSeq || prevRuntimeRef.current !== runtime;
    prevCommitSeqRef.current = commitSeq;
    prevRuntimeRef.current = runtime;

    if (forceFlush) {
      if (shadowTimerRef.current !== null) {
        window.clearTimeout(shadowTimerRef.current);
        shadowTimerRef.current = null;
      }
      flushNow();
      return;
    }

    const elapsed = performance.now() - lastShadowAtRef.current;
    if (elapsed >= SHADOW_THROTTLE_MS) {
      if (shadowTimerRef.current !== null) {
        window.clearTimeout(shadowTimerRef.current);
        shadowTimerRef.current = null;
      }
      flushNow();
      return;
    }

    if (shadowTimerRef.current === null) {
      shadowTimerRef.current = window.setTimeout(() => {
        shadowTimerRef.current = null;
        flushNow();
      }, SHADOW_THROTTLE_MS - elapsed);
    }
  }, [zone, runtime, season, minutes, commitSeq]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !layersReadyRef.current) return;
    syncRoutes(map);
  }, [isDay, outcome, hubTarget, hubRoute, gaps]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !layersReadyRef.current) return;
    syncHubs(map);
    popupRef.current?.remove();
    popupRef.current = null;
  }, [eligibleHubs, hubTarget, hubRoute]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (from) {
      if (!startMarkerRef.current) {
        const marker = new maplibregl.Marker({
          element: createPinElement(COPY.markers.start, '#1C2430', 'Start'),
          draggable: true,
        })
          .setLngLat([from[0], from[1]])
          .addTo(map);
        marker.on('dragstart', () => {
          draggingPinRef.current = true;
        });
        marker.on('dragend', () => {
          draggingPinRef.current = false;
          lastDragEndAtRef.current = performance.now();
          const pos = marker.getLngLat();
          onMoveFromRef.current([pos.lng, pos.lat]);
        });
        startMarkerRef.current = marker;
      } else {
        startMarkerRef.current.setLngLat([from[0], from[1]]);
      }
    } else if (startMarkerRef.current) {
      startMarkerRef.current.remove();
      startMarkerRef.current = null;
    }

    if (!hubTarget && to) {
      if (!endMarkerRef.current) {
        const marker = new maplibregl.Marker({
          element: createPinElement(COPY.markers.end, '#0F6B63', 'Destination'),
          draggable: true,
        })
          .setLngLat([to[0], to[1]])
          .addTo(map);
        marker.on('dragstart', () => {
          draggingPinRef.current = true;
        });
        marker.on('dragend', () => {
          draggingPinRef.current = false;
          lastDragEndAtRef.current = performance.now();
          const pos = marker.getLngLat();
          onMoveToRef.current([pos.lng, pos.lat]);
        });
        endMarkerRef.current = marker;
      } else {
        endMarkerRef.current.setLngLat([to[0], to[1]]);
      }
    } else if (endMarkerRef.current) {
      endMarkerRef.current.remove();
      endMarkerRef.current = null;
    }
  }, [from, to, hubTarget]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (lastFittedKeyRef.current === fitKey) return;

    const coords: LngLat[] = [];
    if (hubTarget && hubRoute) {
      coords.push(...hubRoute.route.coords);
      if (from) coords.push(from);
      coords.push(hubRoute.hub.location);
    } else if (!hubTarget && outcome && outcome.ok) {
      const primary = isDay ? outcome.value.cool.coords : outcome.value.shortest.coords;
      coords.push(...primary, ...outcome.value.shortest.coords);
      if (from) coords.push(from);
      if (to) coords.push(to);
    }
    if (coords.length === 0) return;

    lastFittedKeyRef.current = fitKey;
    const bounds = new maplibregl.LngLatBounds();
    for (let i = 0; i < coords.length; i++) {
      const pt = coords[i]!;
      bounds.extend([pt[0], pt[1]]);
    }

    const cfg = ZONES[zone];
    map.fitBounds(bounds, {
      padding: fitPadding(),
      pitch: cfg.pitch,
      bearing: cfg.bearing,
      maxZoom: 16.5,
      duration: prefersReducedMotion() ? 0 : 600,
    });
  }, [fitKey, outcome, hubTarget, hubRoute, isDay, from, to, zone]);

  return (
    <>
      <div ref={containerRef} className="fixed inset-0 z-0 h-full w-full" />
      <SkyOverlay ref={skyRef} />
    </>
  );
}
