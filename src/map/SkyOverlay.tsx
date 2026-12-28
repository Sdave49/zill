import { useImperativeHandle, useRef, type Ref } from 'react';
import type { SunState } from '../types/geo';
import { computeMapTheme, type MapTheme } from './theme';

export interface SkyOverlayHandle {
  update(sun: SunState, bearingDeg: number, pitchDeg: number, theme?: MapTheme): void;
}

export interface SkyOverlayProps {
  readonly ref?: Ref<SkyOverlayHandle>;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Shortest signed angle from b to a in [-180, 180]. */
function shortestAngleDeltaDeg(a: number, b: number): number {
  return ((((a - b) % 360) + 540) % 360) - 180;
}

interface CloudConfig {
  readonly id: string;
  readonly topPct: number;
  readonly widthPct: number;
  readonly heightPx: number;
  readonly durationSec: number;
  readonly delaySec: number;
  readonly baseOpacity: number;
}

// Cirrus base opacities sum visually low and the container band caps total opacity at <= 0.30.
const CLOUDS: readonly CloudConfig[] = [
  { id: 'c1', topPct: 3, widthPct: 40, heightPx: 42, durationSec: 112, delaySec: -18, baseOpacity: 0.95 },
  { id: 'c2', topPct: 10, widthPct: 30, heightPx: 30, durationSec: 88, delaySec: -52, baseOpacity: 0.78 },
  { id: 'c3', topPct: 16, widthPct: 46, heightPx: 36, durationSec: 140, delaySec: -94, baseOpacity: 0.68 },
  { id: 'c4', topPct: 6, widthPct: 26, heightPx: 26, durationSec: 98, delaySec: -6, baseOpacity: 0.60 },
];

/**
 * Pure GPU-composited atmospheric overlay synchronized imperatively with SunState and camera.
 * Enforces spec A7 limits: cirrus <= 0.30 opacity; rays <= 0.18 opacity and only below 25 deg.
 */
export function SkyOverlay({ ref }: SkyOverlayProps) {
  const sunRigRef = useRef<HTMLDivElement | null>(null);
  const bloomDayRef = useRef<HTMLDivElement | null>(null);
  const bloomWarmRef = useRef<HTMLDivElement | null>(null);
  const raysDayRef = useRef<HTMLDivElement | null>(null);
  const raysWarmRef = useRef<HTMLDivElement | null>(null);
  const tintDayRef = useRef<HTMLDivElement | null>(null);
  const tintWarmRef = useRef<HTMLDivElement | null>(null);
  const tintNightRef = useRef<HTMLDivElement | null>(null);
  const cloudsBandRef = useRef<HTMLDivElement | null>(null);
  const lastCloudBucketRef = useRef<string>('');

  useImperativeHandle(ref, () => ({
    update(sun: SunState, bearingDeg: number, pitchDeg: number, providedTheme?: MapTheme) {
      const sunRig = sunRigRef.current;
      const bloomDay = bloomDayRef.current;
      const bloomWarm = bloomWarmRef.current;
      const raysDay = raysDayRef.current;
      const raysWarm = raysWarmRef.current;
      const tintDay = tintDayRef.current;
      const tintWarm = tintWarmRef.current;
      const tintNight = tintNightRef.current;
      const cloudsBand = cloudsBandRef.current;
      if (
        !sunRig ||
        !bloomDay ||
        !bloomWarm ||
        !raysDay ||
        !raysWarm ||
        !tintDay ||
        !tintWarm ||
        !tintNight ||
        !cloudsBand
      ) {
        return;
      }

      const theme = providedTheme ?? computeMapTheme(sun);
      const pitchVis = smoothstep(14, 44, pitchDeg);
      const isNight = !sun.isDay || sun.altitudeDeg <= 0;
      const alt = sun.altitudeDeg;

      const deltaDeg = shortestAngleDeltaDeg(sun.azimuthDeg, bearingDeg);
      const absDelta = Math.abs(deltaDeg);
      const xPct = 50 + (deltaDeg / 48) * 50;

      const pitchLift = clamp((pitchDeg - 40) / 35, 0, 1);
      const altNorm = clamp(alt / 75, 0, 1);
      const yPct = clamp(24 + pitchLift * 10 - altNorm * 22, 4, 34);

      const fovFade = 1 - smoothstep(34, 88, absDelta);
      const rayOpacity = clamp(pitchVis * fovFade * theme.rayOpacityCap, 0, 0.18);
      const bloomOpacity = isNight ? 0 : pitchVis * fovFade * smoothstep(0, 7, alt) * 0.24;

      const warmth = 1 - smoothstep(12, 28, alt);
      const dayShare = 1 - warmth;

      sunRig.style.transform = `translate3d(${xPct.toFixed(2)}vw, ${yPct.toFixed(2)}vh, 0)`;

      bloomDay.style.opacity = (bloomOpacity * dayShare).toFixed(3);
      bloomWarm.style.opacity = (bloomOpacity * warmth).toFixed(3);

      raysDay.style.opacity = (rayOpacity * dayShare).toFixed(3);
      raysWarm.style.opacity = (rayOpacity * warmth).toFixed(3);

      tintNight.style.opacity = (isNight ? pitchVis * 0.55 : 0).toFixed(3);
      tintDay.style.opacity = (isNight ? 0 : pitchVis * dayShare * 0.5).toFixed(3);
      tintWarm.style.opacity = (isNight ? 0 : pitchVis * warmth * 0.55).toFixed(3);

      cloudsBand.style.opacity = clamp(pitchVis * theme.cirrusOpacityCap, 0, 0.30).toFixed(3);
      const bucket = theme.phase;
      if (bucket !== lastCloudBucketRef.current) {
        lastCloudBucketRef.current = bucket;
        const cloudColor =
          bucket === 'night' || bucket === 'twilight'
            ? 'rgb(127 163 166 / 0.55)'
            : bucket === 'golden'
              ? 'rgb(255 232 198 / 0.72)'
              : bucket === 'dawn'
                ? 'rgb(255 235 224 / 0.70)'
                : 'rgb(255 253 247 / 0.72)';
        cloudsBand.style.setProperty('--zill-cloud-color', cloudColor);
      }
    },
  }));

  return (
    <div
      aria-hidden="true"
      className="zill-sky-overlay pointer-events-none fixed inset-0 z-[1] overflow-hidden"
    >
      <div
        ref={tintDayRef}
        className="absolute inset-x-0 top-0 h-[36vh] opacity-0"
        style={{
          background:
            'linear-gradient(to bottom, rgb(143 192 218 / 0.24) 0%, rgb(143 192 218 / 0) 100%)',
        }}
      />
      <div
        ref={tintWarmRef}
        className="absolute inset-x-0 top-0 h-[36vh] opacity-0"
        style={{
          background:
            'linear-gradient(to bottom, rgb(242 182 107 / 0.28) 0%, rgb(242 182 107 / 0) 100%)',
        }}
      />
      <div
        ref={tintNightRef}
        className="absolute inset-x-0 top-0 h-[36vh] opacity-0"
        style={{
          background:
            'linear-gradient(to bottom, rgb(14 32 36 / 0.36) 0%, rgb(14 32 36 / 0) 100%)',
        }}
      />

      <div ref={cloudsBandRef} className="zill-clouds-band absolute inset-x-0 top-0 h-[32vh] opacity-0">
        {CLOUDS.map((cloud) => (
          <div
            key={cloud.id}
            className="zill-cloud"
            style={{
              top: `${cloud.topPct}%`,
              width: `${cloud.widthPct}vw`,
              height: `${cloud.heightPx}px`,
              animationDuration: `${cloud.durationSec}s`,
              animationDelay: `${cloud.delaySec}s`,
              opacity: cloud.baseOpacity,
            }}
          />
        ))}
      </div>

      <div
        ref={sunRigRef}
        className="absolute top-0 left-0 h-0 w-0 will-change-transform"
        style={{ transform: 'translate3d(50vw, 18vh, 0)' }}
      >
        <div ref={raysDayRef} className="zill-sun-rays zill-sun-rays-day opacity-0" />
        <div ref={raysWarmRef} className="zill-sun-rays zill-sun-rays-warm opacity-0" />
        <div ref={bloomDayRef} className="zill-sun-bloom zill-sun-bloom-day opacity-0" />
        <div ref={bloomWarmRef} className="zill-sun-bloom zill-sun-bloom-warm opacity-0" />
      </div>
    </div>
  );
}
