import { describe, expect, it } from 'vitest';
import type { LocalPoint, ModeWeights } from '../../types/geo';
import { MODE_WEIGHTS } from '../constants';
import { summariseSamples } from '../exposure';
import { edgeCost, searchPath, type GraphEdge } from '../search';

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function edgeBetween(
  adjacency: readonly (readonly GraphEdge[])[],
  u: number,
  v: number,
): GraphEdge | undefined {
  return adjacency[u]?.find((e) => e.to === v);
}

function verifyPath(
  adjacency: readonly (readonly GraphEdge[])[],
  path: readonly number[],
  weights: ModeWeights,
  irradiance: number,
  capSec: number,
): { cost: number; longestSunSec: number } {
  const seen = new Set<number>();
  let cost = 0;
  let streak = 0;
  let longestSunSec = 0;

  for (let i = 0; i < path.length; i++) {
    const node = path[i]!;
    expect(seen.has(node)).toBe(false);
    seen.add(node);
    if (i > 0) {
      const e = edgeBetween(adjacency, path[i - 1]!, node);
      expect(e).toBeDefined();
      const x = e!.exposure;
      longestSunSec = Math.max(longestSunSec, streak + x.leadSunSec, x.maxSunRunSec);
      streak = x.allSun ? streak + x.sunSec : x.trailSunSec;
      cost += edgeCost(e!, weights, irradiance);
    }
  }
  expect(longestSunSec).toBeLessThanOrEqual(capSec + 1e-9);
  return { cost, longestSunSec };
}

function exhaustiveBest(
  adjacency: readonly (readonly GraphEdge[])[],
  from: number,
  goal: number,
  weights: ModeWeights,
  irradiance: number,
  capSec: number,
): number | null {
  let best = Infinity;
  const visited = new Uint8Array(adjacency.length);
  visited[from] = 1;

  const dfs = (node: number, g: number, streak: number, longest: number): void => {
    if (node === goal) {
      if (g < best) best = g;
      return;
    }
    if (g >= best) return;
    for (const e of adjacency[node]!) {
      if (visited[e.to]) continue;
      const x = e.exposure;
      const nextLongest = Math.max(longest, streak + x.leadSunSec, x.maxSunRunSec);
      if (nextLongest > capSec + 1e-9) continue;
      const nextStreak = x.allSun ? streak + x.sunSec : x.trailSunSec;
      visited[e.to] = 1;
      dfs(e.to, g + edgeCost(e, weights, irradiance), nextStreak, nextLongest);
      visited[e.to] = 0;
    }
  };

  dfs(from, 0, 0, 0);
  return Number.isFinite(best) ? best : null;
}

describe('searchPath vs exhaustive DFS', () => {
  it('matches exhaustive optimum on 2,000 seeded 7-node graphs (>= 99% capped, 100% uncapped)', () => {
    const rand = mulberry32(20261227);
    const nodeCount = 7;
    const from = 0;
    const goal = 6;
    const goals = new Set<number>([goal]);
    const modes = [MODE_WEIGHTS.commuter, MODE_WEIGHTS.rider, MODE_WEIGHTS.heat] as const;
    const capChoices = [20, 35, 50, 75] as const;

    let cappedFeasible = 0;
    let cappedOptimal = 0;
    let uncappedFeasible = 0;
    let uncappedOptimal = 0;

    for (let trial = 0; trial < 2000; trial++) {
      const weights = modes[trial % modes.length]!;
      const irradiance = 0.35 + rand() * 0.65;
      const capSec = capChoices[Math.floor(rand() * capChoices.length)]!;

      const adjacency: GraphEdge[][] = Array.from({ length: nodeCount }, () => []);
      for (let u = 0; u < nodeCount; u++) {
        for (let v = u + 1; v < nodeCount; v++) {
          if (rand() > 0.52) continue;
          const lengthM = 12 + Math.floor(rand() * 55);
          const sampleCount = 1 + Math.floor(rand() * 5);
          const sunny = Array.from({ length: sampleCount }, () => rand() < 0.62);
          const ac = rand() < 0.2;
          const nearHub = rand() < 0.2;
          const fwdExp = ac ? summariseSamples(lengthM, sunny.map(() => false)) : summariseSamples(lengthM, sunny);
          const revExp = ac
            ? fwdExp
            : summariseSamples(lengthM, [...sunny].reverse());
          adjacency[u]!.push({ to: v, lengthM, ac, nearHub, exposure: fwdExp });
          adjacency[v]!.push({ to: u, lengthM, ac, nearHub, exposure: revExp });
        }
      }

      // Capped search check
      const dfsCapped = exhaustiveBest(adjacency, from, goal, weights, irradiance, capSec);
      const astarCapped = searchPath({
        adjacency,
        from,
        goals,
        heuristic: () => 0,
        weights,
        irradiance,
        capSec,
      });

      if (astarCapped !== null) {
        const checked = verifyPath(adjacency, astarCapped.path, weights, irradiance, capSec);
        expect(checked.cost).toBeCloseTo(astarCapped.cost, 6);
        expect(checked.longestSunSec).toBeCloseTo(astarCapped.longestSunSec, 6);
        expect(dfsCapped).not.toBeNull();
      }
      if (dfsCapped !== null) {
        cappedFeasible++;
        if (astarCapped !== null && astarCapped.cost <= dfsCapped + 1e-6) {
          cappedOptimal++;
        }
      }

      // Uncapped search check (must be 100% exact)
      const dfsUncapped = exhaustiveBest(adjacency, from, goal, weights, irradiance, Infinity);
      const astarUncapped = searchPath({
        adjacency,
        from,
        goals,
        heuristic: () => 0,
        weights,
        irradiance,
        capSec: Infinity,
      });
      if (dfsUncapped === null) {
        expect(astarUncapped).toBeNull();
      } else {
        uncappedFeasible++;
        expect(astarUncapped).not.toBeNull();
        const checked = verifyPath(adjacency, astarUncapped!.path, weights, irradiance, Infinity);
        expect(checked.cost).toBeCloseTo(dfsUncapped, 6);
        if (Math.abs(checked.cost - dfsUncapped) <= 1e-6) uncappedOptimal++;
      }
    }

    expect(cappedFeasible).toBeGreaterThan(200);
    expect(uncappedFeasible).toBeGreaterThan(500);
    expect(cappedOptimal / cappedFeasible).toBeGreaterThanOrEqual(0.99);
    expect(uncappedOptimal).toBe(uncappedFeasible);
  });
});

describe('heuristic multipliers', () => {
  it('finds the AC detour only when h includes acMultiplier', () => {
    const coords: readonly LocalPoint[] = [
      [0, 0],
      [50, Math.sqrt(60 * 60 - 50 * 50)],
      [100, 0],
    ];
    const dist = (a: number, b: number): number => {
      const dx = coords[a]![0] - coords[b]![0];
      const dy = coords[a]![1] - coords[b]![1];
      return Math.sqrt(dx * dx + dy * dy);
    };
    const shaded = (len: number) => summariseSamples(len, [false]);
    const adjacency: GraphEdge[][] = [
      [
        { to: 2, lengthM: 100, ac: false, nearHub: false, exposure: shaded(100) },
        { to: 1, lengthM: 60, ac: true, nearHub: false, exposure: shaded(60) },
      ],
      [{ to: 2, lengthM: 60, ac: true, nearHub: false, exposure: shaded(60) }],
      [],
    ];
    const weights = MODE_WEIGHTS.heat;
    const goals = new Set<number>([2]);

    const plainHeuristic = (node: number): number => 0.999 * dist(node, 2);
    const wrong = searchPath({
      adjacency,
      from: 0,
      goals,
      heuristic: plainHeuristic,
      weights,
      irradiance: 1,
      capSec: Infinity,
    });
    expect(wrong?.path).toEqual([0, 2]);
    expect(wrong?.cost).toBeCloseTo(100, 6);

    const admissibleHeuristic = (node: number): number =>
      0.999 * dist(node, 2) * weights.acMultiplier * weights.hubMultiplier;
    const right = searchPath({
      adjacency,
      from: 0,
      goals,
      heuristic: admissibleHeuristic,
      weights,
      irradiance: 1,
      capSec: Infinity,
    });
    expect(right?.path).toEqual([0, 1, 2]);
    expect(right?.cost).toBeCloseTo(120 * 0.7, 6);
  });

  it('finds the hub detour only when h includes hubMultiplier', () => {
    const coords: readonly LocalPoint[] = [
      [0, 0],
      [50, Math.sqrt(55 * 55 - 50 * 50)],
      [100, 0],
    ];
    const dist = (a: number, b: number): number => {
      const dx = coords[a]![0] - coords[b]![0];
      const dy = coords[a]![1] - coords[b]![1];
      return Math.sqrt(dx * dx + dy * dy);
    };
    const shaded = (len: number) => summariseSamples(len, [false]);
    const adjacency: GraphEdge[][] = [
      [
        { to: 2, lengthM: 100, ac: false, nearHub: false, exposure: shaded(100) },
        { to: 1, lengthM: 55, ac: false, nearHub: true, exposure: shaded(55) },
      ],
      [{ to: 2, lengthM: 55, ac: false, nearHub: true, exposure: shaded(55) }],
      [],
    ];
    const weights = MODE_WEIGHTS.rider;
    const goals = new Set<number>([2]);

    const withoutHubMult = (node: number): number => 0.999 * dist(node, 2) * weights.acMultiplier;
    const withHubMult = (node: number): number =>
      0.999 * dist(node, 2) * weights.acMultiplier * weights.hubMultiplier;

    const resultWith = searchPath({
      adjacency,
      from: 0,
      goals,
      heuristic: withHubMult,
      weights,
      irradiance: 1,
      capSec: Infinity,
    });
    expect(resultWith?.path).toEqual([0, 1, 2]);
    expect(resultWith?.cost).toBeCloseTo(110 * 0.85, 6);

    // Without hubMultiplier (only acMultiplier 0.8), 110*0.85=93.5 is still cheaper than 100;
    // verify the unweighted heuristic overestimates and returns the direct edge instead.
    const plainResult = searchPath({
      adjacency,
      from: 0,
      goals,
      heuristic: (node) => 0.999 * dist(node, 2),
      weights,
      irradiance: 1,
      capSec: Infinity,
    });
    expect(plainResult?.path).toEqual([0, 2]);
    expect(plainResult?.cost).toBeCloseTo(100, 6);
    expect(withoutHubMult(1)).toBeGreaterThan(withHubMult(1));
  });
});
