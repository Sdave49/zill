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
  readonly onCommit?: () => void;
  readonly compact?: boolean;
}

export function SunSlider({
  minutes,
  sunriseMin,
  sunsetMin,
  onChange,
  onCommit,
  compact = false,
}: SunSliderProps) {
  const inputId = useId();
  const risePct = clampPct(sunriseMin);
  const setPct = clampPct(sunsetMin);
  const clockText = formatClock(minutes);

  const trackBackground = `linear-gradient(to right,
    rgb(43 58 69 / 0.28) 0%,
    rgb(43 58 69 / 0.28) ${risePct.toFixed(2)}%,
    rgb(226 174 72 / 0.36) ${risePct.toFixed(2)}%,
    rgb(226 174 72 / 0.36) ${setPct.toFixed(2)}%,
    rgb(43 58 69 / 0.28) ${setPct.toFixed(2)}%,
    rgb(43 58 69 / 0.28) 100%)`;

  if (compact) {
    return (
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <label htmlFor={inputId} className="sr-only">
          {COPY.sliderLabel}
        </label>
        <span className="hidden shrink-0 font-mono text-[11px] leading-4 text-muted tabular-nums sm:inline">
          06:30
        </span>
        <div className="relative flex h-[44px] min-w-0 flex-1 items-center sm:h-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-1/2 h-[4px] -translate-y-1/2 rounded-[2px] border border-hairline"
            style={{ background: trackBackground }}
          />
          <input
            id={inputId}
            type="range"
            min={SLIDER_MIN}
            max={SLIDER_MAX}
            step={SLIDER_STEP}
            value={minutes}
            aria-valuetext={clockText}
            onChange={(event) => onChange(Number(event.currentTarget.value))}
            onPointerUp={onCommit}
            onPointerCancel={onCommit}
            onKeyUp={onCommit}
            className="zill-slider relative z-10 h-[44px] w-full cursor-pointer sm:h-6"
          />
        </div>
        <span className="hidden shrink-0 font-mono text-[11px] leading-4 text-muted tabular-nums sm:inline">
          18:30
        </span>
        <output
          htmlFor={inputId}
          className="w-[46px] shrink-0 text-right font-mono text-[13px] leading-5 font-medium text-ink tabular-nums"
        >
          {clockText}
        </output>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={inputId} className="text-[11px] leading-4 font-normal text-muted">
          {COPY.sliderLabel}
        </label>
        <output
          htmlFor={inputId}
          className="font-mono text-[13px] leading-5 font-medium text-ink tabular-nums"
        >
          {clockText}
        </output>
      </div>
      <div className="relative flex h-6 items-center max-[899px]:h-[44px]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 h-[4px] -translate-y-1/2 rounded-[2px] border border-hairline"
          style={{ background: trackBackground }}
        />
        <input
          id={inputId}
          type="range"
          min={SLIDER_MIN}
          max={SLIDER_MAX}
          step={SLIDER_STEP}
          value={minutes}
          aria-valuetext={clockText}
          onChange={(event) => onChange(Number(event.currentTarget.value))}
          onPointerUp={onCommit}
          onPointerCancel={onCommit}
          onKeyUp={onCommit}
          className="zill-slider relative z-10 h-6 w-full cursor-pointer max-[899px]:h-[44px]"
        />
      </div>
    </div>
  );
}
