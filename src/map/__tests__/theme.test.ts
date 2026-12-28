import { describe, expect, it } from 'vitest';
import { computeMapTheme } from '../theme';
import type { SunState } from '../../types/geo';

function sun(altitudeDeg: number, azimuthDeg: number, season: 'summer' | 'winter' = 'summer'): SunState {
  return {
    season,
    minutes: 780,
    azimuthDeg,
    altitudeDeg,
    isDay: altitudeDeg > 0,
  };
}

describe('computeMapTheme', () => {
  it('matches Dawn keyframe exactly (morning, 8 deg)', () => {
    const theme = computeMapTheme(sun(8, 85));
    expect(theme.phase).toBe('dawn');
    expect(theme.isMorning).toBe(true);
    expect(theme.isNight).toBe(false);
    expect(theme.ground).toBe('#F4E9E3');
    expect(theme.water).toBe('#6FAFA6');
    expect(theme.park).toBe('#C3CFB4');
    expect(theme.road).toBe('#FFFAF6');
    expect(theme.sky).toBe('#A9C4CF');
    expect(theme.horizon).toBe('#F0C9BC');
    expect(theme.fog).toBe('#F2DDD4');
    expect(theme.lightColor).toBe('#FFD9C9');
    expect(theme.lightIntensity).toBeCloseTo(0.55, 5);
    expect(theme.shadowColor).toBe('#3D4A5C');
    expect(theme.shadowOpacity).toBeCloseTo(0.20, 5);
    expect(theme.rayOpacityCap).toBeGreaterThan(0);
    expect(theme.rayOpacityCap).toBeLessThanOrEqual(0.18);
    expect(theme.cirrusOpacityCap).toBeLessThanOrEqual(0.30);
  });

  it('matches Midday keyframe at or above 40 deg', () => {
    const theme = computeMapTheme(sun(81.3, 247.7));
    expect(theme.phase).toBe('day');
    expect(theme.ground).toBe('#F6F1E6');
    expect(theme.water).toBe('#2F9C95');
    expect(theme.park).toBe('#BFCCAA');
    expect(theme.road).toBe('#FFFDF8');
    expect(theme.sky).toBe('#8FC0DA');
    expect(theme.horizon).toBe('#E9F0EC');
    expect(theme.fog).toBe('#EEF0EA');
    expect(theme.lightColor).toBe('#FFFDF7');
    expect(theme.lightIntensity).toBeCloseTo(0.45, 5);
    expect(theme.shadowColor).toBe('#2B3A45');
    expect(theme.shadowOpacity).toBeCloseTo(0.20, 5);
    expect(theme.rayOpacityCap).toBe(0);
  });

  it('matches Golden keyframe exactly (afternoon, 10 deg)', () => {
    const theme = computeMapTheme(sun(10, 265));
    expect(theme.phase).toBe('golden');
    expect(theme.isMorning).toBe(false);
    expect(theme.ground).toBe('#F3E2C6');
    expect(theme.water).toBe('#3F877C');
    expect(theme.park).toBe('#C2BE8C');
    expect(theme.road).toBe('#FFF1D8');
    expect(theme.sky).toBe('#86A9BA');
    expect(theme.horizon).toBe('#F2B66B');
    expect(theme.fog).toBe('#EFD3A4');
    expect(theme.lightColor).toBe('#FFC374');
    expect(theme.lightIntensity).toBeCloseTo(0.65, 5);
    expect(theme.shadowColor).toBe('#3A2F3A');
    expect(theme.shadowOpacity).toBeCloseTo(0.28, 5);
    expect(theme.rayOpacityCap).toBeGreaterThan(0);
    expect(theme.rayOpacityCap).toBeLessThanOrEqual(0.18);
  });

  it('matches Twilight keyframe (-4 deg) with no shadows and switches to night below -6 deg', () => {
    const twi = computeMapTheme(sun(-4, 245, 'winter'));
    expect(twi.phase).toBe('twilight');
    expect(twi.isNight).toBe(false);
    expect(twi.ground).toBe('#1C2F31');
    expect(twi.water).toBe('#0F3A40');
    expect(twi.park).toBe('#243C32');
    expect(twi.road).toBe('#3A5052');
    expect(twi.sky).toBe('#0E2024');
    expect(twi.horizon).toBe('#C9825A');
    expect(twi.fog).toBe('#243A3D');
    expect(twi.lightColor).toBe('#7FA3A6');
    expect(twi.lightIntensity).toBeCloseTo(0.30, 5);
    expect(twi.shadowColor).toBeNull();
    expect(twi.shadowOpacity).toBe(0);
    expect(twi.rayOpacityCap).toBe(0);

    const night = computeMapTheme(sun(-6.5, 250, 'winter'));
    expect(night.phase).toBe('night');
    expect(night.isNight).toBe(true);
    expect(night.shadowColor).toBeNull();
    expect(night.shadowOpacity).toBe(0);
    expect(night.rayOpacityCap).toBe(0);
  });

  it('interpolates between Dawn and Midday and enforces ray/cirrus caps', () => {
    const mid = computeMapTheme(sun(24, 110));
    expect(mid.phase).toBe('dawn');
    expect(mid.lightIntensity).toBeCloseTo(0.5, 5);
    expect(mid.rayOpacityCap).toBeGreaterThan(0);
    expect(mid.rayOpacityCap).toBeLessThanOrEqual(0.18);
    expect(mid.cirrusOpacityCap).toBeLessThanOrEqual(0.30);

    const high = computeMapTheme(sun(25, 250));
    expect(high.rayOpacityCap).toBe(0);
    expect(high.phase).toBe('day');
  });
});
