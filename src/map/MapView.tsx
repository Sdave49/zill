import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { FeatureCollection, GeoJsonProperties, LineString, Point, Polygon } from 'geojson';
import { ZONES } from '../data/zones';
import type { ZoneRuntime } from '../engine/runtime';
import type { CanopyChoice, DestinationCategory } from '../engine/shadeGap/types';
import { buildShadowPolygons } from '../engine/shadowLayer';
import { getSunState } from '../engine/solar';
import type { SnapGaps } from '../hooks/useRouting';
import type { AnimatedCanopy, ShadeGapWitnessState } from '../hooks/useShadeGap';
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
import { applyBasemapTheme, type BasemapLayerPlan } from './basemapPaint';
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
import {
  addZillLayers,
  LAYER_IDS,
  setActiveTabLayers,
  setBasemapVisibility,
  SOURCE_IDS,
  type MapTabMode,
} from './layers';
import {
  buildCanopyGeoJson,
  SG_CLICKABLE_BUILDING_LAYERS,
  SG_LAYER_IDS,
  SG_SOURCE_IDS,
  sgBlockedFC,
  sgBuildingsFC,
  sgIconsFC,
  sgRunnerUpsFC,
  sgSelectedBuildingFC,
  sgStationsFC,
  slicePolyline,
  type RunnerUpLineInput,
} from './shadeGapLayers';
import { SkyOverlay, type SkyOverlayHandle } from './SkyOverlay';
import {
  FALLBACK_STYLE,
  SATELLITE_ATTRIBUTION,
  STYLE_URL,
  type BasemapMode,
} from './style';
import { computeMapTheme, computeRenderLook } from './theme';

const STYLE_TIMEOUT_MS = 6000;
const SHADOW_THROTTLE_MS = 33;
const MAX_SHADOW_CACHE_ENTRIES = 320;
const BOUNDS_PAD_DEG = 0.01;
const CANOPY_GROW_MS = 600;
const WITNESS_SEG_MS = 700;
const LANDING_EASE_MS = 1800;
const WITNESS_EASE_MS = 900;
const FALLBACK_ATTRIBUTION =
  '<a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a>, <a href="https://openmaptiles.org" target="_blank" rel="noreferrer">OpenMapTiles</a>, <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>';

export interface MapViewProps {
  readonly activeTab: MapTabMode;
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
  readonly orbiting: boolean;
  readonly sgCategories: Readonly<Record<string, DestinationCategory>> | null;
  readonly sgPrimaryCanopies: readonly AnimatedCanopy[];
  readonly sgFurtherOptions: readonly CanopyChoice[];
  readonly sgExcludedEdgeIndices: readonly number[];
  readonly sgRunnerUps: readonly RunnerUpLineInput[];
  readonly sgShowRunnerUps: boolean;
  readonly sgSelectedBuildingId: string | null;
  readonly sgWitness: ShadeGapWitnessState | null;
  readonly onTilesDown: () => void;
  readonly onSatelliteError?: () => void;
  readonly onMapClick: (point: LngLat) => void;
  readonly onMoveFrom: (point: LngLat) => void;
  readonly onMoveTo: (point: LngLat) => void;
  readonly onSelectBuilding: (buildingId: string | null) => void;
  readonly onCancelOrbit: () => void;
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

function easeOutCubic(t: number): number {
  const inv = 1 - Math.min(1, Math.max(0, t));
  return 1 - inv * inv * inv;
}

function createPinElement(label: string, fillHex: string, ariaLabel: string): HTMLDivElement {
  const el = document.createElement('div');
  el.textContent = label;
  el.setAttribute('aria-label', ariaLabel);
  el.style.width = '28px';
  el.style.height = '28px';
  el.style.borderRadius = '9999px';
  el.style.backgroundColor = fillHex;
  el.style.color = '#F6F1E6';
  el.style.border = '2px solid #F6F1E6';
  el.style.display = 'flex';
  el.style.alignItems = 'center';
  el.style.justifyContent = 'center';
  el.style.fontFamily = 'var(--font-sans)';
  el.style.fontSize = '12px';
  el.style.fontWeight = '600';
  el.style.lineHeight = '1';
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
      section.style.borderTop = '1px solid var(--color-hairline)';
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
      link.style.color = 'var(--color-jade-ink)';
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
    const theme = computeMapTheme(sun);
    const look = computeRenderLook(sun);
    map.setSky(computeSkySpec(sun, theme, look));
  } catch {
    // Minimal/fallback styles may not support sky rendering.
  }
}

/**
 * Picks a camera bearing and slightly raised pitch that minimizes taller intervening towers
 * sitting between the camera and the witness walk's centroid.
 */
function chooseWitnessCameraAngle(
  runtime: ZoneRuntime | null,
  pathCoords: readonly LngLat[],
  baseBearing: number,
  basePitch: number,
): { readonly bearing: number; readonly pitch: number } {
  if (!runtime || pathCoords.length < 2) {
    return { bearing: baseBearing, pitch: basePitch };
  }

  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (let i = 0; i < pathCoords.length; i++) {
    const [lng, lat] = pathCoords[i]!;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  const midLng = (minLng + maxLng) / 2;
  const midLat = (minLat + maxLat) / 2;
  const cosLat = Math.cos((midLat * Math.PI) / 180);
  const toLocal = (pt: LngLat): readonly [number, number] => [
    (pt[0] - midLng) * 111319.49 * cosLat,
    (pt[1] - midLat) * 111319.49,
  ];

  const [sx, sy] = toLocal(pathCoords[0]!);
  const [ex, ey] = toLocal(pathCoords[pathCoords.length - 1]!);
  const pathBearing = ((Math.atan2(ex - sx, ey - sy) * 180) / Math.PI + 360) % 360;

  const candidates = [
    baseBearing,
    baseBearing - 42,
    baseBearing + 42,
    pathBearing + 90,
    pathBearing - 90,
    baseBearing + 180,
  ].map((b) => (((b % 360) + 540) % 360) - 180);

  const tallCentroids: { readonly x: number; readonly y: number; readonly h: number }[] = [];
  const buildings = runtime.dataset.buildings;
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i]!;
    if (b.heightM < 30 || b.ring.length < 3) continue;
    let cx = 0;
    let cy = 0;
    for (let j = 0; j < b.ring.length; j++) {
      const [bx, by] = toLocal(b.ring[j]!);
      cx += bx;
      cy += by;
    }
    cx /= b.ring.length;
    cy /= b.ring.length;
    if (Math.hypot(cx, cy) > 420) continue;
    tallCentroids.push({ x: cx, y: cy, h: b.heightM });
  }

  let bestBearing = baseBearing;
  let bestScore = Infinity;

  for (let i = 0; i < candidates.length; i++) {
    const cand = candidates[i]!;
    const rad = (cand * Math.PI) / 180;
    // Camera sits behind the target along (-sin(b), -cos(b)).
    const backX = -Math.sin(rad);
    const backY = -Math.cos(rad);
    const rightX = Math.cos(rad);
    const rightY = -Math.sin(rad);

    let score = Math.abs((((cand - baseBearing) % 360) + 540) % 360 - 180) * 0.08;
    for (let k = 0; k < tallCentroids.length; k++) {
      const t = tallCentroids[k]!;
      const alongBack = t.x * backX + t.y * backY;
      const lateral = Math.abs(t.x * rightX + t.y * rightY);
      if (alongBack > 18 && alongBack < 260 && lateral < 95) {
        score += t.h * (1 - alongBack / 340);
      }
    }
    if (score < bestScore) {
      bestScore = score;
      bestBearing = cand;
    }
  }

  const pitch = bestScore > 90 ? Math.max(basePitch, 59) : Math.max(basePitch, 53);
  return { bearing: bestBearing, pitch };
}

function routeFitPadding(): { top: number; bottom: number; left: number; right: number } {
  const width = window.innerWidth;
  if (width < 900) {
    return { top: 76, bottom: 196, left: 32, right: 32 };
  }
  return { top: 76, bottom: 120, left: 320, right: 320 };
}

function witnessFitPadding(): { top: number; bottom: number; left: number; right: number } {
  const width = window.innerWidth;
  if (width < 900) {
    return { top: 76, bottom: 196, left: 36, right: 36 };
  }
  return { top: 80, bottom: 112, left: 320, right: 64 };
}

export function MapView({
  activeTab,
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
  orbiting,
  sgCategories,
  sgPrimaryCanopies,
  sgFurtherOptions,
  sgExcludedEdgeIndices,
  sgRunnerUps,
  sgShowRunnerUps,
  sgSelectedBuildingId,
  sgWitness,
  onTilesDown,
  onSatelliteError,
  onMapClick,
  onMoveFrom,
  onMoveTo,
  onSelectBuilding,
  onCancelOrbit,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const skyRef = useRef<SkyOverlayHandle | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const basemapPlanRef = useRef<BasemapLayerPlan | null>(null);
  const attribControlRef = useRef<maplibregl.AttributionControl | null>(null);
  const layersReadyRef = useRef(false);
  const styleLoadedRef = useRef(false);
  const anyTileLoadedRef = useRef(false);
  const anySatelliteTileLoadedRef = useRef(false);
  const fellBackRef = useRef(false);
  const landingDoneRef = useRef(false);
  const startMarkerRef = useRef<maplibregl.Marker | null>(null);
  const endMarkerRef = useRef<maplibregl.Marker | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const runnerUpPopupRef = useRef<maplibregl.Popup | null>(null);
  const draggingPinRef = useRef(false);
  const lastDragEndAtRef = useRef(0);
  const lastSunRef = useRef<SunState | null>(null);
  const lastSkyKeyRef = useRef<string>('');
  const lastCamBearingRef = useRef<number>(Number.NaN);
  const lastCamPitchRef = useRef<number>(Number.NaN);

  const shadowCacheRef = useRef<Map<string, FeatureCollection<Polygon, EmptyProps>>>(new Map());
  const shadowRafRef = useRef<number | null>(null);
  const shadowTimerRef = useRef<number | null>(null);
  const canopyRafRef = useRef<number | null>(null);
  const witnessRafRef = useRef<number | null>(null);
  const orbitRafRef = useRef<number | null>(null);
  const lastShadowAtRef = useRef<number>(0);

  const initialZoneRef = useRef<ZoneId>(zone);
  const lastZoneRef = useRef<ZoneId>(zone);
  const lastFittedKeyRef = useRef<string | null>(null);
  const lastWitnessFittedRef = useRef<number>(0);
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
  const onSelectBuildingRef = useRef(onSelectBuilding);
  onSelectBuildingRef.current = onSelectBuilding;
  const onCancelOrbitRef = useRef(onCancelOrbit);
  onCancelOrbitRef.current = onCancelOrbit;

  const latestRef = useRef({
    activeTab,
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
    sgCategories,
    sgPrimaryCanopies,
    sgFurtherOptions,
    sgExcludedEdgeIndices,
    sgRunnerUps,
    sgShowRunnerUps,
    sgSelectedBuildingId,
    sgWitness,
  });
  latestRef.current = {
    activeTab,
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
    sgCategories,
    sgPrimaryCanopies,
    sgFurtherOptions,
    sgExcludedEdgeIndices,
    sgRunnerUps,
    sgShowRunnerUps,
    sgSelectedBuildingId,
    sgWitness,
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
      setGeoJsonSource(map, SG_SOURCE_IDS.stations, emptyFC<Point>());
      return;
    }
    setGeoJsonSource(map, SOURCE_IDS.buildings, buildingsFC(activeRuntime.dataset.buildings));
    setGeoJsonSource(map, SG_SOURCE_IDS.stations, sgStationsFC(activeRuntime.hubs));
  };

  const syncShadeGapBuildings = (map: maplibregl.Map) => {
    const {
      runtime: activeRuntime,
      sgCategories: cats,
      sgSelectedBuildingId: selId,
      sgExcludedEdgeIndices: excl,
      sgRunnerUps: runners,
      sgShowRunnerUps: showRunners,
    } = latestRef.current;
    if (!activeRuntime) {
      setGeoJsonSource(map, SG_SOURCE_IDS.buildings, emptyFC<Polygon>());
      setGeoJsonSource(map, SG_SOURCE_IDS.icons, emptyFC<Point>());
      setGeoJsonSource(map, SG_SOURCE_IDS.selected, emptyFC<LineString>());
      setGeoJsonSource(map, SG_SOURCE_IDS.blocked, emptyFC<LineString>());
      setGeoJsonSource(map, SG_SOURCE_IDS.runnerUps, emptyFC<LineString>());
      return;
    }
    setGeoJsonSource(map, SG_SOURCE_IDS.buildings, sgBuildingsFC(activeRuntime.dataset.buildings, cats));
    setGeoJsonSource(map, SG_SOURCE_IDS.icons, sgIconsFC(activeRuntime.dataset.buildings, cats));
    setGeoJsonSource(map, SG_SOURCE_IDS.selected, sgSelectedBuildingFC(activeRuntime.dataset.buildings, selId));
    setGeoJsonSource(
      map,
      SG_SOURCE_IDS.blocked,
      sgBlockedFC(activeRuntime.dataset.edges, activeRuntime.dataset.nodes, excl),
    );
    setGeoJsonSource(
      map,
      SG_SOURCE_IDS.runnerUps,
      showRunners ? sgRunnerUpsFC(runners) : sgRunnerUpsFC([]),
    );
  };

  const syncCanopiesFrame = (map: maplibregl.Map) => {
    if (canopyRafRef.current !== null) {
      window.cancelAnimationFrame(canopyRafRef.current);
      canopyRafRef.current = null;
    }
    const render = () => {
      const { sgPrimaryCanopies: primary, sgFurtherOptions: further } = latestRef.current;
      const now = performance.now();
      const reduced = prefersReducedMotion();
      let anyAnimating = false;

      const primaryInputs = primary.map((c) => {
        if (c.instant || reduced) {
          return { edgeIndex: c.edgeIndex, coordinates: c.coordinates, lengthM: c.lengthM, progress: 1 };
        }
        const rawT = (now - c.revealStartedAt) / CANOPY_GROW_MS;
        if (rawT < 1) anyAnimating = true;
        return {
          edgeIndex: c.edgeIndex,
          coordinates: c.coordinates,
          lengthM: c.lengthM,
          progress: easeOutCubic(rawT),
        };
      });

      const primaryGeo = buildCanopyGeoJson(primaryInputs);
      setGeoJsonSource(map, SG_SOURCE_IDS.canopyPrimary, primaryGeo.slabs);
      setGeoJsonSource(map, SG_SOURCE_IDS.canopyFasciaPrimary, primaryGeo.fascia);
      setGeoJsonSource(map, SG_SOURCE_IDS.canopyLinesPrimary, primaryGeo.lines);
      setGeoJsonSource(map, SG_SOURCE_IDS.canopyPostsPrimary, primaryGeo.posts);

      const secondaryInputs = further.map((c) => ({
        edgeIndex: c.edgeIndex,
        coordinates: c.coordinates,
        lengthM: c.lengthM,
        progress: 1,
      }));
      const secondaryGeo = buildCanopyGeoJson(secondaryInputs);
      setGeoJsonSource(map, SG_SOURCE_IDS.canopySecondary, secondaryGeo.slabs);
      setGeoJsonSource(map, SG_SOURCE_IDS.canopyFasciaSecondary, secondaryGeo.fascia);
      setGeoJsonSource(map, SG_SOURCE_IDS.canopyLinesSecondary, secondaryGeo.lines);
      setGeoJsonSource(map, SG_SOURCE_IDS.canopyPostsSecondary, secondaryGeo.posts);

      if (anyAnimating) {
        canopyRafRef.current = window.requestAnimationFrame(render);
      } else {
        canopyRafRef.current = null;
      }
    };
    render();
  };

  const syncWitnessFrame = (map: maplibregl.Map) => {
    if (witnessRafRef.current !== null) {
      window.cancelAnimationFrame(witnessRafRef.current);
      witnessRafRef.current = null;
    }
    const { sgWitness: wit, runtime: activeRuntime } = latestRef.current;
    if (!wit || wit.loading || (!wit.before && !wit.after)) {
      setGeoJsonSource(map, SG_SOURCE_IDS.witnessBefore, emptyFC<LineString>());
      setGeoJsonSource(map, SG_SOURCE_IDS.witnessAfter, emptyFC<LineString>());
      return;
    }

    const beforeCoords = wit.before?.coords ?? [];
    const afterCoords = wit.category === 'lostToSun' ? [] : (wit.after?.coords ?? []);
    const hasBefore = beforeCoords.length >= 2;
    const hasAfter = afterCoords.length >= 2;
    const reduced = prefersReducedMotion();

    if (lastWitnessFittedRef.current !== wit.receivedAt && (hasBefore || hasAfter)) {
      lastWitnessFittedRef.current = wit.receivedAt;
      const bounds = new maplibregl.LngLatBounds();
      for (const pt of beforeCoords) bounds.extend([pt[0], pt[1]]);
      for (const pt of afterCoords) bounds.extend([pt[0], pt[1]]);
      if (activeRuntime) {
        const bldg = activeRuntime.dataset.buildings.find((b) => b.id === wit.buildingId);
        if (bldg) {
          for (const pt of bldg.ring) bounds.extend([pt[0], pt[1]]);
        }
      }
      const cfg = ZONES[latestRef.current.zone];
      const allPathCoords = hasAfter ? afterCoords : beforeCoords;
      const smart = chooseWitnessCameraAngle(activeRuntime, allPathCoords, cfg.bearing, cfg.pitch);
      const cam = map.cameraForBounds(bounds, {
        padding: witnessFitPadding(),
        bearing: smart.bearing,
        maxZoom: 17,
      });
      if (cam) {
        map.easeTo({
          ...cam,
          pitch: smart.pitch,
          bearing: smart.bearing,
          duration: reduced ? 0 : WITNESS_EASE_MS,
        });
      }
    }

    const startAt = wit.receivedAt;
    const draw = () => {
      const elapsed = performance.now() - startAt;
      if (reduced) {
        setGeoJsonSource(map, SG_SOURCE_IDS.witnessBefore, slicePolyline(beforeCoords, hasBefore ? 1 : 0));
        setGeoJsonSource(map, SG_SOURCE_IDS.witnessAfter, slicePolyline(afterCoords, hasAfter ? 1 : 0));
        witnessRafRef.current = null;
        return;
      }

      const beforeP = hasBefore ? Math.min(1, elapsed / WITNESS_SEG_MS) : 1;
      const afterStart = hasBefore ? WITNESS_SEG_MS : 0;
      const afterP = hasAfter ? Math.min(1, Math.max(0, (elapsed - afterStart) / WITNESS_SEG_MS)) : 1;

      setGeoJsonSource(map, SG_SOURCE_IDS.witnessBefore, slicePolyline(beforeCoords, beforeP));
      setGeoJsonSource(map, SG_SOURCE_IDS.witnessAfter, slicePolyline(afterCoords, afterP));

      if (beforeP < 1 || afterP < 1) {
        witnessRafRef.current = window.requestAnimationFrame(draw);
      } else {
        witnessRafRef.current = null;
      }
    };
    draw();
  };

  const syncShadowsAndThemeNow = (map: maplibregl.Map) => {
    const {
      zone: activeZone,
      runtime: activeRuntime,
      season: activeSeason,
      minutes: activeMinutes,
      basemap: activeBasemap,
    } = latestRef.current;
    const center = activeRuntime ? activeRuntime.dataset.meta.center : ZONES[activeZone].center;
    const sun = getSunState(activeSeason, activeMinutes, center);
    const theme = computeMapTheme(sun);
    const look = computeRenderLook(sun);
    lastSunRef.current = sun;
    lastCamBearingRef.current = map.getBearing();
    lastCamPitchRef.current = map.getPitch();

    map.getCanvasContainer().style.backgroundColor = fellBackRef.current ? '#F7F5F0' : theme.ground;

    const skyKey = `${sun.isDay}|${theme.phase}|${Math.round(sun.altitudeDeg * 2)}`;
    if (skyKey !== lastSkyKeyRef.current) {
      lastSkyKeyRef.current = skyKey;
      applySkyAtmosphere(map, sun);
    }

    if (typeof map.setLight === 'function') {
      map.setLight(computeLightSpec(sun, look));
    }

    if (!fellBackRef.current && basemapPlanRef.current) {
      applyBasemapTheme(map, basemapPlanRef.current, theme, look);
    }

    if (map.getLayer(LAYER_IDS.shadows)) {
      if (look.shadowColor === null || !sun.isDay) {
        map.setPaintProperty(LAYER_IDS.shadows, 'fill-opacity', 0);
      } else {
        const satBoost = activeBasemap === 'satellite' && !fellBackRef.current ? 0.08 : 0;
        map.setPaintProperty(LAYER_IDS.shadows, 'fill-color', look.shadowColor);
        map.setPaintProperty(
          LAYER_IDS.shadows,
          'fill-opacity',
          Math.min(0.48, look.shadowOpacity + satBoost),
        );
      }
    }

    skyRef.current?.update(sun, map.getBearing(), map.getPitch(), theme, look);

    if (!activeRuntime) {
      setGeoJsonSource(map, SOURCE_IDS.shadows, emptyFC<Polygon>());
      return;
    }

    const cacheKey = `${activeZone}|${activeSeason}|${activeMinutes}`;
    let fc = shadowCacheRef.current.get(cacheKey);
    if (!fc) {
      fc =
        sun.isDay && look.shadowColor !== null
          ? shadowsFC(buildShadowPolygons(activeRuntime, sun))
          : emptyFC<Polygon>();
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
      if (activeGaps.startGap) segments.push([activeGaps.startGap[0], activeGaps.startGap[1]]);
      if (activeGaps.endGap) segments.push([activeGaps.endGap[0], activeGaps.endGap[1]]);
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
    if (activeGaps.startGap) segments.push([activeGaps.startGap[0], activeGaps.startGap[1]]);
    if (activeGaps.endGap) segments.push([activeGaps.endGap[0], activeGaps.endGap[1]]);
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
    const reduced = prefersReducedMotion();
    layersReadyRef.current = false;
    styleLoadedRef.current = false;
    anyTileLoadedRef.current = false;
    anySatelliteTileLoadedRef.current = false;
    fellBackRef.current = false;
    landingDoneRef.current = false;
    let disposed = false;

    const map = new maplibregl.Map({
      container,
      style: STYLE_URL,
      center: [initialConfig.center[0], initialConfig.center[1]],
      zoom: reduced ? initialConfig.zoom : initialConfig.zoom - 0.55,
      pitch: reduced ? initialConfig.pitch : 30,
      bearing: reduced ? initialConfig.bearing : initialConfig.bearing - 10,
      maxPitch: 72,
      fadeDuration: 240,
      maxBounds: paddedMaxBounds(initialConfig.bbox),
      attributionControl: false,
    });
    map.getCanvasContainer().style.backgroundColor = '#F6F1E6';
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
      lastSkyKeyRef.current = '';
      const allowSatellite = !fellBackRef.current;
      if (allowSatellite) {
        styleLoadedRef.current = true;
        window.clearTimeout(styleTimerId);
      }
      const plan = addZillLayers(map, {
        basemap: allowSatellite ? latestRef.current.basemap : 'map',
        allowSatellite,
        activeTab: latestRef.current.activeTab,
      });
      basemapPlanRef.current = plan;
      layersReadyRef.current = true;
      syncBuildings(map);
      syncShadowsAndThemeNow(map);
      syncRoutes(map);
      syncHubs(map);
      syncShadeGapBuildings(map);
      syncCanopiesFrame(map);
      syncWitnessFrame(map);

      if (!landingDoneRef.current) {
        landingDoneRef.current = true;
        if (!reduced) {
          map.easeTo({
            center: [initialConfig.center[0], initialConfig.center[1]],
            zoom: initialConfig.zoom,
            pitch: initialConfig.pitch,
            bearing: initialConfig.bearing,
            duration: LANDING_EASE_MS,
          });
        }
      }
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

      if (latestRef.current.activeTab === 'shadegap') {
        const layersPresent = SG_CLICKABLE_BUILDING_LAYERS.filter((id) => map.getLayer(id));
        const features =
          layersPresent.length > 0
            ? map.queryRenderedFeatures(event.point, { layers: layersPresent })
            : [];
        const id = features[0]?.properties?.id;
        onSelectBuildingRef.current(typeof id === 'string' ? id : null);
        return;
      }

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
      if (latestRef.current.activeTab === 'route') {
        map.getCanvas().style.cursor = 'pointer';
      }
    });
    map.on('mouseleave', LAYER_IDS.hubs, () => {
      if (latestRef.current.activeTab === 'route') {
        map.getCanvas().style.cursor = '';
      }
    });

    const showRunnerUpTooltip = (event: maplibregl.MapLayerMouseEvent) => {
      if (latestRef.current.activeTab !== 'shadegap' || !latestRef.current.sgShowRunnerUps) return;
      const props = event.features?.[0]?.properties;
      if (!props) return;
      const gain = Number(props.gain ?? 0);
      const per100m = Math.round(Number(props.per100m ?? 0));
      const rank = Number(props.rank ?? 0);
      const scoredOnCount = Number(props.scoredOnCount ?? 0);

      const el = document.createElement('div');
      el.style.fontSize = '12px';
      el.style.lineHeight = '16px';
      el.style.color = 'var(--color-ink)';
      const line1 = document.createElement('div');
      line1.style.fontWeight = '500';
      if (rank > 0) {
        const rankSpan = document.createElement('span');
        rankSpan.textContent = `#${rank} `;
        rankSpan.style.fontFamily = 'var(--font-mono)';
        rankSpan.style.color = 'var(--color-muted)';
        line1.appendChild(rankSpan);
      }
      const gainSpan = document.createElement('span');
      gainSpan.textContent = `+${gain}`;
      gainSpan.style.fontFamily = 'var(--font-mono)';
      gainSpan.style.color = 'var(--color-amber-ink)';
      line1.appendChild(gainSpan);
      line1.appendChild(document.createTextNode(' bldgs, '));
      const rateSpan = document.createElement('span');
      rateSpan.textContent = `${per100m}`;
      rateSpan.style.fontFamily = 'var(--font-mono)';
      line1.appendChild(rateSpan);
      line1.appendChild(document.createTextNode('/100 m'));
      el.appendChild(line1);
      if (rank === 0 && scoredOnCount > 0) {
        const sub = document.createElement('div');
        sub.style.fontSize = '11px';
        sub.style.color = 'var(--color-muted)';
        sub.textContent = `On top of ${scoredOnCount} canopies`;
        el.appendChild(sub);
      }

      map.getCanvas().style.cursor = 'pointer';
      runnerUpPopupRef.current?.remove();
      runnerUpPopupRef.current = new maplibregl.Popup({
        offset: 10,
        closeButton: false,
        closeOnClick: false,
        maxWidth: '220px',
      })
        .setLngLat(event.lngLat)
        .setDOMContent(el)
        .addTo(map);
    };

    map.on('mouseenter', SG_LAYER_IDS.runnerUpsHit, showRunnerUpTooltip);
    map.on('mousemove', SG_LAYER_IDS.runnerUpsHit, showRunnerUpTooltip);
    map.on('mouseleave', SG_LAYER_IDS.runnerUpsHit, () => {
      if (latestRef.current.activeTab === 'shadegap') {
        map.getCanvas().style.cursor = '';
      }
      runnerUpPopupRef.current?.remove();
      runnerUpPopupRef.current = null;
    });

    for (const sgLayerId of SG_CLICKABLE_BUILDING_LAYERS) {
      map.on('mouseenter', sgLayerId, () => {
        if (latestRef.current.activeTab === 'shadegap') {
          map.getCanvas().style.cursor = 'pointer';
        }
      });
      map.on('mouseleave', sgLayerId, () => {
        if (latestRef.current.activeTab === 'shadegap') {
          map.getCanvas().style.cursor = '';
        }
      });
    }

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
      if (canopyRafRef.current !== null) {
        window.cancelAnimationFrame(canopyRafRef.current);
        canopyRafRef.current = null;
      }
      if (witnessRafRef.current !== null) {
        window.cancelAnimationFrame(witnessRafRef.current);
        witnessRafRef.current = null;
      }
      if (orbitRafRef.current !== null) {
        window.cancelAnimationFrame(orbitRafRef.current);
        orbitRafRef.current = null;
      }
      popupRef.current?.remove();
      popupRef.current = null;
      runnerUpPopupRef.current?.remove();
      runnerUpPopupRef.current = null;
      startMarkerRef.current?.remove();
      startMarkerRef.current = null;
      endMarkerRef.current?.remove();
      endMarkerRef.current = null;
      layersReadyRef.current = false;
      basemapPlanRef.current = null;
      attribControlRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !layersReadyRef.current) return;
    setActiveTabLayers(map, activeTab);
    if (activeTab === 'shadegap') {
      popupRef.current?.remove();
      popupRef.current = null;
    } else {
      runnerUpPopupRef.current?.remove();
      runnerUpPopupRef.current = null;
    }
    map.getCanvas().style.cursor = '';
  }, [activeTab]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || fellBackRef.current || !layersReadyRef.current || !basemapPlanRef.current) return;
    setBasemapVisibility(map, basemapPlanRef.current, basemap);
    replaceAttribution(map, basemap === 'satellite' ? SATELLITE_ATTRIBUTION : undefined);
    syncShadowsAndThemeNow(map);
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
    syncShadeGapBuildings(map);
  }, [runtime]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !layersReadyRef.current) return;
    syncShadeGapBuildings(map);
    if (!sgShowRunnerUps) {
      runnerUpPopupRef.current?.remove();
      runnerUpPopupRef.current = null;
    }
  }, [sgCategories, sgSelectedBuildingId, sgExcludedEdgeIndices, sgRunnerUps, sgShowRunnerUps]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !layersReadyRef.current) return;
    syncCanopiesFrame(map);
  }, [sgPrimaryCanopies, sgFurtherOptions]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !layersReadyRef.current) return;
    syncWitnessFrame(map);
  }, [sgWitness]);

  useEffect(() => {
    const flushNow = () => {
      if (shadowRafRef.current !== null) return;
      shadowRafRef.current = window.requestAnimationFrame(() => {
        shadowRafRef.current = null;
        const map = mapRef.current;
        if (!map || !layersReadyRef.current) return;
        syncShadowsAndThemeNow(map);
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

    const showRoutePins = activeTab === 'route';

    if (showRoutePins && from) {
      if (!startMarkerRef.current) {
        const marker = new maplibregl.Marker({
          element: createPinElement(COPY.markers.start, '#14302A', 'Start'),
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

    if (showRoutePins && !hubTarget && to) {
      if (!endMarkerRef.current) {
        const marker = new maplibregl.Marker({
          element: createPinElement(COPY.markers.end, '#1F5C4A', 'Destination'),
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
  }, [activeTab, from, to, hubTarget]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || activeTab !== 'route') return;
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
      padding: routeFitPadding(),
      pitch: cfg.pitch,
      bearing: cfg.bearing,
      maxZoom: 16.5,
      duration: prefersReducedMotion() ? 0 : 600,
    });
  }, [activeTab, fitKey, outcome, hubTarget, hubRoute, isDay, from, to, zone]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !orbiting || prefersReducedMotion()) {
      if (orbitRafRef.current !== null) {
        window.cancelAnimationFrame(orbitRafRef.current);
        orbitRafRef.current = null;
      }
      return;
    }

    const cancelOnInteract = () => onCancelOrbitRef.current();
    const container = map.getCanvasContainer();
    container.addEventListener('pointerdown', cancelOnInteract, { passive: true });
    container.addEventListener('wheel', cancelOnInteract, { passive: true });
    container.addEventListener('touchstart', cancelOnInteract, { passive: true });

    let lastTs = performance.now();
    const step = (ts: number) => {
      const dtSec = Math.min(0.1, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;
      map.setBearing(map.getBearing() + dtSec * 2.5);
      orbitRafRef.current = window.requestAnimationFrame(step);
    };
    orbitRafRef.current = window.requestAnimationFrame(step);

    return () => {
      container.removeEventListener('pointerdown', cancelOnInteract);
      container.removeEventListener('wheel', cancelOnInteract);
      container.removeEventListener('touchstart', cancelOnInteract);
      if (orbitRafRef.current !== null) {
        window.cancelAnimationFrame(orbitRafRef.current);
        orbitRafRef.current = null;
      }
    };
  }, [orbiting]);

  return (
    <>
      <div
        ref={containerRef}
        className="fixed inset-0 z-0 h-full w-full"
        style={{ backgroundColor: '#F6F1E6' }}
      />
      <SkyOverlay ref={skyRef} />
    </>
  );
}
