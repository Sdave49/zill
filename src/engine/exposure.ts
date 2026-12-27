import type { EdgeExposure, LocalPoint, SunState, WalkEdge } from '../types/geo';
import { SAMPLE_STEP_M, WALK_SPEED } from './constants';
import type { BuildingIndex } from './spatialIndex';

const MAX_CACHE_KEYS = 24;

export const ZERO_EXPOSURE: EdgeExposure = {
  sunSec: 0,
  leadSunSec: 0,
  trailSunSec: 0,
  maxSunRunSec: 0,
  allSun: false,
};

/** sunny[i] describes sample i in the direction of travel. */
export function summariseSamples(lengthM: number, sunny: readonly boolean[]): EdgeExposure {
  const dt = lengthM / sunny.length / WALK_SPEED;
  let sunSec = 0;
  let run = 0;
  let maxSunRunSec = 0;
  let leadSunSec = 0;
  let allSun = true;
  for (const isSun of sunny) {
    if (isSun) {
      sunSec += dt;
      run += dt;
      if (allSun) leadSunSec += dt;
      maxSunRunSec = Math.max(maxSunRunSec, run);
    } else {
      run = 0;
      allSun = false;
    }
  }
  return { sunSec, leadSunSec, trailSunSec: run, maxSunRunSec, allSun };
}

interface CachedEdge {
  /** null means every sample is not sunny (indoor-ac, covered, or night). */
  readonly sunnyForward: readonly boolean[] | null;
  readonly forward: EdgeExposure;
  readonly reverse: EdgeExposure;
}

export interface ExposureCache {
  readonly keyCount: () => number;
  getExposure: (edgeIndex: number, forward: boolean, sun: SunState) => EdgeExposure;
  getSamples: (edgeIndex: number, forward: boolean, sun: SunState) => readonly boolean[];
}

function edgeSampleCount(lengthM: number): number {
  return Math.max(1, Math.ceil(lengthM / SAMPLE_STEP_M));
}

function cacheKey(sun: SunState): string {
  return `${sun.season}|${sun.minutes}`;
}

/**
 * Lazily computes and caches edge direct-sun exposure per `season|minutes` key,
 * keeping the 24 most recently used keys.
 */
export function createExposureCache(
  localNodes: readonly LocalPoint[],
  edges: readonly WalkEdge[],
  buildingIndex: BuildingIndex,
): ExposureCache {
  const buckets = new Map<string, Map<number, CachedEdge>>();

  const getBucket = (sun: SunState): Map<number, CachedEdge> => {
    const key = cacheKey(sun);
    const existing = buckets.get(key);
    if (existing) {
      buckets.delete(key);
      buckets.set(key, existing);
      return existing;
    }
    const created = new Map<number, CachedEdge>();
    buckets.set(key, created);
    if (buckets.size > MAX_CACHE_KEYS) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey !== undefined) buckets.delete(oldestKey);
    }
    return created;
  };

  const computeEdge = (edgeIndex: number, sun: SunState, bucket: Map<number, CachedEdge>): CachedEdge => {
    const cached = bucket.get(edgeIndex);
    if (cached) return cached;

    const edge = edges[edgeIndex]!;
    let entry: CachedEdge;
    if (edge.cover !== 'open' || !sun.isDay) {
      entry = { sunnyForward: null, forward: ZERO_EXPOSURE, reverse: ZERO_EXPOSURE };
    } else {
      const n = edgeSampleCount(edge.lengthM);
      const [ax, ay] = localNodes[edge.a]!;
      const [bx, by] = localNodes[edge.b]!;
      const dx = bx - ax;
      const dy = by - ay;
      const sunnyForward: boolean[] = new Array<boolean>(n);
      for (let i = 0; i < n; i++) {
        const frac = (i + 0.5) / n;
        const p: LocalPoint = [ax + dx * frac, ay + dy * frac];
        sunnyForward[i] = !buildingIndex.isShaded(p, sun);
      }
      const forward = summariseSamples(edge.lengthM, sunnyForward);
      const reverse =
        n === 1 ? forward : summariseSamples(edge.lengthM, [...sunnyForward].reverse());
      entry = { sunnyForward, forward, reverse };
    }

    bucket.set(edgeIndex, entry);
    return entry;
  };

  return {
    keyCount: () => buckets.size,
    getExposure(edgeIndex: number, forward: boolean, sun: SunState): EdgeExposure {
      const entry = computeEdge(edgeIndex, sun, getBucket(sun));
      return forward ? entry.forward : entry.reverse;
    },
    getSamples(edgeIndex: number, forward: boolean, sun: SunState): readonly boolean[] {
      const entry = computeEdge(edgeIndex, sun, getBucket(sun));
      if (entry.sunnyForward === null) {
        return new Array<boolean>(edgeSampleCount(edges[edgeIndex]!.lengthM)).fill(false);
      }
      return forward ? entry.sunnyForward : [...entry.sunnyForward].reverse();
    },
  };
}
