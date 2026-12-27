/**
 * Verified reference for the hard parts of the engine. Port into src/engine/ (split by file,
 * change the import path). Do not change the logic without re-running the brute-force test.
 */
import type { EdgeExposure, LocalPoint, ModeWeights, SunPosition } from '../../../../src/types/geo';

export const WALK_SPEED = 1.35;
export const MIN_ALTITUDE_DEG = 5;
export const SHADOW_CAP_M = 500;
const RAD = Math.PI / 180;

export interface Footprint { ring: readonly LocalPoint[]; heightM: number }

/** Ground displacement of a roof point. Points away from the sun. */
export function shadowOffset(heightM: number, sun: SunPosition): LocalPoint {
  const length = Math.min(heightM / Math.tan(Math.max(sun.altitudeDeg, MIN_ALTITUDE_DEG) * RAD), SHADOW_CAP_M);
  return [-Math.sin(sun.azimuthDeg * RAD) * length, -Math.cos(sun.azimuthDeg * RAD) * length];
}

function cross(o: LocalPoint, a: LocalPoint, b: LocalPoint): number {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

export function pointInRing(p: LocalPoint, ring: readonly LocalPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!;
    const [xj, yj] = ring[j]!;
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function segmentsCross(a: LocalPoint, b: LocalPoint, c: LocalPoint, d: LocalPoint): boolean {
  return cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;
}

/** Exact for any flat-roofed footprint: walk from p toward the sun and see whether a wall is in the way. */
export function isShadedBy(p: LocalPoint, sun: SunPosition, b: Footprint): boolean {
  if (pointInRing(p, b.ring)) return true;
  const [dx, dy] = shadowOffset(b.heightM, sun);
  const q: LocalPoint = [p[0] - dx, p[1] - dy];
  return b.ring.some((c, i) => segmentsCross(p, q, c, b.ring[(i + 1) % b.ring.length]!));
}

/** Andrew's monotone chain, counter-clockwise. Used to DRAW shadows only, never to route. */
export function convexHull(points: readonly LocalPoint[]): LocalPoint[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (source: readonly LocalPoint[]): LocalPoint[] => {
    const out: LocalPoint[] = [];
    for (const p of source) {
      while (out.length > 1 && cross(out[out.length - 2]!, out[out.length - 1]!, p) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...half(sorted), ...half([...sorted].reverse())];
}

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

export interface GraphEdge { to: number; lengthM: number; ac: boolean; nearHub: boolean; exposure: EdgeExposure }

export function edgeCost(e: GraphEdge, w: ModeWeights, irradiance: number): number {
  const sunFraction = e.exposure.sunSec / (e.lengthM / WALK_SPEED);
  return e.lengthM * (1 + w.sunPenalty * irradiance * sunFraction) * (e.ac ? w.acMultiplier : 1) * (e.nearHub ? w.hubMultiplier : 1);
}

interface Label { node: number; g: number; f: number; streak: number; longest: number; prev: Label | null }

class MinHeap {
  private items: Label[] = [];
  get size(): number { return this.items.length; }
  push(x: Label): void {
    const a = this.items;
    a.push(x);
    let i = a.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (a[parent]!.f <= x.f) break;
      a[i] = a[parent]!;
      i = parent;
    }
    a[i] = x;
  }
  pop(): Label | undefined {
    const a = this.items;
    const top = a[0];
    const last = a.pop();
    if (!a.length || !last) return top;
    let i = 0;
    for (;;) {
      let child = 2 * i + 1;
      if (child >= a.length) break;
      if (child + 1 < a.length && a[child + 1]!.f < a[child]!.f) child++;
      if (last.f <= a[child]!.f) break;
      a[i] = a[child]!;
      i = child;
    }
    a[i] = last;
    return top;
  }
}

function onPath(label: Label | null, node: number): boolean {
  for (; label; label = label.prev) if (label.node === node) return true;
  return false;
}

export interface SearchInput {
  adjacency: readonly (readonly GraphEdge[])[];
  from: number;
  goals: ReadonlySet<number>;
  /** Must never overestimate. Point to point: straightLine * acMultiplier * hubMultiplier. Multiple goals: 0. */
  heuristic: (node: number) => number;
  weights: ModeWeights;
  irradiance: number;
  capSec: number;
}

/** A* over (node, unbroken-sun-seconds) labels with Pareto dominance. Loop-free. */
export function searchPath(input: SearchInput): { path: number[]; cost: number; longestSunSec: number } | null {
  const { adjacency, from, goals, heuristic, weights, irradiance, capSec } = input;
  const settled: { g: number; streak: number }[][] = adjacency.map(() => []);
  const open = new MinHeap();
  open.push({ node: from, g: 0, f: heuristic(from), streak: 0, longest: 0, prev: null });
  while (open.size) {
    const cur = open.pop()!;
    // With no cap the streak cannot affect feasibility, so ignore it: plain A*.
    const key = capSec === Infinity ? 0 : cur.streak;
    if (settled[cur.node]!.some((s) => s.g <= cur.g && s.streak <= key)) continue;
    settled[cur.node]!.push({ g: cur.g, streak: key });
    if (goals.has(cur.node)) {
      const path: number[] = [];
      for (let l: Label | null = cur; l; l = l.prev) path.push(l.node);
      return { path: path.reverse(), cost: cur.g, longestSunSec: cur.longest };
    }
    for (const e of adjacency[cur.node]!) {
      const x = e.exposure;
      const longest = Math.max(cur.longest, cur.streak + x.leadSunSec, x.maxSunRunSec);
      if (longest > capSec + 1e-9 || onPath(cur, e.to)) continue;
      const g = cur.g + edgeCost(e, weights, irradiance);
      const streak = x.allSun ? cur.streak + x.sunSec : x.trailSunSec;
      open.push({ node: e.to, g, f: g + heuristic(e.to), streak, longest, prev: cur });
    }
  }
  return null;
}
