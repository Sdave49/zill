import { describe, expect, it } from 'vitest';
import type { LngLat, LocalPoint, SunState, WalkEdge } from '../../types/geo';
import { createExposureCache, summariseSamples } from '../exposure';
import { isInSeason, isOpen } from '../hours';
import { createProjection } from '../projection';
import { createRuntime } from '../runtime';
import { isShadedBy, type Footprint } from '../shadow';
import { buildShadowPolygons } from '../shadowLayer';
import { getSunState } from '../solar';
import { createBuildingIndex } from '../spatialIndex';

describe('summariseSamples', () => {
  it('matches the worked example [1,1,0,1,1] over 67.5 m', () => {
    const result = summariseSamples(67.5, [true, true, false, true, true]);
    expect(result.sunSec).toBeCloseTo(40, 10);
    expect(result.leadSunSec).toBeCloseTo(20, 10);
    expect(result.trailSunSec).toBeCloseTo(20, 10);
    expect(result.maxSunRunSec).toBeCloseTo(20, 10);
    expect(result.allSun).toBe(false);
  });

  it('handles all-sun, all-shade, and asymmetric streaks', () => {
    const allSun = summariseSamples(27, [true, true]);
    expect(allSun.sunSec).toBeCloseTo(20, 10);
    expect(allSun.leadSunSec).toBeCloseTo(20, 10);
    expect(allSun.trailSunSec).toBeCloseTo(20, 10);
    expect(allSun.maxSunRunSec).toBeCloseTo(20, 10);
    expect(allSun.allSun).toBe(true);

    const allShade = summariseSamples(27, [false, false]);
    expect(allShade).toEqual({
      sunSec: 0,
      leadSunSec: 0,
      trailSunSec: 0,
      maxSunRunSec: 0,
      allSun: false,
    });

    const asymmetric = summariseSamples(54, [true, false, true, true]);
    expect(asymmetric.sunSec).toBeCloseTo(30, 10);
    expect(asymmetric.leadSunSec).toBeCloseTo(10, 10);
    expect(asymmetric.trailSunSec).toBeCloseTo(20, 10);
    expect(asymmetric.maxSunRunSec).toBeCloseTo(20, 10);
    expect(asymmetric.allSun).toBe(false);
  });
});

describe('hours', () => {
  it('evaluates null, daytime, and overnight opening hours', () => {
    expect(isOpen(null, 0)).toBe(true);
    expect(isOpen({ openMin: 600, closeMin: 1380 }, 599)).toBe(false);
    expect(isOpen({ openMin: 600, closeMin: 1380 }, 600)).toBe(true);
    expect(isOpen({ openMin: 600, closeMin: 1380 }, 1379)).toBe(true);
    expect(isOpen({ openMin: 600, closeMin: 1380 }, 1380)).toBe(false);
    expect(isOpen({ openMin: 1320, closeMin: 120 }, 1350)).toBe(true);
    expect(isOpen({ openMin: 1320, closeMin: 120 }, 60)).toBe(true);
    expect(isOpen({ openMin: 1320, closeMin: 120 }, 600)).toBe(false);
  });

  it('evaluates seasonal months against season date', () => {
    expect(isInSeason(null, 'summer')).toBe(true);
    expect(isInSeason(null, 'winter')).toBe(true);
    expect(isInSeason([6, 7, 8, 9], 'summer')).toBe(true);
    expect(isInSeason([6, 7, 8, 9], 'winter')).toBe(false);
    expect(isInSeason([11, 12, 1, 2], 'winter')).toBe(true);
    expect(isInSeason([11, 12, 1, 2], 'summer')).toBe(false);
  });
});

describe('spatialIndex', () => {
  const footprints: readonly Footprint[] = [
    {
      ring: [
        [20, -10],
        [40, -10],
        [40, 10],
        [20, 10],
      ],
      heightM: 40,
    },
    {
      ring: [
        [100, 100],
        [120, 100],
        [120, 120],
        [100, 120],
      ],
      heightM: 12,
    },
    {
      ring: [
        [-40, -20],
        [-10, -20],
        [-10, 10],
        [-20, 10],
        [-20, -10],
        [-30, -10],
        [-30, 10],
        [-40, 10],
      ],
      heightM: 4,
    },
  ];

  it('matches brute-force isShadedBy checks and returns false at night', () => {
    const index = createBuildingIndex(footprints);
    expect(index.maxHeightM).toBe(40);

    const morningSun: SunState = { season: 'summer', minutes: 540, azimuthDeg: 90, altitudeDeg: 45, isDay: true };
    const nightSun: SunState = { season: 'winter', minutes: 1080, azimuthDeg: 260, altitudeDeg: -10, isDay: false };

    const probes: readonly LocalPoint[] = [
      [0, 0],
      [10, 0],
      [25, 0],
      [-25, 0],
      [110, 110],
      [90, 110],
      [200, 200],
    ];

    for (const p of probes) {
      const expected = footprints.some((b) => isShadedBy(p, morningSun, b));
      expect(index.isShaded(p, morningSun)).toBe(expected);
      expect(index.isShaded(p, nightSun)).toBe(false);
    }
    expect(index.isShaded([0, 0], morningSun)).toBe(true);
    expect(index.candidatesForPoint([0, 0], nightSun)).toEqual([]);
  });
});

describe('exposureCache', () => {
  it('reverses samples, skips building tests for indoor/covered/night, and evicts after 24 keys', () => {
    const localNodes: readonly LocalPoint[] = [
      [0, 0],
      [30, 0],
      [60, 0],
    ];
    const edges: readonly WalkEdge[] = [
      { a: 0, b: 1, lengthM: 30, cover: 'open', stairs: false, hours: null, name: null },
      { a: 1, b: 2, lengthM: 30, cover: 'indoor-ac', stairs: false, hours: null, name: null },
      { a: 0, b: 2, lengthM: 60, cover: 'covered', stairs: false, hours: null, name: null },
    ];
    // Building blocks the left half (x in [0, 15]) from the east sun.
    const index = createBuildingIndex([
      {
        ring: [
          [16, -20],
          [20, -20],
          [20, 20],
          [16, 20],
        ],
        heightM: 30,
      },
    ]);
    const cache = createExposureCache(localNodes, edges, index);
    const sun: SunState = { season: 'summer', minutes: 540, azimuthDeg: 90, altitudeDeg: 45, isDay: true };
    const night: SunState = { season: 'winter', minutes: 1080, azimuthDeg: 250, altitudeDeg: -5, isDay: false };

    const fwd = cache.getExposure(0, true, sun);
    const rev = cache.getExposure(0, false, sun);
    expect(fwd.sunSec).toBeCloseTo(rev.sunSec, 10);
    expect(fwd.leadSunSec).toBeCloseTo(rev.trailSunSec, 10);
    expect(fwd.trailSunSec).toBeCloseTo(rev.leadSunSec, 10);
    expect(fwd.allSun).toBe(false);
    expect(fwd.sunSec).toBeGreaterThan(0);

    expect(cache.getExposure(1, true, sun).sunSec).toBe(0);
    expect(cache.getExposure(2, true, sun).sunSec).toBe(0);
    expect(cache.getExposure(0, true, night).sunSec).toBe(0);
    expect(cache.getSamples(1, true, sun).every((s) => !s)).toBe(true);

    // Fill cache to 26 total keys and verify cap at 24.
    for (let k = 0; k < 25; k++) {
      cache.getExposure(0, true, { ...sun, minutes: 400 + k * 5 });
    }
    expect(cache.keyCount()).toBe(24);
  });
});

describe('shadowLayer', () => {
  it('returns empty polygons at night and convex polygons in daytime', () => {
    const center: LngLat = [55.1392, 25.0765];
    const proj = createProjection(center);
    const runtime = createRuntime(
      {
        version: 1,
        meta: {
          id: 'marina',
          label: 'Test',
          bbox: [55.13, 25.07, 55.15, 25.08],
          center,
          extractedAt: '2026-12-27T00:00:00Z',
          source: 'OpenStreetMap',
          buildingCount: 1,
          nodeCount: 2,
          edgeCount: 1,
          defaultHeightShare: 0,
        },
        nodes: [proj.toLngLat([0, 0]), proj.toLngLat([10, 0])],
        edges: [{ a: 0, b: 1, lengthM: 10, cover: 'open', stairs: false, hours: null, name: null }],
        buildings: [
          {
            id: 'b1',
            ring: [
              proj.toLngLat([0, 0]),
              proj.toLngLat([10, 0]),
              proj.toLngLat([10, 10]),
              proj.toLngLat([0, 10]),
            ],
            heightM: 30,
            heightSource: 'height',
          },
        ],
      },
      [],
    );

    const daySun = getSunState('summer', 960, center);
    const nightSun = getSunState('winter', 1080, center);

    expect(buildShadowPolygons(runtime, nightSun)).toEqual([]);
    const polygons = buildShadowPolygons(runtime, daySun);
    expect(polygons.length).toBe(1);
    expect(polygons[0]!.length).toBeGreaterThanOrEqual(4);
  });
});
