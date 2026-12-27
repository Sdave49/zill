import { describe, expect, it } from 'vitest';
import type { LngLat, SeasonId } from '../../types/geo';
import { shadowOffset } from '../shadow';
import { getDaylight, getSunState, sunAtInstant } from '../solar';
import { dubaiDate } from '../time';

const MARINA_CENTER: LngLat = [55.1392, 25.0765];

interface WorkedRow {
  label: string;
  season: SeasonId;
  minutes: number;
  expectedDx: number;
  expectedDy: number;
  dxSign: -1 | 0 | 1;
  dySign?: -1 | 0 | 1;
}

const WORKED_CHECKS: readonly WorkedRow[] = [
  { label: 'Jul 15 09:00', season: 'summer', minutes: 9 * 60, expectedDx: -32, expectedDy: -4, dxSign: -1 },
  { label: 'Jul 15 16:00', season: 'summer', minutes: 16 * 60, expectedDx: 34, expectedDy: -5, dxSign: 1 },
  { label: 'Jul 15 12:25', season: 'summer', minutes: 12 * 60 + 25, expectedDx: 0, expectedDy: 2, dxSign: 0 },
  { label: 'Dec 29 09:00', season: 'winter', minutes: 9 * 60, expectedDx: -58, expectedDy: 50, dxSign: -1, dySign: 1 },
  { label: 'Dec 29 16:30', season: 'winter', minutes: 16 * 60 + 30, expectedDx: 110, expectedDy: 73, dxSign: 1, dySign: 1 },
];

describe('solar worked checks (h = 30 m)', () => {
  for (const row of WORKED_CHECKS) {
    it(`${row.label} matches shadow direction and offset within 3 m`, () => {
      const sun = getSunState(row.season, row.minutes, MARINA_CENTER);
      const [dx, dy] = shadowOffset(30, sun);

      expect(sun.isDay).toBe(true);
      if (row.dxSign < 0) expect(dx).toBeLessThan(0);
      if (row.dxSign > 0) expect(dx).toBeGreaterThan(0);
      if (row.dySign !== undefined && row.dySign > 0) expect(dy).toBeGreaterThan(0);

      expect(Math.abs(dx - row.expectedDx)).toBeLessThanOrEqual(3);
      expect(Math.abs(dy - row.expectedDy)).toBeLessThanOrEqual(3);
    });
  }
});

describe('sunAtInstant and daylight', () => {
  it('matches getSunState for the same Dubai instant', () => {
    const instant = dubaiDate(2027, 7, 15, 960);
    const pos = sunAtInstant(instant, MARINA_CENTER);
    const state = getSunState('summer', 960, MARINA_CENTER);
    expect(state.azimuthDeg).toBe(pos.azimuthDeg);
    expect(state.altitudeDeg).toBe(pos.altitudeDeg);
    expect(state.season).toBe('summer');
    expect(state.minutes).toBe(960);
    expect(state.isDay).toBe(true);
  });

  it('marks December 06:30 and 18:00 as night', () => {
    expect(getSunState('winter', 6 * 60 + 30, MARINA_CENTER).isDay).toBe(false);
    expect(getSunState('winter', 18 * 60, MARINA_CENTER).isDay).toBe(false);
    const winterDay = getDaylight('winter', MARINA_CENTER);
    expect(winterDay.sunriseMin).toBeGreaterThan(6 * 60 + 30);
    expect(winterDay.sunsetMin).toBeLessThan(18 * 60);

    const summerDay = getDaylight('summer', MARINA_CENTER);
    expect(summerDay.sunriseMin).toBeLessThan(6 * 60 + 30);
    expect(summerDay.sunsetMin).toBeGreaterThan(18 * 60 + 30);
  });
});
