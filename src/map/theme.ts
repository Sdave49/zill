import type { SunState } from '../types/geo';

export type DayPhase = 'night' | 'twilight' | 'dawn' | 'day' | 'golden';

export interface MapTheme {
  readonly phase: DayPhase;
  readonly isMorning: boolean;
  readonly isNight: boolean;
  readonly ground: string;
  readonly water: string;
  readonly park: string;
  readonly road: string;
  readonly sky: string;
  readonly horizon: string;
  readonly fog: string;
  readonly lightColor: string;
  readonly lightIntensity: number;
  readonly shadowColor: string | null;
  readonly shadowOpacity: number;
  readonly labelColor: string;
  readonly labelHalo: string;
  readonly rayOpacityCap: number;
  readonly cirrusOpacityCap: number;
}

interface Palette {
  readonly ground: string;
  readonly water: string;
  readonly park: string;
  readonly road: string;
  readonly sky: string;
  readonly horizon: string;
  readonly fog: string;
  readonly lightColor: string;
  readonly lightIntensity: number;
  readonly shadowColor: string;
  readonly shadowOpacity: number;
  readonly labelColor: string;
}

const DAWN_ALT_DEG = 8;
const GOLDEN_ALT_DEG = 10;
const MIDDAY_ALT_DEG = 40;
const TWILIGHT_ALT_DEG = -4;
const NIGHT_ALT_DEG = -6;

const DAWN: Palette = {
  ground: '#F4E9E3',
  water: '#6FAFA6',
  park: '#C3CFB4',
  road: '#FFFAF6',
  sky: '#A9C4CF',
  horizon: '#F0C9BC',
  fog: '#F2DDD4',
  lightColor: '#FFD9C9',
  lightIntensity: 0.55,
  shadowColor: '#3D4A5C',
  shadowOpacity: 0.20,
  labelColor: '#52635C',
};

const MIDDAY: Palette = {
  ground: '#F6F1E6',
  water: '#2F9C95',
  park: '#BFCCAA',
  road: '#FFFDF8',
  sky: '#8FC0DA',
  horizon: '#E9F0EC',
  fog: '#EEF0EA',
  lightColor: '#FFFDF7',
  lightIntensity: 0.45,
  shadowColor: '#2B3A45',
  shadowOpacity: 0.20,
  labelColor: '#52635C',
};

const GOLDEN: Palette = {
  ground: '#F3E2C6',
  water: '#3F877C',
  park: '#C2BE8C',
  road: '#FFF1D8',
  sky: '#86A9BA',
  horizon: '#F2B66B',
  fog: '#EFD3A4',
  lightColor: '#FFC374',
  lightIntensity: 0.65,
  shadowColor: '#3A2F3A',
  shadowOpacity: 0.28,
  labelColor: '#52635C',
};

const TWILIGHT: Palette = {
  ground: '#1C2F31',
  water: '#0F3A40',
  park: '#243C32',
  road: '#3A5052',
  sky: '#0E2024',
  horizon: '#C9825A',
  fog: '#243A3D',
  lightColor: '#7FA3A6',
  lightIntensity: 0.30,
  shadowColor: '#1C2F31',
  shadowOpacity: 0,
  labelColor: '#B8C7C2',
};

type RGB = readonly [number, number, number];

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function hexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '');
  const num = Number.parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbToHex(rgb: RGB): string {
  const r = clamp(Math.round(rgb[0]), 0, 255);
  const g = clamp(Math.round(rgb[1]), 0, 255);
  const b = clamp(Math.round(rgb[2]), 0, 255);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`.toUpperCase();
}

function lerpHex(a: string, b: string, t: number): string {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  return rgbToHex([lerp(ca[0], cb[0], t), lerp(ca[1], cb[1], t), lerp(ca[2], cb[2], t)]);
}

function lerpPalette(a: Palette, b: Palette, rawT: number): Palette {
  const t = clamp(rawT, 0, 1);
  return {
    ground: lerpHex(a.ground, b.ground, t),
    water: lerpHex(a.water, b.water, t),
    park: lerpHex(a.park, b.park, t),
    road: lerpHex(a.road, b.road, t),
    sky: lerpHex(a.sky, b.sky, t),
    horizon: lerpHex(a.horizon, b.horizon, t),
    fog: lerpHex(a.fog, b.fog, t),
    lightColor: lerpHex(a.lightColor, b.lightColor, t),
    lightIntensity: lerp(a.lightIntensity, b.lightIntensity, t),
    shadowColor: lerpHex(a.shadowColor, b.shadowColor, t),
    shadowOpacity: lerp(a.shadowOpacity, b.shadowOpacity, t),
    labelColor: lerpHex(a.labelColor, b.labelColor, t),
  };
}

function normalizeAzimuth(azimuthDeg: number): number {
  return ((azimuthDeg % 360) + 360) % 360;
}

/**
 * Pure mapping from SunState (suncalc 2.x degrees, clockwise from north) to
 * basemap, sky, lighting, shadow and overlay parameters per Step 2 spec A7.
 */
export function computeMapTheme(sun: SunState): MapTheme {
  const alt = sun.altitudeDeg;
  const az = normalizeAzimuth(sun.azimuthDeg);
  const isMorning = az < 180;
  const isNight = alt < NIGHT_ALT_DEG;

  const anchor = isMorning ? DAWN : GOLDEN;
  const anchorAlt = isMorning ? DAWN_ALT_DEG : GOLDEN_ALT_DEG;

  let palette: Palette;
  if (alt <= TWILIGHT_ALT_DEG) {
    palette = TWILIGHT;
  } else if (alt < anchorAlt) {
    palette = lerpPalette(TWILIGHT, anchor, (alt - TWILIGHT_ALT_DEG) / (anchorAlt - TWILIGHT_ALT_DEG));
  } else if (alt < MIDDAY_ALT_DEG) {
    palette = lerpPalette(anchor, MIDDAY, (alt - anchorAlt) / (MIDDAY_ALT_DEG - anchorAlt));
  } else {
    palette = MIDDAY;
  }

  let phase: DayPhase;
  if (isNight) {
    phase = 'night';
  } else if (alt < 0) {
    phase = 'twilight';
  } else if (alt < 25) {
    phase = isMorning ? 'dawn' : 'golden';
  } else {
    phase = 'day';
  }

  const hasShadows = sun.isDay && alt > 0 && palette.shadowOpacity > 0.001;

  // Rays appear only below 25 deg altitude and never exceed 0.18 opacity.
  let rayOpacityCap = 0;
  if (sun.isDay && alt > 0 && alt < 25) {
    const rise = clamp(alt / 6, 0, 1);
    const fall = clamp((25 - alt) / 10, 0, 1);
    rayOpacityCap = 0.18 * Math.min(rise, fall);
  }

  // Cirrus overlay is always capped at 0.30 opacity.
  const cirrusOpacityCap = isNight ? 0.14 : alt < 0 ? 0.20 : 0.30;

  return {
    phase,
    isMorning,
    isNight,
    ground: palette.ground,
    water: palette.water,
    park: palette.park,
    road: palette.road,
    sky: palette.sky,
    horizon: palette.horizon,
    fog: palette.fog,
    lightColor: palette.lightColor,
    lightIntensity: palette.lightIntensity,
    shadowColor: hasShadows ? palette.shadowColor : null,
    shadowOpacity: hasShadows ? palette.shadowOpacity : 0,
    labelColor: palette.labelColor,
    labelHalo: palette.ground,
    rayOpacityCap,
    cirrusOpacityCap,
  };
}

export interface RenderLook {
  readonly shadowColor: string | null;
  readonly shadowOpacity: number;
  readonly lightColor: string;
  readonly lightIntensity: number;
  readonly waterDeep: string;
  readonly waterRim: string;
  readonly fog: string;
  readonly fogGroundBlend: number;
  readonly horizonFogBlend: number;
  readonly skyHorizonBlend: number;
  readonly atmosphereBlend: number;
  readonly vignetteOpacity: number;
}

interface LookAnchor {
  readonly shadowColor: string;
  readonly shadowOpacity: number;
  readonly lightColor: string;
  readonly lightIntensity: number;
  readonly waterDeep: string;
  readonly waterRim: string;
  readonly fog: string;
  readonly fogGroundBlend: number;
  readonly horizonFogBlend: number;
  readonly skyHorizonBlend: number;
  readonly atmosphereBlend: number;
  readonly vignetteOpacity: number;
}

const LOOK_DAWN: LookAnchor = {
  shadowColor: '#2E3B4E',
  shadowOpacity: 0.36,
  lightColor: '#FFD3BA',
  lightIntensity: 0.72,
  waterDeep: '#44847E',
  waterRim: '#A5CFC7',
  fog: '#EFE0D6',
  fogGroundBlend: 0.62,
  horizonFogBlend: 0.68,
  skyHorizonBlend: 0.78,
  atmosphereBlend: 0.66,
  vignetteOpacity: 0.16,
};

const LOOK_MIDDAY: LookAnchor = {
  shadowColor: '#1E2E3C',
  shadowOpacity: 0.34,
  lightColor: '#FFF8EB',
  lightIntensity: 0.68,
  waterDeep: '#1E6F6B',
  waterRim: '#7EC4BA',
  fog: '#EAE8E0',
  fogGroundBlend: 0.54,
  horizonFogBlend: 0.64,
  skyHorizonBlend: 0.64,
  atmosphereBlend: 0.56,
  vignetteOpacity: 0.12,
};

const LOOK_GOLDEN: LookAnchor = {
  shadowColor: '#282436',
  shadowOpacity: 0.42,
  lightColor: '#FFC478',
  lightIntensity: 0.85,
  waterDeep: '#205B56',
  waterRim: '#7CB0A2',
  fog: '#EED2A5',
  fogGroundBlend: 0.64,
  horizonFogBlend: 0.72,
  skyHorizonBlend: 0.82,
  atmosphereBlend: 0.70,
  vignetteOpacity: 0.20,
};

const LOOK_TWILIGHT: LookAnchor = {
  shadowColor: '#1C2F31',
  shadowOpacity: 0,
  lightColor: '#86ACB2',
  lightIntensity: 0.36,
  waterDeep: '#0B2D33',
  waterRim: '#2E666B',
  fog: '#203538',
  fogGroundBlend: 0.68,
  horizonFogBlend: 0.68,
  skyHorizonBlend: 0.60,
  atmosphereBlend: 0.42,
  vignetteOpacity: 0.24,
};

function lerpLook(a: LookAnchor, b: LookAnchor, rawT: number): LookAnchor {
  const t = clamp(rawT, 0, 1);
  return {
    shadowColor: lerpHex(a.shadowColor, b.shadowColor, t),
    shadowOpacity: lerp(a.shadowOpacity, b.shadowOpacity, t),
    lightColor: lerpHex(a.lightColor, b.lightColor, t),
    lightIntensity: lerp(a.lightIntensity, b.lightIntensity, t),
    waterDeep: lerpHex(a.waterDeep, b.waterDeep, t),
    waterRim: lerpHex(a.waterRim, b.waterRim, t),
    fog: lerpHex(a.fog, b.fog, t),
    fogGroundBlend: lerp(a.fogGroundBlend, b.fogGroundBlend, t),
    horizonFogBlend: lerp(a.horizonFogBlend, b.horizonFogBlend, t),
    skyHorizonBlend: lerp(a.skyHorizonBlend, b.skyHorizonBlend, t),
    atmosphereBlend: lerp(a.atmosphereBlend, b.atmosphereBlend, t),
    vignetteOpacity: lerp(a.vignetteOpacity, b.vignetteOpacity, t),
  };
}

/**
 * Step 2.5 cinematic warm-key / cool-fill look derived from SunState, layered on top of
 * computeMapTheme() without altering its Step 2 keyframe contract.
 */
export function computeRenderLook(sun: SunState): RenderLook {
  const alt = sun.altitudeDeg;
  const isMorning = normalizeAzimuth(sun.azimuthDeg) < 180;
  const anchor = isMorning ? LOOK_DAWN : LOOK_GOLDEN;
  const anchorAlt = isMorning ? DAWN_ALT_DEG : GOLDEN_ALT_DEG;

  let look: LookAnchor;
  if (alt <= TWILIGHT_ALT_DEG) {
    look = LOOK_TWILIGHT;
  } else if (alt < anchorAlt) {
    look = lerpLook(LOOK_TWILIGHT, anchor, (alt - TWILIGHT_ALT_DEG) / (anchorAlt - TWILIGHT_ALT_DEG));
  } else if (alt < MIDDAY_ALT_DEG) {
    look = lerpLook(anchor, LOOK_MIDDAY, (alt - anchorAlt) / (MIDDAY_ALT_DEG - anchorAlt));
  } else {
    look = LOOK_MIDDAY;
  }

  const hasShadows = sun.isDay && alt > 0 && look.shadowOpacity > 0.001;
  return {
    shadowColor: hasShadows ? look.shadowColor : null,
    shadowOpacity: hasShadows ? look.shadowOpacity : 0,
    lightColor: look.lightColor,
    lightIntensity: look.lightIntensity,
    waterDeep: look.waterDeep,
    waterRim: look.waterRim,
    fog: look.fog,
    fogGroundBlend: look.fogGroundBlend,
    horizonFogBlend: look.horizonFogBlend,
    skyHorizonBlend: look.skyHorizonBlend,
    atmosphereBlend: look.atmosphereBlend,
    vignetteOpacity: look.vignetteOpacity,
  };
}
