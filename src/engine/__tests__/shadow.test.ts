import { describe, expect, it } from 'vitest';
import type { LocalPoint, SunPosition } from '../../types/geo';
import {
  HUB_NEAR_M,
  MAX_DETOUR,
  MIN_ALTITUDE_DEG,
  MODE_WEIGHTS,
  SAMPLE_STEP_M,
  SEASONS,
  SHADOW_CAP_M,
  SNAP_MAX_M,
  WALK_SPEED,
} from '../constants';
import { createProjection } from '../projection';
import { convexHull, isShadedBy, pointInRing, shadowOffset, type Footprint } from '../shadow';
import { dubaiDate, formatClock } from '../time';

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

describe('constants', () => {
  it('matches the locked specification values', () => {
    expect(WALK_SPEED).toBe(1.35);
    expect(MIN_ALTITUDE_DEG).toBe(5);
    expect(SHADOW_CAP_M).toBe(500);
    expect(SAMPLE_STEP_M).toBe(6);
    expect(SNAP_MAX_M).toBe(150);
    expect(HUB_NEAR_M).toBe(40);
    expect(MAX_DETOUR).toBe(1.6);

    expect(MODE_WEIGHTS.commuter).toEqual({
      sunPenalty: 1.2,
      acMultiplier: 0.85,
      hubMultiplier: 1,
      streakCapsSec: [Infinity],
    });
    expect(MODE_WEIGHTS.rider).toEqual({
      sunPenalty: 1.8,
      acMultiplier: 0.8,
      hubMultiplier: 0.85,
      streakCapsSec: [Infinity],
    });
    expect(MODE_WEIGHTS.heat).toEqual({
      sunPenalty: 3.5,
      acMultiplier: 0.7,
      hubMultiplier: 1,
      streakCapsSec: [90, 180, 300, Infinity],
    });

    expect(SEASONS.summer).toEqual({ year: 2027, month: 7, day: 15, heatScale: 1.0 });
    expect(SEASONS.winter).toEqual({ year: 2026, month: 12, day: 29, heatScale: 0.4 });
  });
});

describe('time', () => {
  it('converts Dubai UTC+4 wall clock to UTC instants regardless of viewer timezone', () => {
    expect(dubaiDate(2027, 7, 15, 960).toISOString()).toBe('2027-07-15T12:00:00.000Z');
    expect(dubaiDate(2026, 12, 29, 0).toISOString()).toBe('2026-12-28T20:00:00.000Z');
    expect(dubaiDate(2026, 12, 29, 540).toISOString()).toBe('2026-12-29T05:00:00.000Z');
    expect(dubaiDate(2026, 12, 29, 990).toISOString()).toBe('2026-12-29T12:30:00.000Z');
  });

  it('formats minutes after midnight as HH:MM', () => {
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(390)).toBe('06:30');
    expect(formatClock(745)).toBe('12:25');
    expect(formatClock(960)).toBe('16:00');
    expect(formatClock(1110)).toBe('18:30');
    expect(formatClock(1440)).toBe('00:00');
  });
});

describe('projection', () => {
  it('maps origin to [0, 0] and round-trips local metres accurately', () => {
    const origin = [55.1392, 25.0765] as const;
    const proj = createProjection(origin);
    expect(proj.toLocal(origin)).toEqual([0, 0]);
    expect(proj.toLngLat([0, 0])).toEqual(origin);

    const sample = [55.1492, 25.0865] as const;
    const [x, y] = proj.toLocal(sample);
    expect(x).toBeGreaterThan(1000);
    expect(x).toBeLessThan(1020);
    expect(y).toBeCloseTo(1113.1949, 3);

    const [lng, lat] = proj.toLngLat([x, y]);
    expect(lng).toBeCloseTo(sample[0], 10);
    expect(lat).toBeCloseTo(sample[1], 10);
  });
});

describe('shadowOffset', () => {
  it('clamps low altitude at 5 deg and caps shadow length at 500 m', () => {
    const lowSun: SunPosition = { azimuthDeg: 90, altitudeDeg: 1 };
    const [dxLow, dyLow] = shadowOffset(10, lowSun);
    const expectedLen = 10 / Math.tan((MIN_ALTITUDE_DEG * Math.PI) / 180);
    expect(dxLow).toBeCloseTo(-expectedLen, 6);
    expect(dyLow).toBeCloseTo(0, 6);

    const [dxCap, dyCap] = shadowOffset(200, lowSun);
    expect(dxCap).toBeCloseTo(-SHADOW_CAP_M, 6);
    expect(dyCap).toBeCloseTo(0, 6);
  });
});

describe('shadow geometry', () => {
  it('matches convex hull membership on 2,000 seeded points for a convex square', () => {
    const square: Footprint = {
      ring: [
        [0, 0],
        [20, 0],
        [20, 20],
        [0, 20],
      ],
      heightM: 25,
    };
    const sun: SunPosition = { azimuthDeg: 236, altitudeDeg: 30 };
    const [dx, dy] = shadowOffset(square.heightM, sun);
    const shifted = square.ring.map(([x, y]): LocalPoint => [x + dx, y + dy]);
    const hull = convexHull([...square.ring, ...shifted]);

    const xs = [...square.ring, ...shifted].map((p) => p[0]);
    const ys = [...square.ring, ...shifted].map((p) => p[1]);
    const minX = Math.min(...xs) - 10;
    const maxX = Math.max(...xs) + 10;
    const minY = Math.min(...ys) - 10;
    const maxY = Math.max(...ys) + 10;

    const rand = mulberry32(42);
    let shadedCount = 0;
    for (let i = 0; i < 2000; i++) {
      const p: LocalPoint = [minX + rand() * (maxX - minX), minY + rand() * (maxY - minY)];
      const ray = isShadedBy(p, sun, square);
      const inHull = pointInRing(p, hull);
      expect(ray).toBe(inHull);
      if (ray) shadedCount++;
    }
    expect(shadedCount).toBeGreaterThan(0);
    expect(shadedCount).toBeLessThan(2000);
  });

  it('keeps U-shaped footprint notch [15, 20] sunny with az 0, alt 60, h 4', () => {
    const uShape: Footprint = {
      ring: [
        [0, 0],
        [30, 0],
        [30, 30],
        [20, 30],
        [20, 10],
        [10, 10],
        [10, 30],
        [0, 30],
      ],
      heightM: 4,
    };
    const sun: SunPosition = { azimuthDeg: 0, altitudeDeg: 60 };
    const [dx, dy] = shadowOffset(uShape.heightM, sun);
    const hull = convexHull([
      ...uShape.ring,
      ...uShape.ring.map(([x, y]): LocalPoint => [x + dx, y + dy]),
    ]);
    const notch: LocalPoint = [15, 20];
    expect(pointInRing(notch, hull)).toBe(true);
    expect(isShadedBy(notch, sun, uShape)).toBe(false);
  });

  it('shades a point inside the U-shaped notch when a wall stands between it and the sun', () => {
    const uShape: Footprint = {
      ring: [
        [0, 0],
        [30, 0],
        [30, 30],
        [20, 30],
        [20, 10],
        [10, 10],
        [10, 30],
        [0, 30],
      ],
      heightM: 10,
    };
    const sunSouth: SunPosition = { azimuthDeg: 180, altitudeDeg: 45 };
    expect(isShadedBy([15, 15], sunSouth, uShape)).toBe(true);
    expect(isShadedBy([15, 25], sunSouth, uShape)).toBe(false);
  });
});
