import type { LightSpecification, SkySpecification } from 'maplibre-gl';
import type { SunState } from '../types/geo';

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
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function lerpHex(a: string, b: string, t: number): string {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  return rgbToHex([lerp(ca[0], cb[0], t), lerp(ca[1], cb[1], t), lerp(ca[2], cb[2], t)]);
}

interface ColorStop {
  readonly alt: number;
  readonly hex: string;
}

interface NumberStop {
  readonly alt: number;
  readonly val: number;
}

function sampleColor(stops: readonly ColorStop[], altDeg: number): string {
  if (altDeg <= stops[0]!.alt) return stops[0]!.hex;
  for (let i = 1; i < stops.length; i++) {
    const prev = stops[i - 1]!;
    const next = stops[i]!;
    if (altDeg <= next.alt) {
      const t = (altDeg - prev.alt) / (next.alt - prev.alt);
      return lerpHex(prev.hex, next.hex, t);
    }
  }
  return stops[stops.length - 1]!.hex;
}

function sampleNumber(stops: readonly NumberStop[], altDeg: number): number {
  if (altDeg <= stops[0]!.alt) return stops[0]!.val;
  for (let i = 1; i < stops.length; i++) {
    const prev = stops[i - 1]!;
    const next = stops[i]!;
    if (altDeg <= next.alt) {
      const t = (altDeg - prev.alt) / (next.alt - prev.alt);
      return lerp(prev.val, next.val, t);
    }
  }
  return stops[stops.length - 1]!.val;
}

// Natural deep slate-navy at night (no purple/indigo neon), warm golden horizon below 22 deg,
// crisp desert azure at midday.
const SKY_COLORS: readonly ColorStop[] = [
  { alt: -12, hex: '#142238' },
  { alt: -4, hex: '#1E3452' },
  { alt: 2, hex: '#436996' },
  { alt: 10, hex: '#5D8FC7' },
  { alt: 22, hex: '#5B96D9' },
  { alt: 40, hex: '#4F90DC' },
];

const HORIZON_COLORS: readonly ColorStop[] = [
  { alt: -12, hex: '#223654' },
  { alt: -4, hex: '#395273' },
  { alt: 2, hex: '#E6AE7B' },
  { alt: 10, hex: '#F3CB94' },
  { alt: 22, hex: '#F2DFC2' },
  { alt: 38, hex: '#DCEAF6' },
];

const FOG_COLORS: readonly ColorStop[] = [
  { alt: -12, hex: '#1C2D47' },
  { alt: -4, hex: '#304663' },
  { alt: 2, hex: '#DCB99A' },
  { alt: 10, hex: '#F0DFC2' },
  { alt: 22, hex: '#F0ECE2' },
  { alt: 38, hex: '#E8ECEF' },
];

const SKY_HORIZON_BLENDS: readonly NumberStop[] = [
  { alt: -12, val: 0.52 },
  { alt: 2, val: 0.82 },
  { alt: 18, val: 0.72 },
  { alt: 40, val: 0.58 },
];

const ATMOSPHERE_BLENDS: readonly NumberStop[] = [
  { alt: -12, val: 0.34 },
  { alt: 2, val: 0.68 },
  { alt: 18, val: 0.62 },
  { alt: 40, val: 0.48 },
];

const LIGHT_COLORS: readonly ColorStop[] = [
  { alt: -4, hex: '#8FA4C2' },
  { alt: 0, hex: '#A9BBD2' },
  { alt: 4, hex: '#FFE6BD' },
  { alt: 18, hex: '#FFE6BD' },
  { alt: 26, hex: '#FFF4E0' },
  { alt: 34, hex: '#FFFFFF' },
];

export function computeSkySpec(sun: SunState): SkySpecification {
  const alt = sun.altitudeDeg;
  return {
    'sky-color': sampleColor(SKY_COLORS, alt),
    'horizon-color': sampleColor(HORIZON_COLORS, alt),
    'fog-color': sampleColor(FOG_COLORS, alt),
    'fog-ground-blend': alt < 0 ? 0.62 : 0.42,
    'horizon-fog-blend': alt < 0 ? 0.58 : 0.48,
    'sky-horizon-blend': sampleNumber(SKY_HORIZON_BLENDS, alt),
    'atmosphere-blend': sampleNumber(ATMOSPHERE_BLENDS, alt),
  };
}

export function computeLightSpec(sun: SunState): LightSpecification {
  const azimuth = ((sun.azimuthDeg % 360) + 360) % 360;
  const polar = Math.max(10, 90 - Math.max(sun.altitudeDeg, 0));
  const color = sun.isDay ? sampleColor(LIGHT_COLORS, sun.altitudeDeg) : '#8FA4C2';
  return {
    anchor: 'map',
    position: [1.5, azimuth, polar],
    color,
    intensity: 0.72,
  };
}
