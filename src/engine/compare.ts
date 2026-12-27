import type {
  ComparisonOutcome,
  CoolingHub,
  ExposureKind,
  HubRoute,
  LngLat,
  LocalPoint,
  ModeWeights,
  PathRun,
  RouteResult,
  RoutingMode,
  SeasonId,
  SunState,
} from '../types/geo';
import { MAX_DETOUR, MODE_WEIGHTS, SNAP_MAX_M, WALK_SPEED } from './constants';
import { HAVERSINE_PER_PROJECTED_M } from './projection';
import { buildAdjacency, computeIrradiance, isHubEligible, type RuntimeGraphEdge, type ZoneRuntime } from './runtime';
import { searchPath, type SearchResult } from './search';
import { nearestNode, type SnapResult } from './snap';
import { getSunState } from './solar';

const HEURISTIC_SLACK = 0.999 * HAVERSINE_PER_PROJECTED_M;
const MAX_PENALTY_HALVINGS = 3;
const MIN_SUN_FOR_PCT = 10;

const SHORTEST_WEIGHTS: ModeWeights = {
  sunPenalty: 0,
  acMultiplier: 1,
  hubMultiplier: 1,
  streakCapsSec: [Infinity],
};

export interface RouteQuery {
  readonly season: SeasonId;
  readonly minutes: number;
  readonly mode: RoutingMode;
  readonly from: LngLat;
  readonly to: LngLat;
}

export interface HubQuery {
  readonly season: SeasonId;
  readonly minutes: number;
  readonly mode: RoutingMode;
  readonly from: LngLat;
}

function straightLine(a: LocalPoint, b: LocalPoint): number {
  const dx = a[0] - b[0];
  const dy = a[1] - b[1];
  return Math.sqrt(dx * dx + dy * dy);
}

function findDirectedEdge(
  adjacency: readonly (readonly RuntimeGraphEdge[])[],
  fromNode: number,
  toNode: number,
): RuntimeGraphEdge {
  const neighbors = adjacency[fromNode]!;
  for (let i = 0; i < neighbors.length; i++) {
    const candidate = neighbors[i]!;
    if (candidate.to === toNode) return candidate;
  }
  throw new Error(`Missing edge from ${fromNode} to ${toNode}`);
}

function sumPhysicalLengthM(
  adjacency: readonly (readonly RuntimeGraphEdge[])[],
  path: readonly number[],
): number {
  let total = 0;
  for (let i = 0; i < path.length - 1; i++) {
    total += findDirectedEdge(adjacency, path[i]!, path[i + 1]!).lengthM;
  }
  return total;
}

function interpolateLngLat(a: LngLat, b: LngLat, frac: number): LngLat {
  if (frac === 0) return a;
  if (frac === 1) return b;
  return [a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac];
}

function sameNodeSequence(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function buildRouteResult(
  runtime: ZoneRuntime,
  adjacency: readonly (readonly RuntimeGraphEdge[])[],
  path: readonly number[],
  sun: SunState,
): RouteResult {
  const { nodes, edges } = runtime.dataset;
  const coords = path.map((id) => nodes[id]!);

  if (path.length <= 1) {
    return {
      nodeIds: path,
      coords,
      runs: [],
      lengthM: 0,
      durationSec: 0,
      sunSec: 0,
      shadeSec: 0,
      acSec: 0,
      longestSunSec: 0,
    };
  }

  const runs: { kind: ExposureKind; lengthM: number; coords: LngLat[] }[] = [];
  let lengthM = 0;
  let sunSec = 0;
  let shadeSec = 0;
  let acSec = 0;
  let streak = 0;
  let longestSunSec = 0;

  for (let i = 0; i < path.length - 1; i++) {
    const u = path[i]!;
    const v = path[i + 1]!;
    const edge = findDirectedEdge(adjacency, u, v);
    const datasetEdge = edges[edge.edgeIndex]!;
    const exposure = edge.exposure;

    longestSunSec = Math.max(longestSunSec, streak + exposure.leadSunSec, exposure.maxSunRunSec);
    streak = exposure.allSun ? streak + exposure.sunSec : exposure.trailSunSec;

    const samples = runtime.exposureCache.getSamples(edge.edgeIndex, edge.forward, sun);
    const n = samples.length;
    const segLen = datasetEdge.lengthM / n;
    const segDt = segLen / WALK_SPEED;
    const fromCoord = nodes[u]!;
    const toCoord = nodes[v]!;

    lengthM += datasetEdge.lengthM;

    for (let s = 0; s < n; s++) {
      let kind: ExposureKind;
      if (datasetEdge.cover === 'indoor-ac') {
        kind = 'ac';
        acSec += segDt;
      } else if (samples[s]) {
        kind = 'sun';
        sunSec += segDt;
      } else {
        kind = 'shade';
        shadeSec += segDt;
      }

      const startPt = interpolateLngLat(fromCoord, toCoord, s / n);
      const endPt = interpolateLngLat(fromCoord, toCoord, (s + 1) / n);
      const lastRun = runs[runs.length - 1];
      if (lastRun && lastRun.kind === kind) {
        lastRun.lengthM += segLen;
        lastRun.coords.push(endPt);
      } else {
        runs.push({ kind, lengthM: segLen, coords: [startPt, endPt] });
      }
    }
  }

  return {
    nodeIds: path,
    coords,
    runs: runs satisfies readonly PathRun[],
    lengthM,
    durationSec: lengthM / WALK_SPEED,
    sunSec,
    shadeSec,
    acSec,
    longestSunSec,
  };
}

/** Nearest node that has at least one edge open at the queried time. */
function snapOpen(
  runtime: ZoneRuntime,
  adjacency: readonly (readonly RuntimeGraphEdge[])[],
  point: LngLat,
): SnapResult | null {
  return nearestNode(
    runtime.localNodes,
    runtime.projection.toLocal(point),
    SNAP_MAX_M,
    (id) => adjacency[id]!.length > 0,
  );
}

/**
 * Compares the shortest open walk against the mode-weighted shade/AC/streak-capped route.
 * Both routes share the exact same open edges.
 */
export function compareRoutes(runtime: ZoneRuntime, query: RouteQuery): ComparisonOutcome {
  const { season, minutes, mode, from, to } = query;
  const sun = getSunState(season, minutes, runtime.dataset.meta.center);
  const irradiance = computeIrradiance(season, sun);
  const adjacency = buildAdjacency(runtime, season, minutes, mode, sun);

  const fromSnap = snapOpen(runtime, adjacency, from);
  const toSnap = snapOpen(runtime, adjacency, to);
  if (!fromSnap || !toSnap) {
    return { ok: false, reason: 'no-path' };
  }
  if (fromSnap.nodeId === toSnap.nodeId) {
    return { ok: false, reason: 'same-point' };
  }

  const goals = new Set<number>([toSnap.nodeId]);
  const goalPoint = runtime.localNodes[toSnap.nodeId]!;

  const shortestResult = searchPath({
    adjacency,
    from: fromSnap.nodeId,
    goals,
    heuristic: (node) => HEURISTIC_SLACK * straightLine(runtime.localNodes[node]!, goalPoint),
    weights: SHORTEST_WEIGHTS,
    irradiance,
    capSec: Infinity,
  });
  if (!shortestResult) {
    return { ok: false, reason: 'no-path' };
  }

  const shortest = buildRouteResult(runtime, adjacency, shortestResult.path, sun);
  const maxLengthM = MAX_DETOUR * shortest.lengthM;
  const baseWeights = MODE_WEIGHTS[mode];
  const coolScale = HEURISTIC_SLACK * baseWeights.acMultiplier * baseWeights.hubMultiplier;
  const coolHeuristic = (node: number): number =>
    coolScale * straightLine(runtime.localNodes[node]!, goalPoint);

  let accepted: SearchResult | null = null;
  let streakCapSec: number | null = null;

  for (const cap of baseWeights.streakCapsSec) {
    const candidate = searchPath({
      adjacency,
      from: fromSnap.nodeId,
      goals,
      heuristic: coolHeuristic,
      weights: baseWeights,
      irradiance,
      capSec: cap,
    });
    if (!candidate) continue;
    let fitting: SearchResult | null = candidate;
    if (sumPhysicalLengthM(adjacency, candidate.path) > maxLengthM) {
      // The cheapest route under this cap is too long. The cap is still feasible if the
      // shortest route under it fits the budget.
      fitting = Number.isFinite(cap)
        ? searchPath({
            adjacency,
            from: fromSnap.nodeId,
            goals,
            heuristic: (node) => HEURISTIC_SLACK * straightLine(runtime.localNodes[node]!, goalPoint),
            weights: SHORTEST_WEIGHTS,
            irradiance,
            capSec: cap,
          })
        : null;
    }
    if (fitting && sumPhysicalLengthM(adjacency, fitting.path) <= maxLengthM) {
      accepted = fitting;
      streakCapSec = Number.isFinite(cap) ? cap : null;
      break;
    }
  }

  if (!accepted) {
    let penalty = baseWeights.sunPenalty;
    for (let attempt = 0; attempt < MAX_PENALTY_HALVINGS; attempt++) {
      penalty *= 0.5;
      const relaxedWeights: ModeWeights = { ...baseWeights, sunPenalty: penalty };
      const candidate = searchPath({
        adjacency,
        from: fromSnap.nodeId,
        goals,
        heuristic: coolHeuristic,
        weights: relaxedWeights,
        irradiance,
        capSec: Infinity,
      });
      if (candidate && sumPhysicalLengthM(adjacency, candidate.path) <= maxLengthM) {
        accepted = candidate;
        streakCapSec = null;
        break;
      }
    }
  }

  const identical =
    accepted === null || sameNodeSequence(shortest.nodeIds, accepted.path);
  const cool =
    accepted === null || identical
      ? shortest
      : buildRouteResult(runtime, adjacency, accepted.path, sun);
  const extraSec = cool.durationSec - shortest.durationSec;
  const sunReductionPct =
    shortest.sunSec < MIN_SUN_FOR_PCT
      ? null
      : Math.round((1 - cool.sunSec / shortest.sunSec) * 100);

  return {
    ok: true,
    value: {
      shortest,
      cool,
      extraSec,
      sunReductionPct,
      identical,
      streakCapSec,
    },
  };
}

/**
 * Routes from a point to the lowest-cost eligible cooling hub using Dijkstra (heuristic = 0).
 */
export function routeToNearestHub(runtime: ZoneRuntime, query: HubQuery): HubRoute | null {
  const { season, minutes, mode, from } = query;
  const sun = getSunState(season, minutes, runtime.dataset.meta.center);
  const irradiance = computeIrradiance(season, sun);
  const adjacency = buildAdjacency(runtime, season, minutes, mode, sun);

  const fromSnap = snapOpen(runtime, adjacency, from);
  if (!fromSnap) return null;

  const goals = new Set<number>();
  const hubByNode = new Map<number, CoolingHub>();
  for (let i = 0; i < runtime.hubs.length; i++) {
    const hub = runtime.hubs[i]!;
    if (!isHubEligible(hub, season, minutes, mode)) continue;
    const hubSnap = snapOpen(runtime, adjacency, hub.location);
    if (!hubSnap) continue;
    const nodeId = hubSnap.nodeId;
    goals.add(nodeId);
    const existing = hubByNode.get(nodeId);
    if (!existing || (mode === 'rider' && hub.access === 'riders' && existing.access !== 'riders')) {
      hubByNode.set(nodeId, hub);
    }
  }
  if (goals.size === 0) return null;

  const result = searchPath({
    adjacency,
    from: fromSnap.nodeId,
    goals,
    heuristic: () => 0,
    weights: MODE_WEIGHTS[mode],
    irradiance,
    capSec: Infinity,
  });
  if (!result) return null;

  const destNode = result.path[result.path.length - 1]!;
  const hub = hubByNode.get(destNode);
  if (!hub) return null;

  return {
    hub,
    route: buildRouteResult(runtime, adjacency, result.path, sun),
  };
}
