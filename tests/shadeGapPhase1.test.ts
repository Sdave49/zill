import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createRuntime } from '../src/engine/runtime';
import { optimizeCanopies } from '../src/engine/shadeGap/optimize';
import { SWEEP_MINUTES, sweepDay } from '../src/engine/shadeGap/sweepDay';
import type { OptimizeOptions, OptimizeResult } from '../src/engine/shadeGap/types';
import type { CoolingHub, ZoneDataset, ZoneId } from '../src/types/geo';
import type { ShadeGapResponse } from '../src/workers/shadeGap.protocol';
import { createShadeGapSession } from '../src/workers/shadeGap.session';

const read = <T>(name: string): T =>
  JSON.parse(readFileSync(join(process.cwd(), 'public', 'data', name), 'utf8')) as T;
const hubs = read<CoolingHub[]>('hubs.json');
const datasets = {
  marina: read<ZoneDataset>('marina.json'),
  downtown: read<ZoneDataset>('downtown.json'),
};

function optimize(zone: ZoneId, extra: Partial<OptimizeOptions> = {}): OptimizeResult {
  const gen = optimizeCanopies(createRuntime(datasets[zone], hubs), {
    season: 'summer',
    minutes: 780,
    capSec: 180,
    maxCanopies: 3,
    ...extra,
  });
  let step = gen.next();
  while (!step.done) step = gen.next();
  return step.value;
}

function harness(zone: ZoneId) {
  const posted: ShadeGapResponse[] = [];
  const queue: { run: () => void; cancelled: boolean }[] = [];
  const session = createShadeGapSession({
    post: (message) => posted.push(message),
    schedule: (run) => {
      const task = { run, cancelled: false };
      queue.push(task);
      return () => {
        task.cancelled = true;
      };
    },
    loadZoneData: async () => ({ dataset: datasets[zone], hubs }),
  });
  const runNext = () => {
    const task = queue.shift();
    if (task && !task.cancelled) task.run();
  };
  const flush = () => {
    while (queue.length > 0) runNext();
  };
  return { posted, session, runNext, flush };
}

describe('Phase 1 on real data', () => {
  it.each([
    ['marina', [136, 70, 94]],
    ['downtown', [73, 55, 68]],
  ] as const)(
    'keeps %s defaults with empty exclusions, then honours an exclusion',
    (zone, expected) => {
      const free = optimize(zone, { excludedEdgeIndices: [] });
      expect([
        free.noCap.reachableCount,
        free.baseline.reachableCount,
        free.finalReach.reachableCount,
      ]).toEqual(expected);

      const top = free.canopies[0]!.edgeIndex;
      const blocked = optimize(zone, { excludedEdgeIndices: new Set([top]) });
      const chosen = blocked.canopies.map((c) => c.edgeIndex);
      expect(chosen).not.toContain(top);
      expect(blocked.excludedEdgeIndices).toEqual([top]);

      for (const result of [free, blocked]) {
        expect(result.topAlternatives.length).toBeGreaterThan(0);
        expect(result.topAlternatives.length).toBeLessThanOrEqual(5);
        for (const alt of result.topAlternatives) {
          expect(alt.lengthM).toBeGreaterThanOrEqual(20);
          expect(alt.lengthM).toBeLessThanOrEqual(60);
          expect(alt.potentialGain).toBeGreaterThan(0);
          expect(result.canopies.map((c) => c.edgeIndex)).not.toContain(alt.edgeIndex);
          expect(result.excludedEdgeIndices).not.toContain(alt.edgeIndex);
        }
      }
    },
    60_000,
  );

  it('sweeps six hours identically to evaluate and flags Downtown 08:00', async () => {
    const edgeIndices = [469, 447, 2239];
    const { posted, session, flush } = harness('downtown');
    await session.handleMessage({ type: 'init', requestId: 1, zone: 'downtown' });
    const request = { season: 'summer', capSec: 180, edgeIndices } as const;
    await session.handleMessage({ type: 'sweepDay', requestId: 2, ...request });
    flush();
    const done = posted.find((m) => m.type === 'sweepDay');
    if (done?.type !== 'sweepDay') throw new Error('no sweep result');
    expect(done.hours.map((h) => h.minutes)).toEqual(SWEEP_MINUTES);
    expect(done.hours).toEqual(sweepDay(createRuntime(datasets.downtown, hubs), request));

    for (const hour of done.hours) {
      await session.handleMessage({
        type: 'evaluate',
        requestId: 100 + hour.minutes,
        minutes: hour.minutes,
        ...request,
      });
      const single = posted.at(-1)!;
      if (single.type !== 'evaluate') throw new Error('no evaluate result');
      expect([hour.noCap, hour.baseline, hour.withCanopies]).toEqual([
        single.noCapCount,
        single.baselineCount,
        single.totalReachable,
      ]);
    }
    expect(done.hours[0]?.closedIndoorEdges).toBeGreaterThan(0);
    expect(done.hours[0]?.assumedHoursNote).toContain('08:00');
    expect(done.hours[3]).toMatchObject({ noCap: 73, baseline: 55, withCanopies: 68, gained: 13 });
    expect(done.hours[3]?.assumedHoursNote).toBeNull();
  }, 60_000);

  it('cancels a sweep between hours with no stale replies', async () => {
    const { posted, session, runNext, flush } = harness('downtown');
    await session.handleMessage({ type: 'init', requestId: 1, zone: 'downtown' });
    await session.handleMessage({
      type: 'sweepDay',
      requestId: 2,
      season: 'summer',
      capSec: 180,
      edgeIndices: [],
    });
    runNext();
    await session.handleMessage({ type: 'cancel', requestId: 2 });
    flush();
    expect(posted.filter((m) => m.requestId === 2).map((m) => m.type)).toEqual([
      'sweepProgress',
      'cancelled',
    ]);
  }, 60_000);
});
