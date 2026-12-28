import { describe, expect, it } from 'vitest';
import type { Building, LngLat, LocalPoint, WalkEdge, ZoneDataset } from '../../types/geo';
import { createProjection } from '../../engine/projection';
import type { ShadeGapResponse } from '../shadeGap.protocol';
import { createShadeGapSession, type LoadedZoneData } from '../shadeGap.session';

const CENTER: LngLat = [55.14, 25.076];
const proj = createProjection(CENTER);
const at = (x: number, y: number): LngLat => proj.toLngLat([x, y]);

function makeBuilding(id: string, cx: number, cy: number): Building {
  return {
    id,
    ring: [at(cx - 1, cy - 1), at(cx + 1, cy - 1), at(cx + 1, cy + 1), at(cx - 1, cy + 1)],
    heightM: 14,
    heightSource: 'default',
  };
}

function makeFixture(zone: 'marina' | 'downtown', branchCount: number): LoadedZoneData {
  const nodes: LocalPoint[] = [
    [0, 0],
    [121.5, 0],
  ];
  const edges: WalkEdge[] = [{ a: 0, b: 1, lengthM: 121.5, cover: 'open', stairs: false, hours: null, name: null }];
  const buildings: Building[] = [];

  for (let i = 0; i < branchCount; i++) {
    const mid = nodes.length;
    nodes.push([151.5, i * 10]);
    const end = nodes.length;
    nodes.push([273, i * 10]);
    edges.push({ a: 1, b: mid, lengthM: 30, cover: 'open', stairs: false, hours: null, name: null });
    edges.push({ a: mid, b: end, lengthM: 121.5, cover: 'open', stairs: false, hours: null, name: null });
    buildings.push(makeBuilding(`${zone}-b${i}`, 273, i * 10));
  }

  const dataset: ZoneDataset = {
    version: 1,
    meta: {
      id: zone,
      label: zone,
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

  return {
    dataset,
    hubs: [
      {
        id: `${zone}-metro`,
        zone,
        name: `${zone} metro`,
        kind: 'metro-station',
        access: 'public',
        location: at(0, 0),
        amenities: ['ac'],
        seasonalMonths: null,
        hours: null,
        sourceUrl: 'https://example.com',
        checkedOn: '2026-12-28',
      },
    ],
  };
}

function createManualScheduler() {
  const queue: { id: number; fn: () => void; cancelled: boolean }[] = [];
  let nextId = 1;
  return {
    schedule(cb: () => void) {
      const task = { id: nextId++, fn: cb, cancelled: false };
      queue.push(task);
      return () => {
        task.cancelled = true;
      };
    },
    runNext(): boolean {
      const task = queue.shift();
      if (!task) return false;
      if (!task.cancelled) task.fn();
      return true;
    },
    flushAll(): void {
      while (queue.length > 0) this.runNext();
    },
    get pendingCount(): number {
      return queue.filter((t) => !t.cancelled).length;
    },
  };
}

describe('shadeGap session', () => {
  it('runs init, baseline, canopy, done, and witness with matching requestIds', async () => {
    const posted: ShadeGapResponse[] = [];
    const scheduler = createManualScheduler();
    const session = createShadeGapSession({
      post: (msg) => posted.push(msg),
      schedule: scheduler.schedule,
      loadZoneData: async (zone) => makeFixture(zone, 3),
      now: () => 42,
      sliceYields: 1,
    });

    await session.handleMessage({ type: 'init', requestId: 10, zone: 'marina' });
    expect(posted[0]).toEqual({
      type: 'ready',
      requestId: 10,
      zone: 'marina',
      totalDestinations: 3,
      notCountedCount: 0,
    });

    await session.handleMessage({
      type: 'run',
      requestId: 11,
      minutes: 780,
      season: 'summer',
      capSec: 90,
      minCanopyM: 20,
      maxCanopies: 2,
    });
    scheduler.flushAll();

    const runMsgs = posted.filter((m) => m.requestId === 11);
    expect(runMsgs.map((m) => m.type)).toEqual(['baseline', 'canopy', 'canopy', 'done']);
    const done = runMsgs[3]!;
    expect(done.type).toBe('done');
    if (done.type === 'done') {
      expect(done.totalReachable).toBe(2);
      expect(done.lostToSunCount).toBe(1);
      expect(done.reconnectedCount).toBe(2);
    }

    await session.handleMessage({ type: 'witness', requestId: 12, buildingId: 'marina-b0' });
    const wit = posted[posted.length - 1]!;
    expect(wit.type).toBe('witness');
    if (wit.type === 'witness') {
      expect(wit.requestId).toBe(12);
      expect(wit.category).toBe('reconnected');
      expect(wit.before?.nodeIds).toEqual([0, 1, 2, 3]);
      expect(wit.after?.nodeIds).toEqual([0, 1, 2, 3]);
      expect(wit.after?.longestSunSec).toBeCloseTo(90, 6);
    }
  });

  it('cancels an active run and posts nothing stale', async () => {
    const posted: ShadeGapResponse[] = [];
    const scheduler = createManualScheduler();
    const session = createShadeGapSession({
      post: (msg) => posted.push(msg),
      schedule: scheduler.schedule,
      loadZoneData: async (zone) => makeFixture(zone, 30),
      sliceYields: 1,
    });

    await session.handleMessage({ type: 'init', requestId: 1, zone: 'marina' });
    await session.handleMessage({
      type: 'run',
      requestId: 2,
      minutes: 780,
      season: 'summer',
      capSec: 90,
      minCanopyM: 20,
      maxCanopies: 5,
    });

    // Execute one slice (progress), then cancel.
    scheduler.runNext();
    await session.handleMessage({ type: 'cancel', requestId: 2 });
    const afterCancelCount = posted.length;

    // Flushing cancelled callbacks must not emit any stale messages.
    scheduler.flushAll();
    expect(posted.length).toBe(afterCancelCount);
    expect(posted.filter((m) => m.requestId === 2).map((m) => m.type)).toEqual([
      'baseline',
      'cancelled',
    ]);

    // Cancelling an unknown or already-cancelled requestId posts nothing.
    await session.handleMessage({ type: 'cancel', requestId: 2 });
    await session.handleMessage({ type: 'cancel', requestId: 999 });
    expect(posted.length).toBe(afterCancelCount);
  });

  it('cancels the previous run when a new run starts and posts no stale messages', async () => {
    const posted: ShadeGapResponse[] = [];
    const scheduler = createManualScheduler();
    const session = createShadeGapSession({
      post: (msg) => posted.push(msg),
      schedule: scheduler.schedule,
      loadZoneData: async (zone) => makeFixture(zone, 3),
      sliceYields: 1,
    });

    await session.handleMessage({ type: 'init', requestId: 1, zone: 'marina' });
    await session.handleMessage({
      type: 'run',
      requestId: 100,
      minutes: 780,
      season: 'summer',
      capSec: 90,
      minCanopyM: 20,
      maxCanopies: 3,
    });
    await session.handleMessage({
      type: 'run',
      requestId: 200,
      minutes: 780,
      season: 'summer',
      capSec: 90,
      minCanopyM: 20,
      maxCanopies: 1,
    });

    scheduler.flushAll();

    expect(posted.filter((m) => m.requestId === 100).map((m) => m.type)).toEqual([
      'baseline',
      'cancelled',
    ]);
    expect(posted.filter((m) => m.requestId === 200).map((m) => m.type)).toEqual([
      'baseline',
      'canopy',
      'done',
    ]);
  });

  it('ignores stale init completions on rapid zone switches and cancels active runs', async () => {
    const posted: ShadeGapResponse[] = [];
    const scheduler = createManualScheduler();
    const resolvers = new Map<string, (data: LoadedZoneData) => void>();

    const session = createShadeGapSession({
      post: (msg) => posted.push(msg),
      schedule: scheduler.schedule,
      loadZoneData: (zone) =>
        new Promise<LoadedZoneData>((resolve) => {
          resolvers.set(zone, resolve);
        }),
    });

    const firstInit = session.handleMessage({ type: 'init', requestId: 1, zone: 'marina' });
    const secondInit = session.handleMessage({ type: 'init', requestId: 2, zone: 'downtown' });

    resolvers.get('downtown')!(makeFixture('downtown', 2));
    await secondInit;
    resolvers.get('marina')!(makeFixture('marina', 4));
    await firstInit;

    expect(posted).toEqual([
      { type: 'ready', requestId: 2, zone: 'downtown', totalDestinations: 2, notCountedCount: 0 },
    ]);

    await session.handleMessage({
      type: 'run',
      requestId: 3,
      minutes: 780,
      season: 'summer',
      capSec: 90,
      minCanopyM: 20,
      maxCanopies: 2,
    });

    // Switch back to marina while run 3 is active.
    const switchInit = session.handleMessage({ type: 'init', requestId: 4, zone: 'marina' });
    resolvers.get('marina')!(makeFixture('marina', 4));
    await switchInit;
    scheduler.flushAll();

    expect(posted.filter((m) => m.requestId === 3).map((m) => m.type)).toEqual([
      'baseline',
      'cancelled',
    ]);
    expect(posted.filter((m) => m.requestId === 4)).toEqual([
      { type: 'ready', requestId: 4, zone: 'marina', totalDestinations: 4, notCountedCount: 0 },
    ]);
  });

  it('posts error when run or witness arrives before init', async () => {
    const posted: ShadeGapResponse[] = [];
    const scheduler = createManualScheduler();
    const session = createShadeGapSession({
      post: (msg) => posted.push(msg),
      schedule: scheduler.schedule,
      loadZoneData: async (zone) => makeFixture(zone, 1),
    });

    await session.handleMessage({
      type: 'run',
      requestId: 5,
      minutes: 780,
      season: 'summer',
      capSec: 180,
      minCanopyM: 20,
      maxCanopies: 3,
    });
    await session.handleMessage({
      type: 'evaluate',
      requestId: 7,
      minutes: 780,
      season: 'summer',
      capSec: 180,
      edgeIndices: [],
    });
    await session.handleMessage({ type: 'witness', requestId: 6, buildingId: 'x' });

    expect(posted.map((m) => ({ type: m.type, requestId: m.requestId }))).toEqual([
      { type: 'error', requestId: 5 },
      { type: 'error', requestId: 7 },
      { type: 'error', requestId: 6 },
    ]);
  });

  it('evaluates fixed canopies across times and includes categories in baseline', async () => {
    const posted: ShadeGapResponse[] = [];
    const scheduler = createManualScheduler();
    const session = createShadeGapSession({
      post: (msg) => posted.push(msg),
      schedule: scheduler.schedule,
      loadZoneData: async (zone) => makeFixture(zone, 3),
      sliceYields: 1,
    });

    await session.handleMessage({ type: 'init', requestId: 1, zone: 'marina' });
    await session.handleMessage({
      type: 'run',
      requestId: 2,
      minutes: 780,
      season: 'summer',
      capSec: 90,
      minCanopyM: 20,
      maxCanopies: 3,
    });
    const baseline = posted.find((m) => m.type === 'baseline');
    expect(baseline?.type).toBe('baseline');
    if (baseline?.type === 'baseline') {
      expect(baseline.categories).toEqual({
        'marina-b0': 'lostToSun',
        'marina-b1': 'lostToSun',
        'marina-b2': 'lostToSun',
      });
      expect(baseline.lostToSunCount).toBe(3);
    }

    // Evaluate with fixed edge index 1 before run 2 finishes: cancels run 2 cleanly.
    await session.handleMessage({
      type: 'evaluate',
      requestId: 3,
      minutes: 780,
      season: 'summer',
      capSec: 90,
      edgeIndices: [1],
    });
    scheduler.flushAll();

    expect(posted.filter((m) => m.requestId === 2).map((m) => m.type)).toEqual([
      'baseline',
      'cancelled',
    ]);
    const evalMsg = posted.find((m) => m.requestId === 3);
    expect(evalMsg?.type).toBe('evaluate');
    if (evalMsg?.type === 'evaluate') {
      expect(evalMsg.totalReachable).toBe(1);
      expect(evalMsg.reconnectedCount).toBe(1);
      expect(evalMsg.lostToSunCount).toBe(2);
      expect(evalMsg.categories['marina-b0']).toBe('reconnected');
      expect(evalMsg.categories['marina-b1']).toBe('lostToSun');
    }

    // Witness after evaluate reflects the fixed-canopy evaluation.
    await session.handleMessage({ type: 'witness', requestId: 4, buildingId: 'marina-b0' });
    const wit = posted.find((m) => m.requestId === 4);
    expect(wit?.type).toBe('witness');
    if (wit?.type === 'witness') {
      expect(wit.category).toBe('reconnected');
      expect(wit.after?.nodeIds).toEqual([0, 1, 2, 3]);
    }
  });
});
