import { useId } from 'react';
import { formatClock } from '../engine/time';
import { COPY } from './copy';

const SLIDER_MIN = 390;
const SLIDER_MAX = 1110;
const SLIDER_STEP = 5;
const SLIDER_SPAN = SLIDER_MAX - SLIDER_MIN;

function clampPct(minutes: number): number {
  const pct = ((minutes - SLIDER_MIN) / SLIDER_SPAN) * 100;
  return Math.min(100, Math.max(0, pct));
}

export interface SunSliderProps {
  readonly minutes: number;
  readonly sunriseMin: number;
  readonly sunsetMin: number;
  readonly onChange: (minutes: number) => void;
}

export function SunSlider({ minutes, sunriseMin, sunsetMin, onChange }: SunSliderProps) {
  const inputId = useId();
  const risePct = clampPct(sunriseMin);
  const setPct = clampPct(sunsetMin);
  const clockText = formatClock(minutes);

  const trackBackground = `linear-gradient(to right,
    color-mix(in srgb, var(--color-shade) 34%, var(--color-line)) 0%,
    color-mix(in srgb, var(--color-shade) 34%, var(--color-line)) ${risePct.toFixed(2)}%,
    color-mix(in srgb, var(--color-sun) 26%, var(--color-line)) ${risePct.toFixed(2)}%,
    color-mix(in srgb, var(--color-sun) 26%, var(--color-line)) ${setPct.toFixed(2)}%,
    color-mix(in srgb, var(--color-shade) 34%, var(--color-line)) ${setPct.toFixed(2)}%,
    color-mix(in srgb, var(--color-shade) 34%, var(--color-line)) 100%)`;

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={inputId} className="text-xs leading-4 font-medium text-muted">
          {COPY.sliderLabel}
        </label>
        <output
          htmlFor={inputId}
          className="font-mono text-sm leading-5 font-semibold text-ink tabular-nums"
        >
          {clockText}
        </output>
      </div>
      <div className="relative flex h-6 items-center">
        <input
          id={inputId}
          type="range"
          min={SLIDER_MIN}
          max={SLIDER_MAX}
          step={SLIDER_STEP}
          value={minutes}
          aria-valuetext={clockText}
          onChange={(event) => onChange(Number(event.currentTarget.value))}
          className="zill-slider w-full cursor-pointer"
          style={{ background: trackBackground }}
        />
      </div>
    </div>
  );
}
