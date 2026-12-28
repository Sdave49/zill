import type { Building, EdgeExposure, LngLat, LocalPoint } from '../../types/geo';
import type { RuntimeGraphEdge, ZoneRuntime } from '../runtime';
import { nearestNode } from '../snap';
import { ReachMinHeap } from './heap';
import {
  DEFAULT_CAP_SEC,
  DEST_SNAP_MAX_M,
  MAX_WALK_DIST_M,
  type Destination,
  type DestinationCategory,
  type ReachLabel,
  type ReachOptions,
  type ReachResult,
  type WitnessPath,
} from './types';

const CAP_EPSILON = 1e-9;

/**
 * Resolves starting graph nodes from hubs with kind 'metro-station'.
 *
 * Limitation: public/data/hubs.json holds station centre points, not surveyed pedestrian
 * entrances, so snapping places each source at the nearest graph node to that point.
 */
export function resolveStationSources(runtime: ZoneRuntime): number[] {
  const seen = new Set<number>();
  const sources: number[] = [];
  for (let i = 0; i < runtime.hubs.length; i++) {
    const hub = runtime.hubs[i]!;
    if (hub.kind !== 'metro-station') continue;
    const snap = nearestNode(runtime.localNodes, runtime.localHubs[i]!);
    if (snap === null) continue;
    if (seen.has(snap.nodeId)) continue;
    seen.add(snap.nodeId);
    sources.push(snap.nodeId);
  }
  return sources;
}

/**
 * Computes the ring-vertex mean of a building in local metres.
 * Building.ring does not repeat its closing vertex (src/types/geo.ts).
 */
export function buildingCentroidLocal(runtime: ZoneRuntime, building: Building): LocalPoint {
  let sumX = 0;
  let sumY = 0;
  const ring = building.ring;
  for (let i = 0; i < ring.length; i++) {
    const [x, y] = runtime.projection.toLocal(ring[i]!);
    sumX += x;
    sumY += y;
  }
  const n = ring.length;
  return [sumX / n, sumY / n];
}

/**
 * Snaps every building's ring-vertex mean to the nearest walking-graph node within 60 m.
 * Counts buildings, not unique nodes. Buildings beyond 60 m are kept with nodeId = null
 * ("notCounted"). The snap leg is excluded from the 810 m walking budget.
 */
export function resolveDestinations(
  runtime: ZoneRuntime,
  maxSnapM: number = DEST_SNAP_MAX_M,
): Destination[] {
  const buildings = runtime.dataset.buildings;
  const out: Destination[] = new Array<Destination>(buildings.length);
  for (let i = 0; i < buildings.length; i++) {
    const building = buildings[i]!;
    const centroid = buildingCentroidLocal(runtime, building);
    const snap = nearestNode(runtime.localNodes, centroid, maxSnapM);
    out[i] = {
      buildingId: building.id,
      nodeId: snap === null ? null : snap.nodeId,
      snapDistM: snap === null ? null : snap.distM,
    };
  }
  return out;
}

function inParentChain(label: ReachLabel | null, node: number): boolean {
  for (let cur = label; cur !== null; cur = cur.parent) {
    if (cur.node === node) return true;
  }
  return false;
}

export interface SearchReachInput {
  readonly adjacency: readonly (readonly RuntimeGraphEdge[])[];
  readonly sources: readonly number[];
  readonly destinations: readonly Destination[];
  readonly capSec: number;
  readonly allowRevisit: boolean;
  readonly canopies?: ReadonlySet<number>;
  /** Optional pre-resolved exposures keyed by edgeIndex * 2 + (forward ? 0 : 1). */
  readonly exposures?: readonly EdgeExposure[];
}

/**
 * Pure label-setting search from one or more source nodes within MAX_WALK_DIST_M (810 m).
 *
 * Uses one Float64Array bestStreak per node (accepting a popped label only when its streak is
 * strictly lower than bestStreak[node]).
 *
 * Conservative heuristic note: when allowRevisit is false (the default), combining the
 * parent-chain loop check with single-scalar node dominance can miss a valid walk whose
 * shorter-distance prefix blocked a later node. It is a fast conservative heuristic, not
 * an exact constrained shortest-path search.
 */
export function searchReach(input: SearchReachInput): ReachResult {
  const { adjacency, sources, destinations, capSec, allowRevisit, canopies, exposures } = input;
  const nodeCount = adjacency.length;
  const bestStreak = new Float64Array(nodeCount);
  bestStreak.fill(Infinity);
  const acceptedLabel: (ReachLabel | null)[] = new Array<ReachLabel | null>(nodeCount).fill(null);
  const heap = new ReachMinHeap();
  const isUncapped = capSec === Infinity;

  for (let i = 0; i < sources.length; i++) {
    const node = sources[i]!;
    if (node < 0 || node >= nodeCount) continue;
    heap.push({ node, distM: 0, streakSec: 0, parent: null });
  }

  let reachedNodeCount = 0;

  while (heap.size > 0) {
    const cur = heap.pop()!;
    if (cur.streakSec >= bestStreak[cur.node]!) continue;
    if (bestStreak[cur.node] === Infinity) {
      reachedNodeCount++;
    }
    bestStreak[cur.node] = cur.streakSec;
    acceptedLabel[cur.node] = cur;

    const edges = adjacency[cur.node]!;
    for (let i = 0; i < edges.length; i++) {
      const edge = edges[i]!;
      const nextDistM = cur.distM + edge.lengthM;
      if (nextDistM > MAX_WALK_DIST_M) continue;
      if (!allowRevisit && inParentChain(cur, edge.to)) continue;

      let nextStreak: number;
      if (isUncapped) {
        // Streak cannot violate an infinite cap, so keeping streak at 0 yields exact Dijkstra.
        nextStreak = 0;
      } else if (canopies !== undefined && canopies.has(edge.edgeIndex)) {
        // A canopied edge is fully shaded: next streak resets to 0.
        nextStreak = 0;
      } else {
        const exp =
          exposures !== undefined
            ? exposures[edge.edgeIndex * 2 + (edge.forward ? 0 : 1)]!
            : edge.exposure;
        const maxRun = Math.max(cur.streakSec + exp.leadSunSec, exp.maxSunRunSec);
        if (maxRun > capSec + CAP_EPSILON) continue;
        nextStreak = exp.allSun ? cur.streakSec + exp.sunSec : exp.trailSunSec;
      }

      if (nextStreak >= bestStreak[edge.to]!) continue;
      heap.push({
        node: edge.to,
        distM: nextDistM,
        streakSec: nextStreak,
        parent: cur,
      });
    }
  }

  const reachableIds: string[] = [];
  let notCountedCount = 0;
  let tooFarCount = 0;
  for (let i = 0; i < destinations.length; i++) {
    const dest = destinations[i]!;
    if (dest.nodeId === null) {
      notCountedCount++;
      continue;
    }
    if (bestStreak[dest.nodeId]! < Infinity) {
      reachableIds.push(dest.buildingId);
    } else {
      tooFarCount++;
    }
  }

  return {
    sources,
    capSec,
    allowRevisit,
    bestStreak,
    acceptedLabel,
    reachedNodeCount,
    destinations,
    reachableIds,
    reachableCount: reachableIds.length,
    notCountedCount,
    tooFarCount,
    totalDestinations: destinations.length,
  };
}

/**
 * Computes sun-capped (or uncapped) metro-station reachability for a ZoneRuntime.
 * Adjacency is always built with mode 'commuter'.
 */
export function computeReach(runtime: ZoneRuntime, options: ReachOptions): ReachResult {
  const capSec = options.capSec ?? DEFAULT_CAP_SEC;
  const allowRevisit = options.allowRevisit ?? false;
  const adjacency = runtime.buildAdjacency(options.season, options.minutes, 'commuter');
  const sources = options.sources ?? resolveStationSources(runtime);
  const destinations = options.destinations ?? resolveDestinations(runtime);

  return searchReach({
    adjacency,
    sources,
    destinations,
    capSec,
    allowRevisit,
    canopies: options.canopies,
  });
}

/**
 * Categorises a building across no-cap reach, capped baseline reach, and post-canopy reach.
 */
export function classifyDestination(
  dest: Destination,
  noCap: ReachResult,
  baseline: ReachResult,
  afterCanopies: ReachResult,
): DestinationCategory {
  if (dest.nodeId === null) return 'notCounted';
  if (noCap.bestStreak[dest.nodeId] === Infinity) return 'tooFar';
  if (baseline.bestStreak[dest.nodeId]! < Infinity) return 'reachable';
  if (afterCanopies.bestStreak[dest.nodeId]! < Infinity) return 'reconnected';
  return 'lostToSun';
}

/**
 * Builds category map for every destination.
 */
export function classifyAllDestinations(
  noCap: ReachResult,
  baseline: ReachResult,
  afterCanopies: ReachResult,
): Record<string, DestinationCategory> {
  const categories: Record<string, DestinationCategory> = {};
  for (let i = 0; i < noCap.destinations.length; i++) {
    const dest = noCap.destinations[i]!;
    categories[dest.buildingId] = classifyDestination(dest, noCap, baseline, afterCanopies);
  }
  return categories;
}

/**
 * Reconstructs the witness node-ID path, coordinates, distance, and longest unbroken sun run
 * for a destination from a computed ReachResult. Returns null when unreachable or unsnapped.
 */
export function buildWitnessPath(
  reach: ReachResult,
  buildingId: string,
  adjacency: readonly (readonly RuntimeGraphEdge[])[],
  nodes: readonly LngLat[],
  canopies?: ReadonlySet<number>,
): WitnessPath | null {
  const dest = reach.destinations.find((d) => d.buildingId === buildingId);
  if (!dest || dest.nodeId === null) return null;
  const label = reach.acceptedLabel[dest.nodeId];
  if (!label) return null;

  const nodeIds: number[] = [];
  for (let cur: ReachLabel | null = label; cur !== null; cur = cur.parent) {
    nodeIds.push(cur.node);
  }
  nodeIds.reverse();

  let streak = 0;
  let longestSunSec = 0;
  for (let i = 1; i < nodeIds.length; i++) {
    const from = nodeIds[i - 1]!;
    const to = nodeIds[i]!;
    const edge = adjacency[from]!.find((e) => e.to === to);
    if (!edge) continue;
    if (canopies !== undefined && canopies.has(edge.edgeIndex)) {
      streak = 0;
      continue;
    }
    const exp = edge.exposure;
    const run = Math.max(streak + exp.leadSunSec, exp.maxSunRunSec);
    if (run > longestSunSec) longestSunSec = run;
    streak = exp.allSun ? streak + exp.sunSec : exp.trailSunSec;
  }

  return {
    nodeIds,
    coords: nodeIds.map((id) => nodes[id]!),
    distM: label.distM,
    longestSunSec,
  };
}
