import { describe, expect, it } from 'vitest';
import type { Building, LngLat, LocalPoint, WalkEdge, ZoneDataset } from '../../../types/geo';
import { createProjection } from '../../projection';
import { createRuntime } from '../../runtime';
import { optimizeCanopies } from '../optimize';
import type { Destination, OptimizeEvent } from '../types';

const CENTER: LngLat = [55.14, 25.076];
const proj = createProjection(CENTER);
const at = (x: number, y: number): LngLat => proj.toLngLat([x, y]);

function makeEdge(a: number, b: number, lengthM: number, cover: WalkEdge['cover'] = 'open'): WalkEdge {
  return { a, b, lengthM, cover, stairs: false, hours: null, name: null };
}

function makeBuilding(id: string, cx: number, cy: number): Building {
  return {
    id,
    ring: [at(cx - 1, cy - 1), at(cx + 1, cy - 1), at(cx + 1, cy + 1), at(cx - 1, cy + 1)],
    heightM: 14,
    heightSource: 'default',
  };
}

function makeRuntime(nodes: readonly LocalPoint[], edges: readonly WalkEdge[], buildings: readonly Building[]) {
  const dataset: ZoneDataset = {
    version: 1,
    meta: {
      id: 'marina',
      label: 'Synthetic',
      bbox: [55.13, 25.07, 55.15, 25.08],
      center: CENTER,
      extractedAt: '2026-12-28T00:00:00Z',
      source: 'OpenStreetMap',
      buildingCount: buildings.length,
      nodeCount: nodes.length,
      edgeCount: edges.length,
      defaultHeightShare: 0,
    },
    nodes: nodes.map((p) => proj.toLngLat(p)),
    edges,
    buildings,
  };
  return createRuntime(dataset, []);
}

function collectEvents(gen: Generator<OptimizeEvent, unknown, void>): OptimizeEvent[] {
  const out: OptimizeEvent[] = [];
  for (const ev of gen) out.push(ev);
  return out;
}

describe('shadeGap optimizeCanopies', () => {
  it('never selects edges shorter than 20 m or longer than 60 m', () => {
    // Source 0. Sunlit edges at summer 13:00 (no buildings):
    // Branch A: 0 -> 1 (121.5 m, > 60 m) -> 2 (19 m, < 20 m) -> 3 (121.5 m)
    // Branch B: 0 -> 4 (121.5 m) -> 5 (61 m, > 60 m) -> 6 (121.5 m)
    // Neither 19 m nor 61 m nor 121.5 m is eligible, so zero canopies are picked.
    const rt = makeRuntime(
      [
        [0, 0],
        [121.5, 0],
        [140.5, 0],
        [262, 0],
        [0, 121.5],
        [61, 121.5],
        [182.5, 121.5],
      ],
      [
        makeEdge(0, 1, 121.5),
        makeEdge(1, 2, 19),
        makeEdge(2, 3, 121.5),
        makeEdge(0, 4, 121.5),
        makeEdge(4, 5, 61),
        makeEdge(5, 6, 121.5),
      ],
      [makeBuilding('b3', 262, 0), makeBuilding('b6', 182.5, 121.5)],
    );

    const events = collectEvents(
      optimizeCanopies(rt, {
        season: 'summer',
        minutes: 780,
        capSec: 90,
        sources: [0],
      }),
    );
    const done = events[events.length - 1]!;
    expect(done.kind).toBe('done');
    if (done.kind !== 'done') return;
    expect(done.result.canopies).toEqual([]);
    expect(done.result.stoppedReason).toBe('no-gain');
  });

  it('picks eligible 20..60 m edges, breaks score ties by lowest edgeIndex, and stops on zero gain', () => {
    // Source 0 -> 1 (121.5 m, 90 s sun).
    // Two identical 30 m candidate edges leaving node 1: edge 1 (1->2) and edge 2 (1->3).
    // Both lead to a 121.5 m sun edge reaching 1 building each, so tied score 1/30 -> picks edge 1 first, then edge 2, then stops (no-gain).
    const rt = makeRuntime(
      [
        [0, 0],
        [121.5, 0],
        [151.5, 0],
        [121.5, 30],
        [273, 0],
        [243, 30],
      ],
      [
        makeEdge(0, 1, 121.5),
        makeEdge(1, 2, 30),
        makeEdge(1, 3, 30),
        makeEdge(2, 4, 121.5),
        makeEdge(3, 5, 121.5),
      ],
      [makeBuilding('b4', 273, 0), makeBuilding('b5', 243, 30)],
    );

    const events = collectEvents(
      optimizeCanopies(rt, {
        season: 'summer',
        minutes: 780,
        capSec: 90,
        maxCanopies: 5,
        sources: [0],
      }),
    );
    const canopies = events.filter((e) => e.kind === 'canopy');
    expect(canopies).toHaveLength(2);
    expect(canopies[0]?.kind === 'canopy' && canopies[0].canopy.edgeIndex).toBe(1);
    expect(canopies[1]?.kind === 'canopy' && canopies[1].canopy.edgeIndex).toBe(2);

    const done = events[events.length - 1]!;
    expect(done.kind).toBe('done');
    if (done.kind !== 'done') return;
    expect(done.result.stoppedReason).toBe('no-gain');
    expect(done.result.canopies[0]?.cumulativeMetres).toBe(30);
    expect(done.result.canopies[1]?.cumulativeMetres).toBe(60);
    expect(done.result.canopies[1]?.cumulativeGainPer100m).toBeCloseTo((2 / 60) * 100, 6);
  });

  it('yields progress every 25 candidates and respects maxCanopies', () => {
    const nodes: LocalPoint[] = [[0, 0]];
    const edges: WalkEdge[] = [];
    const buildings: Building[] = [];

    // 30 candidate 30 m edges fanning out from node 0; edges 0..29 lead to 121.5 m edges?
    // Better: make node 0 reach node 1 with 90 s sun (121.5 m), then 30 branches of 30 m each.
    nodes.push([121.5, 0]);
    edges.push(makeEdge(0, 1, 121.5));
    for (let i = 0; i < 30; i++) {
      const midIdx = nodes.length;
      nodes.push([151.5, i * 10]);
      const endIdx = nodes.length;
      nodes.push([273, i * 10]);
      edges.push(makeEdge(1, midIdx, 30));
      edges.push(makeEdge(midIdx, endIdx, 121.5));
      buildings.push(makeBuilding(`b${i}`, 273, i * 10));
    }

    const rt = makeRuntime(nodes, edges, buildings);
    const events = collectEvents(
      optimizeCanopies(rt, {
        season: 'summer',
        minutes: 780,
        capSec: 90,
        maxCanopies: 2,
        sources: [0],
      }),
    );

    const round1Progress = events.filter(
      (e) => e.kind === 'progress' && e.progress.round === 1,
    );
    expect(round1Progress).toHaveLength(1);
    if (round1Progress[0]?.kind === 'progress') {
      expect(round1Progress[0].progress.checked).toBe(25);
      expect(round1Progress[0].progress.totalCandidates).toBe(30);
    }

    const done = events[events.length - 1]!;
    expect(done.kind).toBe('done');
    if (done.kind !== 'done') return;
    expect(done.result.stoppedReason).toBe('max-canopies');
    expect(done.result.canopies).toHaveLength(2);
  });

  it('ignores non-open edges and uses explicit destinations when provided', () => {
    const rt = makeRuntime(
      [
        [0, 0],
        [121.5, 0],
        [151.5, 0],
        [273, 0],
      ],
      [
        makeEdge(0, 1, 121.5, 'open'),
        makeEdge(1, 2, 30, 'covered'),
        makeEdge(2, 3, 121.5, 'open'),
      ],
      [],
    );
    const customDestinations: Destination[] = [{ buildingId: 'fixed', nodeId: 3, snapDistM: 0 }];
    const events = collectEvents(
      optimizeCanopies(rt, {
        season: 'summer',
        minutes: 780,
        capSec: 90,
        sources: [0],
        destinations: customDestinations,
      }),
    );
    const done = events[events.length - 1]!;
    expect(done.kind).toBe('done');
    if (done.kind !== 'done') return;
    expect(done.result.baseline.reachableCount).toBe(1);
    expect(done.result.canopies).toEqual([]);
    expect(done.result.stoppedReason).toBe('no-gain');
  });

  it('stops and reports regression if a chosen canopy makes a previously reachable building unreachable', () => {
    // Nodes: 0(src), 1(x), 2(u), 3(s), 4(y), 5(bOld), 6(bNew1), 7(bNew2).
    // All buildings are tested at summer 13:00 with no buildings (all 'open' edges in full sun).
    // Edge lengths at 1.35 m/s:
    //   0-1 (x): 81 m open (60 s sun).
    //   1-5 (bOld): 50 m open (37.04 s sun). 60+37.04 = 97.04 > 90 (blocked via 0->1->5).
    //   0-3 (s): 60 m covered (0 s).
    //   3-2 (u): 68 m open (50.37 s sun; > 60 m so not a canopy candidate). 0->3->2 arrives at dist 128, streak 50.37.
    //   2-4 (y): 20 m covered (0 s).
    //   4-1 (x): 50 m open (37.04 s sun). Blocked from 0->1 (60+37.04 = 97.04 > 90).
    //            Without canopy, 0->3->2->4->1 arrives at dist 198, streak 37.04 < 60,
    //            then 1->5 (37.04+37.04 = 74.07 <= 90) reaches bOld!
    //   2-6 (bNew1): 81 m open (60 s sun). Via streak 50.37: 110.37 > 90 (blocked!).
    //   2-7 (bNew2): 81 m open (60 s sun). Via streak 50.37: 110.37 > 90 (blocked!).
    //   1-2 (x-u): 45 m open (33.33 s sun). Blocked from 0->1 in baseline (60+33.33 = 93.33 > 90).
    //              Best candidate with canopy: net +1 / 45 m (vs edge 5: 50 m).
    // With canopy on edge (1, 2):
    //   0->1->2 arrives at u at dist 126 < 128 with streak 0 < 50.37, parent chain [0, 1, 2].
    //   That dominates 0->3->2 (streak 50.37 >= 0), reaches bNew1 & bNew2 (gain +1 net),
    //   and blocks 0->1->2->4->1 because node 1 is already in the parent chain — losing bOld!
    const rt = makeRuntime(
      [
        [0, 0],
        [81, 0],
        [126, 0],
        [0, 60],
        [106, 20],
        [131, 0],
        [126, 81],
        [126, -81],
      ],
      [
        makeEdge(0, 1, 81, 'open'),
        makeEdge(1, 5, 50, 'open'),
        makeEdge(0, 3, 60, 'covered'),
        makeEdge(3, 2, 68, 'open'),
        makeEdge(2, 4, 20, 'covered'),
        makeEdge(4, 1, 50, 'open'),
        makeEdge(2, 6, 81, 'open'),
        makeEdge(2, 7, 81, 'open'),
        makeEdge(1, 2, 45, 'open'),
      ],
      [
        makeBuilding('bOld', 131, 0),
        makeBuilding('bNew1', 126, 81),
        makeBuilding('bNew2', 126, -81),
      ],
    );

    const events = collectEvents(
      optimizeCanopies(rt, {
        season: 'summer',
        minutes: 780,
        capSec: 90,
        allowRevisit: false,
        sources: [0],
      }),
    );
    const done = events[events.length - 1]!;
    expect(done.kind).toBe('done');
    if (done.kind !== 'done') return;
    expect(done.result.stoppedReason).toBe('regression');
    expect(done.result.regressedIds).toEqual(['bOld']);
    expect(done.result.regressionEdgeIndex).toBe(8);
  });
});
