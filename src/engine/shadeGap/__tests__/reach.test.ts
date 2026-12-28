import { describe, expect, it } from 'vitest';
import type { Building, LngLat, LocalPoint, WalkEdge, ZoneDataset } from '../../../types/geo';
import { summariseSamples } from '../../exposure';
import { createProjection } from '../../projection';
import { createRuntime, type RuntimeGraphEdge } from '../../runtime';
import {
  buildWitnessPath,
  classifyAllDestinations,
  resolveDestinations,
  searchReach,
} from '../reach';
import type { Destination } from '../types';

const CENTER: LngLat = [55.14, 25.076];
const proj = createProjection(CENTER);
const at = (x: number, y: number): LngLat => proj.toLngLat([x, y]);

function sunExp(lengthM: number, sunny: readonly boolean[]) {
  return summariseSamples(lengthM, sunny);
}

function makeEdge(
  to: number,
  lengthM: number,
  edgeIndex: number,
  forward: boolean,
  sunny: readonly boolean[],
): RuntimeGraphEdge {
  return {
    to,
    lengthM,
    ac: false,
    nearHub: false,
    edgeIndex,
    forward,
    exposure: sunExp(lengthM, sunny),
  };
}

function dests(pairs: readonly [string, number | null][]): Destination[] {
  return pairs.map(([buildingId, nodeId]) => ({
    buildingId,
    nodeId,
    snapDistM: nodeId === null ? null : 0,
  }));
}

function makeDataset(
  nodes: readonly LocalPoint[],
  edges: readonly WalkEdge[],
  buildings: readonly Building[],
): ZoneDataset {
  return {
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
}

function squareBuilding(id: string, cx: number, cy: number): Building {
  return {
    id,
    ring: [at(cx - 2, cy - 2), at(cx + 2, cy - 2), at(cx + 2, cy + 2), at(cx - 2, cy + 2)],
    heightM: 14,
    heightSource: 'default',
  };
}

describe('shadeGap reach', () => {
  it('blocks edges that exceed the cap and resets streak on shade', () => {
    // 1.35 m/s: 135 m = 100 s sun, 67.5 m = 50 s sun.
    // 0 -> 1 (135 m full sun = 100 s) -> 2 (135 m full sun = 100 s) => cumulative 200 s > 180 s.
    // 0 -> 3 (67.5 m sun = 50 s) -> 4 (27 m shaded) -> 2 (135 m sun = 100 s) => max run 100 s <= 180 s.
    const adj: RuntimeGraphEdge[][] = [
      [makeEdge(1, 135, 0, true, [true]), makeEdge(3, 67.5, 2, true, [true])],
      [makeEdge(2, 135, 1, true, [true])],
      [],
      [makeEdge(4, 27, 3, true, [false])],
      [makeEdge(2, 135, 4, true, [true])],
    ];
    const nodes = [at(0, 0), at(135, 0), at(270, 0), at(67.5, 20), at(94.5, 20)];
    const destinations = dests([
      ['b1', 1],
      ['b2', 2],
    ]);

    const noCap = searchReach({ adjacency: adj, sources: [0], destinations, capSec: Infinity, allowRevisit: false });
    const capped = searchReach({ adjacency: adj, sources: [0], destinations, capSec: 180, allowRevisit: false });
    const tightCap = searchReach({ adjacency: adj, sources: [0], destinations, capSec: 90, allowRevisit: false });

    expect(noCap.reachableIds).toEqual(['b1', 'b2']);
    expect(capped.reachableIds).toEqual(['b1', 'b2']);
    expect(tightCap.reachableIds).toEqual([]);

    const before = buildWitnessPath(noCap, 'b2', adj, nodes);
    const after = buildWitnessPath(capped, 'b2', adj, nodes);
    const blocked = buildWitnessPath(tightCap, 'b2', adj, nodes);
    expect(before?.nodeIds).toEqual([0, 3, 4, 2]);
    expect(before?.distM).toBeCloseTo(229.5, 6);
    expect(after?.nodeIds).toEqual([0, 3, 4, 2]);
    expect(after?.longestSunSec).toBeCloseTo(100, 6);
    expect(blocked).toBeNull();
  });

  it('uses shortest no-cap path for before witness and capped path for after witness', () => {
    // Direct sunny path 0 -> 1 (135 m, 100 s sun) is shortest, but blocked at cap 90 s.
    // Shaded detour 0 -> 2 -> 1 (150 m, 0 s sun) passes cap 90 s.
    const adj: RuntimeGraphEdge[][] = [
      [makeEdge(1, 135, 0, true, [true]), makeEdge(2, 75, 1, true, [false])],
      [],
      [makeEdge(1, 75, 2, true, [false])],
    ];
    const nodes = [at(0, 0), at(135, 0), at(67.5, 30)];
    const destinations = dests([['target', 1]]);

    const noCap = searchReach({ adjacency: adj, sources: [0], destinations, capSec: Infinity, allowRevisit: false });
    const capped = searchReach({ adjacency: adj, sources: [0], destinations, capSec: 90, allowRevisit: false });

    const before = buildWitnessPath(noCap, 'target', adj, nodes);
    const after = buildWitnessPath(capped, 'target', adj, nodes);
    expect(before?.nodeIds).toEqual([0, 1]);
    expect(before?.distM).toBeCloseTo(135, 6);
    expect(before?.longestSunSec).toBeCloseTo(100, 6);
    expect(after?.nodeIds).toEqual([0, 2, 1]);
    expect(after?.distM).toBeCloseTo(150, 6);
    expect(after?.longestSunSec).toBeCloseTo(0, 6);
  });

  it('resets streak to zero across a canopied edge', () => {
    // 0 -> 1 (121.5 m sun = 90 s) -> 2 (54 m sun = 40 s) -> 3 (121.5 m sun = 90 s).
    // Without canopy on edge 1: 0->1->2 hits 130 s > 90 s.
    // With canopy on edge 1: 0->1 (90 s), 1->2 (0 s), 2->3 (90 s) -> all pass cap 90 s.
    const adj: RuntimeGraphEdge[][] = [
      [makeEdge(1, 121.5, 0, true, [true])],
      [makeEdge(2, 54, 1, true, [true])],
      [makeEdge(3, 121.5, 2, true, [true])],
      [],
    ];
    const nodes = [at(0, 0), at(121.5, 0), at(175.5, 0), at(297, 0)];
    const destinations = dests([['end', 3]]);

    const without = searchReach({ adjacency: adj, sources: [0], destinations, capSec: 90, allowRevisit: false });
    const canopies = new Set<number>([1]);
    const withCanopy = searchReach({
      adjacency: adj,
      sources: [0],
      destinations,
      capSec: 90,
      allowRevisit: false,
      canopies,
    });

    expect(without.reachableIds).toEqual([]);
    expect(withCanopy.reachableIds).toEqual(['end']);
    const after = buildWitnessPath(withCanopy, 'end', adj, nodes, canopies);
    expect(after?.nodeIds).toEqual([0, 1, 2, 3]);
    expect(after?.longestSunSec).toBeCloseTo(90, 6);
  });

  it('enforces the 810 m walking budget and excludes destination snap leg', () => {
    const adj: RuntimeGraphEdge[][] = [
      [makeEdge(1, 810, 0, true, [false]), makeEdge(2, 810.01, 1, true, [false])],
      [],
      [],
    ];
    const ds = makeDataset(
      [
        [0, 0],
        [810, 0],
        [1620, 0],
      ],
      [
        { a: 0, b: 1, lengthM: 810, cover: 'covered', stairs: false, hours: null, name: null },
        { a: 0, b: 2, lengthM: 810.01, cover: 'covered', stairs: false, hours: null, name: null },
      ],
      [
        squareBuilding('exact810-snap50', 810, 50),
        squareBuilding('over810', 1620, 0),
        squareBuilding('unsnapped65', 810, 65),
      ],
    );
    const rt = createRuntime(ds, []);
    const destinations = resolveDestinations(rt);
    expect(destinations.map((d) => d.nodeId)).toEqual([1, 2, null]);

    const res = searchReach({ adjacency: adj, sources: [0], destinations, capSec: 180, allowRevisit: false });
    expect(res.reachableIds).toEqual(['exact810-snap50']);
    expect(res.tooFarCount).toBe(1);
    expect(res.notCountedCount).toBe(1);

    const cats = classifyAllDestinations(res, res, res);
    expect(cats).toEqual({
      'exact810-snap50': 'reachable',
      over810: 'tooFar',
      unsnapped65: 'notCounted',
    });
  });

  it('distinguishes allowRevisit false vs true when a loop resets streak', () => {
    // 0 -> 1: 81 m sun (60 s)
    // 1 <-> 2: 27 m shaded (resets streak to 0 on bounce 1 -> 2 -> 1)
    // 1 -> 3: 108 m sun (80 s)
    // Cap = 90 s: direct 0 -> 1 -> 3 has 140 s (blocked).
    // With allowRevisit true: 0 -> 1 (60 s) -> 2 (0 s) -> 1 (0 s < 60 s) -> 3 (80 s <= 90 s).
    const adj: RuntimeGraphEdge[][] = [
      [makeEdge(1, 81, 0, true, [true])],
      [
        makeEdge(0, 81, 0, false, [true]),
        makeEdge(2, 27, 1, true, [false]),
        makeEdge(3, 108, 2, true, [true]),
      ],
      [makeEdge(1, 27, 1, false, [false])],
      [makeEdge(1, 108, 2, false, [true])],
    ];
    const destinations = dests([['b3', 3]]);

    const noRevisit = searchReach({ adjacency: adj, sources: [0], destinations, capSec: 90, allowRevisit: false });
    const withRevisit = searchReach({ adjacency: adj, sources: [0], destinations, capSec: 90, allowRevisit: true });

    expect(noRevisit.reachableIds).toEqual([]);
    expect(withRevisit.reachableIds).toEqual(['b3']);
    const nodes = [at(0, 0), at(81, 0), at(81, 27), at(189, 0)];
    const path = buildWitnessPath(withRevisit, 'b3', adj, nodes);
    expect(path?.nodeIds).toEqual([0, 1, 2, 1, 3]);
    expect(path?.longestSunSec).toBeCloseTo(80, 6);
    expect(path?.distM).toBeCloseTo(243, 6);
  });

  it('terminates on a cycle via strict streak dominance and distance cap', () => {
    // 0 <-> 1 <-> 2 cycle, all shaded
    const adj: RuntimeGraphEdge[][] = [
      [makeEdge(1, 20, 0, true, [false]), makeEdge(2, 20, 2, false, [false])],
      [makeEdge(0, 20, 0, false, [false]), makeEdge(2, 20, 1, true, [false])],
      [makeEdge(1, 20, 1, false, [false]), makeEdge(0, 20, 2, true, [false])],
    ];
    const destinations = dests([
      ['b0', 0],
      ['b1', 1],
      ['b2', 2],
    ]);

    const res = searchReach({ adjacency: adj, sources: [0], destinations, capSec: 90, allowRevisit: true });
    expect(res.reachableIds).toEqual(['b0', 'b1', 'b2']);
    expect(res.reachedNodeCount).toBe(3);
  });

  it('supports multiple sources and counts buildings rather than unique nodes', () => {
    // Disconnected components: 0 -> 1 and 2 -> 3. Two buildings snap to node 1.
    const adj: RuntimeGraphEdge[][] = [
      [makeEdge(1, 50, 0, true, [false])],
      [],
      [makeEdge(3, 50, 1, true, [false])],
      [],
    ];
    const destinations = dests([
      ['b1a', 1],
      ['b1b', 1],
      ['b3', 3],
    ]);

    const single = searchReach({ adjacency: adj, sources: [0], destinations, capSec: 180, allowRevisit: false });
    const multi = searchReach({ adjacency: adj, sources: [0, 2, 2], destinations, capSec: 180, allowRevisit: false });

    expect(single.reachableCount).toBe(2);
    expect(multi.reachableCount).toBe(3);
    expect(multi.reachableIds).toEqual(['b1a', 'b1b', 'b3']);
  });
});
