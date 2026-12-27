import type {
  CoolingHub,
  EdgeExposure,
  LocalPoint,
  RoutingMode,
  SeasonId,
  SunState,
  ZoneDataset,
} from '../types/geo';
import { HUB_NEAR_M, SEASONS, SNAP_MAX_M } from './constants';
import { createExposureCache, type ExposureCache } from './exposure';
import { isInSeason, isOpen } from './hours';
import { createProjection, type Projection } from './projection';
import type { GraphEdge } from './search';
import type { Footprint } from './shadow';
import { nearestNode } from './snap';
import { getSunState } from './solar';
import { createBuildingIndex, type BuildingIndex } from './spatialIndex';

const RAD = Math.PI / 180;

export interface RuntimeGraphEdge extends GraphEdge {
  readonly edgeIndex: number;
  readonly forward: boolean;
}

export interface ZoneRuntime {
  readonly dataset: ZoneDataset;
  readonly projection: Projection;
  readonly localNodes: readonly LocalPoint[];
  readonly buildingIndex: BuildingIndex;
  readonly exposureCache: ExposureCache;
  readonly hubs: readonly CoolingHub[];
  readonly localHubs: readonly LocalPoint[];
  readonly hubNodeIds: readonly (number | null)[];
  readonly edgeNearHubs: readonly (readonly number[])[];
  buildAdjacency: (
    season: SeasonId,
    minutes: number,
    mode: RoutingMode,
    sun?: SunState,
  ) => readonly (readonly RuntimeGraphEdge[])[];
}

export function isHubEligible(
  hub: CoolingHub,
  season: SeasonId,
  minutes: number,
  mode: RoutingMode,
): boolean {
  if (hub.access === 'riders' && mode !== 'rider') return false;
  if (!isInSeason(hub.seasonalMonths, season)) return false;
  return isOpen(hub.hours, minutes);
}

export function computeIrradiance(season: SeasonId, sun: SunState): number {
  if (!sun.isDay) return 0;
  return SEASONS[season].heatScale * (0.35 + 0.65 * Math.sin(sun.altitudeDeg * RAD));
}

function makeLazyEdge(
  to: number,
  lengthM: number,
  ac: boolean,
  nearHub: boolean,
  edgeIndex: number,
  forward: boolean,
  exposureCache: ExposureCache,
  sun: SunState,
): RuntimeGraphEdge {
  let cached: EdgeExposure | undefined;
  return {
    to,
    lengthM,
    ac,
    nearHub,
    edgeIndex,
    forward,
    get exposure(): EdgeExposure {
      if (cached === undefined) {
        cached = exposureCache.getExposure(edgeIndex, forward, sun);
      }
      return cached;
    },
  };
}

/**
 * Builds the directed adjacency list for a zone at a specific season, time, and mode.
 * Closed edges are omitted; exposure is computed lazily when edges are touched.
 */
export function buildAdjacency(
  runtime: ZoneRuntime,
  season: SeasonId,
  minutes: number,
  mode: RoutingMode,
  sun?: SunState,
): readonly (readonly RuntimeGraphEdge[])[] {
  const { dataset, exposureCache, hubs, edgeNearHubs } = runtime;
  const sunState = sun ?? getSunState(season, minutes, dataset.meta.center);
  const hubEligible = hubs.map((hub) => isHubEligible(hub, season, minutes, mode));

  const adj: RuntimeGraphEdge[][] = Array.from({ length: dataset.nodes.length }, () => []);
  for (let i = 0; i < dataset.edges.length; i++) {
    const edge = dataset.edges[i]!;
    if (edge.hours !== null && !isOpen(edge.hours, minutes)) continue;

    const ac = edge.cover === 'indoor-ac';
    const nearIndices = edgeNearHubs[i]!;
    let nearHub = false;
    for (let j = 0; j < nearIndices.length; j++) {
      if (hubEligible[nearIndices[j]!]) {
        nearHub = true;
        break;
      }
    }

    adj[edge.a]!.push(makeLazyEdge(edge.b, edge.lengthM, ac, nearHub, i, true, exposureCache, sunState));
    adj[edge.b]!.push(makeLazyEdge(edge.a, edge.lengthM, ac, nearHub, i, false, exposureCache, sunState));
  }
  return adj;
}

/**
 * Prepares projected geometry, RBush footprint index, lazy exposure cache, and hub lookups once per zone.
 */
export function createRuntime(dataset: ZoneDataset, hubs: readonly CoolingHub[]): ZoneRuntime {
  const projection = createProjection(dataset.meta.center);
  const localNodes = dataset.nodes.map((coord) => projection.toLocal(coord));
  const footprints: Footprint[] = dataset.buildings.map((building) => ({
    ring: building.ring.map((coord) => projection.toLocal(coord)),
    heightM: building.heightM,
  }));
  const buildingIndex = createBuildingIndex(footprints);
  const exposureCache = createExposureCache(localNodes, dataset.edges, buildingIndex);

  const zoneHubs = hubs.filter((hub) => hub.zone === dataset.meta.id);
  const localHubs = zoneHubs.map((hub) => projection.toLocal(hub.location));
  const hubNodeIds = localHubs.map((point) => {
    const snapped = nearestNode(localNodes, point, SNAP_MAX_M);
    return snapped ? snapped.nodeId : null;
  });

  const hubNearSq = HUB_NEAR_M * HUB_NEAR_M;
  const edgeNearHubs: number[][] = dataset.edges.map((edge) => {
    const [ax, ay] = localNodes[edge.a]!;
    const [bx, by] = localNodes[edge.b]!;
    const mx = (ax + bx) * 0.5;
    const my = (ay + by) * 0.5;
    const near: number[] = [];
    for (let h = 0; h < localHubs.length; h++) {
      const [hx, hy] = localHubs[h]!;
      const dx = mx - hx;
      const dy = my - hy;
      if (dx * dx + dy * dy <= hubNearSq) near.push(h);
    }
    return near;
  });

  const runtime: ZoneRuntime = {
    dataset,
    projection,
    localNodes,
    buildingIndex,
    exposureCache,
    hubs: zoneHubs,
    localHubs,
    hubNodeIds,
    edgeNearHubs,
    buildAdjacency(
      season: SeasonId,
      minutes: number,
      mode: RoutingMode,
      sun?: SunState,
    ): readonly (readonly RuntimeGraphEdge[])[] {
      return buildAdjacency(runtime, season, minutes, mode, sun);
    },
  };

  return runtime;
}
