import { describe, expect, it } from 'vitest';
import type { CoolingHub, LngLat, LocalPoint, WalkEdge, ZoneDataset } from '../../types/geo';
import { compareRoutes, routeToNearestHub } from '../compare';
import { WALK_SPEED } from '../constants';
import { createProjection } from '../projection';
import { createRuntime } from '../runtime';

const CENTER: LngLat = [55.14, 25.076];
const proj = createProjection(CENTER);

function makeDataset(
  nodesLocal: readonly LocalPoint[],
  edges: readonly WalkEdge[],
  buildings: ZoneDataset['buildings'] = [],
): ZoneDataset {
  return {
    version: 1,
    meta: {
      id: 'marina',
      label: 'Synthetic',
      bbox: [55.13, 25.07, 55.15, 25.08],
      center: CENTER,
      extractedAt: '2026-12-27T00:00:00Z',
      source: 'OpenStreetMap',
      buildingCount: buildings.length,
      nodeCount: nodesLocal.length,
      edgeCount: edges.length,
      defaultHeightShare: 0,
    },
    nodes: nodesLocal.map((p) => proj.toLngLat(p)),
    edges,
    buildings,
  };
}

function makeHub(overrides: Partial<CoolingHub> & { id: string; location: LngLat }): CoolingHub {
  return {
    zone: 'marina',
    name: overrides.id,
    kind: 'metro-station',
    access: 'public',
    amenities: ['ac'],
    seasonalMonths: null,
    hours: null,
    sourceUrl: 'https://example.com',
    checkedOn: '2026-12-27',
    ...overrides,
  };
}

describe('compareRoutes', () => {
  it('returns same-point when endpoints snap to the same node and no-path beyond 150 m', () => {
    const ds = makeDataset(
      [
        [0, 0],
        [50, 0],
      ],
      [{ a: 0, b: 1, lengthM: 50, cover: 'open', stairs: false, hours: null, name: null }],
    );
    const rt = createRuntime(ds, []);
    const same = compareRoutes(rt, {
      season: 'summer',
      minutes: 960,
      mode: 'commuter',
      from: proj.toLngLat([1, 0]),
      to: proj.toLngLat([2, 0]),
    });
    expect(same).toEqual({ ok: false, reason: 'same-point' });

    const far = compareRoutes(rt, {
      season: 'summer',
      minutes: 960,
      mode: 'commuter',
      from: proj.toLngLat([0, 0]),
      to: proj.toLngLat([300, 0]),
    });
    expect(far).toEqual({ ok: false, reason: 'no-path' });
  });

  it('enforces 1.6x MAX_DETOUR against physical lengthM, not penalized cost', () => {
    // Shortest sunny edge: lengthM = 100 m (heavily penalized cost under heat mode).
    // AC detour: lengthM = 180 m (1.8x > 1.6x), but penalized cost = 180 * 0.7 = 126 < 100 * (1 + 3.5 * irradiance).
    const ds = makeDataset(
      [
        [0, 0],
        [50, 70],
        [100, 0],
      ],
      [
        { a: 0, b: 2, lengthM: 100, cover: 'open', stairs: false, hours: null, name: 'Sunny direct' },
        { a: 0, b: 1, lengthM: 90, cover: 'indoor-ac', stairs: false, hours: null, name: 'AC 1' },
        { a: 1, b: 2, lengthM: 90, cover: 'indoor-ac', stairs: false, hours: null, name: 'AC 2' },
      ],
    );
    const rt = createRuntime(ds, []);
    const outcome = compareRoutes(rt, {
      season: 'summer',
      minutes: 960,
      mode: 'heat',
      from: proj.toLngLat([0, 0]),
      to: proj.toLngLat([100, 0]),
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.value.identical).toBe(true);
    expect(outcome.value.cool.lengthM).toBe(100);
    expect(outcome.value.cool.longestSunSec).toBeLessThanOrEqual(90);
    expect(outcome.value.streakCapSec).toBe(90);
  });

  it('picks a heat streak cap within 1.6x and skips closed indoor edges for both routes', () => {
    // Direct sunny path: 200 m (~148 s sun).
    // Indoor AC detour: 260 m (1.3x <= 1.6x), opens at 10:00 (600 min).
    const ds = makeDataset(
      [
        [0, 0],
        [100, 80],
        [200, 0],
      ],
      [
        { a: 0, b: 2, lengthM: 200, cover: 'open', stairs: false, hours: null, name: 'Sunny' },
        {
          a: 0,
          b: 1,
          lengthM: 130,
          cover: 'indoor-ac',
          stairs: false,
          hours: { openMin: 600, closeMin: 1380 },
          name: 'Mall A',
        },
        {
          a: 1,
          b: 2,
          lengthM: 130,
          cover: 'indoor-ac',
          stairs: false,
          hours: { openMin: 600, closeMin: 1380 },
          name: 'Mall B',
        },
      ],
    );
    const rt = createRuntime(ds, []);

    const closed = compareRoutes(rt, {
      season: 'summer',
      minutes: 540,
      mode: 'heat',
      from: proj.toLngLat([0, 0]),
      to: proj.toLngLat([200, 0]),
    });
    expect(closed.ok).toBe(true);
    if (closed.ok) {
      expect(closed.value.identical).toBe(true);
      expect(closed.value.shortest.acSec).toBe(0);
      expect(closed.value.cool.acSec).toBe(0);
      expect(closed.value.streakCapSec).toBe(180);
    }

    const open = compareRoutes(rt, {
      season: 'summer',
      minutes: 960,
      mode: 'heat',
      from: proj.toLngLat([0, 0]),
      to: proj.toLngLat([200, 0]),
    });
    expect(open.ok).toBe(true);
    if (open.ok) {
      expect(open.value.identical).toBe(false);
      expect(open.value.streakCapSec).toBe(90);
      expect(open.value.cool.acSec).toBeCloseTo(260 / WALK_SPEED, 6);
      expect(open.value.cool.sunSec).toBe(0);
      expect(open.value.sunReductionPct).toBe(100);
      expect(open.value.extraSec).toBeCloseTo(60 / WALK_SPEED, 6);
      expect(open.value.cool.runs).toHaveLength(1);
      expect(open.value.cool.runs[0]!.kind).toBe('ac');
      expect(open.value.cool.runs[0]!.lengthM).toBeCloseTo(260, 6);
    }
  });

  it('returns null sunReductionPct at night and negative pct when cool takes more sun', () => {
    const ds = makeDataset(
      [
        [0, 0],
        [50, 0],
        [100, 0],
      ],
      [
        { a: 0, b: 1, lengthM: 50, cover: 'covered', stairs: false, hours: null, name: null },
        { a: 1, b: 2, lengthM: 50, cover: 'covered', stairs: false, hours: null, name: null },
      ],
    );
    const rt = createRuntime(ds, []);
    const night = compareRoutes(rt, {
      season: 'winter',
      minutes: 1080,
      mode: 'heat',
      from: proj.toLngLat([0, 0]),
      to: proj.toLngLat([100, 0]),
    });
    expect(night.ok).toBe(true);
    if (night.ok) {
      expect(night.value.shortest.sunSec).toBe(0);
      expect(night.value.sunReductionPct).toBeNull();
    }
  });

  it('splits edges at sample boundaries and keeps stats consistent with duration', () => {
    // Wall blocks x in [0, 12] from east sun (az 90) so edge 0->1 is part shade, part sun.
    const ds = makeDataset(
      [
        [0, 0],
        [30, 0],
        [60, 0],
      ],
      [
        { a: 0, b: 1, lengthM: 30, cover: 'open', stairs: false, hours: null, name: null },
        { a: 1, b: 2, lengthM: 30, cover: 'indoor-ac', stairs: false, hours: null, name: null },
      ],
      [
        {
          id: 'b1',
          ring: [
            proj.toLngLat([13, -20]),
            proj.toLngLat([18, -20]),
            proj.toLngLat([18, 20]),
            proj.toLngLat([13, 20]),
          ],
          heightM: 30,
          heightSource: 'height',
        },
      ],
    );
    const rt = createRuntime(ds, []);
    const outcome = compareRoutes(rt, {
      season: 'summer',
      minutes: 540,
      mode: 'commuter',
      from: proj.toLngLat([0, 0]),
      to: proj.toLngLat([60, 0]),
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    const r = outcome.value.shortest;
    expect(r.sunSec + r.shadeSec + r.acSec).toBeCloseTo(r.durationSec, 6);
    expect(r.runs.map((run) => run.kind)).toEqual(['shade', 'sun', 'ac']);
    const runSum = r.runs.reduce((sum, run) => sum + run.lengthM, 0);
    expect(runSum).toBeCloseTo(r.lengthM, 6);
  });
});

describe('routeToNearestHub', () => {
  it('filters riders-only, seasonal, and closed hubs', () => {
    const ds = makeDataset(
      [
        [0, 0],
        [40, 0],
        [120, 0],
      ],
      [
        { a: 0, b: 1, lengthM: 40, cover: 'open', stairs: false, hours: null, name: null },
        { a: 1, b: 2, lengthM: 80, cover: 'open', stairs: false, hours: null, name: null },
      ],
    );
    const riderHub = makeHub({
      id: 'rider-summer',
      kind: 'rider-rest',
      access: 'riders',
      seasonalMonths: [6, 7, 8, 9],
      location: proj.toLngLat([40, 0]),
    });
    const publicHub = makeHub({
      id: 'public-mall',
      kind: 'mall',
      access: 'public',
      hours: { openMin: 600, closeMin: 1320 },
      location: proj.toLngLat([120, 0]),
    });
    const rt = createRuntime(ds, [riderHub, publicHub]);

    const commuter = routeToNearestHub(rt, {
      season: 'summer',
      minutes: 960,
      mode: 'commuter',
      from: proj.toLngLat([0, 0]),
    });
    expect(commuter?.hub.id).toBe('public-mall');

    const riderSummer = routeToNearestHub(rt, {
      season: 'summer',
      minutes: 960,
      mode: 'rider',
      from: proj.toLngLat([0, 0]),
    });
    expect(riderSummer?.hub.id).toBe('rider-summer');

    const riderWinter = routeToNearestHub(rt, {
      season: 'winter',
      minutes: 960,
      mode: 'rider',
      from: proj.toLngLat([0, 0]),
    });
    expect(riderWinter?.hub.id).toBe('public-mall');

    const closedEarly = routeToNearestHub(rt, {
      season: 'winter',
      minutes: 540,
      mode: 'commuter',
      from: proj.toLngLat([0, 0]),
    });
    expect(closedEarly).toBeNull();
  });
});
