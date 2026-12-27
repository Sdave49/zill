import type { EdgeExposure, ModeWeights } from '../types/geo';
import { WALK_SPEED } from './constants';

export interface GraphEdge {
  to: number;
  lengthM: number;
  ac: boolean;
  nearHub: boolean;
  exposure: EdgeExposure;
}

export function edgeCost(e: GraphEdge, w: ModeWeights, irradiance: number): number {
  const sunFraction = e.exposure.sunSec / (e.lengthM / WALK_SPEED);
  return (
    e.lengthM *
    (1 + w.sunPenalty * irradiance * sunFraction) *
    (e.ac ? w.acMultiplier : 1) *
    (e.nearHub ? w.hubMultiplier : 1)
  );
}

interface Label {
  node: number;
  g: number;
  f: number;
  streak: number;
  longest: number;
  prev: Label | null;
}

class MinHeap {
  private items: Label[] = [];
  get size(): number {
    return this.items.length;
  }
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

export interface SearchResult {
  path: number[];
  cost: number;
  longestSunSec: number;
}

/** A* over (node, unbroken-sun-seconds) labels with Pareto dominance. Loop-free. */
export function searchPath(input: SearchInput): SearchResult | null {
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
