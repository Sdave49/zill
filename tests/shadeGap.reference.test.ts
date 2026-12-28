import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createRuntime } from '../src/engine/runtime';
import { optimizeCanopies } from '../src/engine/shadeGap/optimize';
import type { OptimizeResult } from '../src/engine/shadeGap/types';
import type { CoolingHub, ZoneDataset, ZoneId } from '../src/types/geo';

const DATA_DIR = join(process.cwd(), 'public', 'data');

function loadRealRuntime(zoneId: ZoneId) {
  const dataset = JSON.parse(readFileSync(join(DATA_DIR, `${zoneId}.json`), 'utf8')) as ZoneDataset;
  const hubs = JSON.parse(readFileSync(join(DATA_DIR, 'hubs.json'), 'utf8')) as CoolingHub[];
  return createRuntime(dataset, hubs);
}

function runOptimizer(zoneId: ZoneId, allowRevisit: boolean): OptimizeResult {
  const rt = loadRealRuntime(zoneId);
  const gen = optimizeCanopies(rt, {
    season: 'summer',
    minutes: 780,
    capSec: 180,
    minCanopyM: 20,
    maxCanopies: 3,
    allowRevisit,
  });
  let step = gen.next();
  while (!step.done) {
    step = gen.next();
  }
  return step.value;
}

describe('shadeGap reference numbers (summer 13:00, cap 180 s)', () => {
  it('matches Marina reference with allowRevisit false', () => {
    const res = runOptimizer('marina', false);
    const counted = res.baseline.totalDestinations - res.baseline.notCountedCount;
    expect(res.stoppedReason).not.toBe('regression');
    expect(counted).toBe(507);
    expect(res.noCap.reachableCount).toBe(136);
    expect(res.baseline.reachableCount).toBe(70);
    expect(res.canopies.map((c) => c.totalReachable)).toEqual([82, 88, 94]);
    expect(res.canopies[2]?.cumulativeMetres).toBeCloseTo(94.8, 0);
  }, 60_000);

  it('matches Marina reference with allowRevisit true', () => {
    const res = runOptimizer('marina', true);
    const counted = res.baseline.totalDestinations - res.baseline.notCountedCount;
    expect(res.stoppedReason).not.toBe('regression');
    expect(counted).toBe(507);
    expect(res.noCap.reachableCount).toBe(136);
    expect(res.baseline.reachableCount).toBe(76);
    expect(res.canopies.map((c) => c.totalReachable)).toEqual([89, 97, 103]);
    expect(res.canopies[2]?.cumulativeMetres).toBeCloseTo(84.9, 0);
  }, 60_000);

  it('matches Downtown reference with allowRevisit false', () => {
    const res = runOptimizer('downtown', false);
    const counted = res.baseline.totalDestinations - res.baseline.notCountedCount;
    expect(res.stoppedReason).not.toBe('regression');
    expect(counted).toBe(492);
    expect(res.noCap.reachableCount).toBe(73);
    expect(res.baseline.reachableCount).toBe(55);
    expect(res.canopies.map((c) => c.totalReachable)).toEqual([63, 66, 68]);
  }, 60_000);

  it('matches Downtown reference with allowRevisit true', () => {
    const res = runOptimizer('downtown', true);
    const counted = res.baseline.totalDestinations - res.baseline.notCountedCount;
    expect(res.stoppedReason).not.toBe('regression');
    expect(counted).toBe(492);
    expect(res.noCap.reachableCount).toBe(73);
    expect(res.baseline.reachableCount).toBe(56);
    expect(res.canopies.map((c) => c.totalReachable)).toEqual([64, 67, 69]);
  }, 60_000);
});
