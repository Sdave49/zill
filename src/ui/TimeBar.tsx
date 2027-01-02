import { useId, type ReactNode } from 'react';
import type { SeasonId } from '../types/geo';
import { COPY } from './copy';
import { PlayDayButton } from './PlayDayButton';
import { SeasonToggle } from './SeasonToggle';
import { SunSlider } from './SunSlider';

export type SunLimitSec = 90 | 180 | 300;
const SUN_LIMITS: readonly SunLimitSec[] = [90, 180, 300];

export interface TimeBarProps {
  readonly season: SeasonId;
  readonly minutes: number;
  readonly sunriseMin: number;
  readonly sunsetMin: number;
  readonly playing: boolean;
  readonly playDisabled?: boolean;
  readonly reducedMotion?: boolean;
  readonly onTogglePlay: () => void;
  readonly onSeason: (season: SeasonId) => void;
  readonly onMinutes: (minutes: number) => void;
  readonly onCommit?: () => void;
  readonly capSec?: SunLimitSec;
  readonly onCap?: (capSec: SunLimitSec) => void;
  readonly onOpenMethod?: () => void;
  readonly stressChart?: ReactNode;
  readonly embedded?: boolean;
}

export function TimeBar({
  season,
  minutes,
  sunriseMin,
  sunsetMin,
  playing,
  playDisabled = false,
  reducedMotion = false,
  onTogglePlay,
  onSeason,
  onMinutes,
  onCommit,
  capSec,
  onCap,
  onOpenMethod,
  stressChart,
  embedded = false,
}: TimeBarProps) {
  const capGroupName = useId();

  if (embedded) {
    return (
      <section aria-label="Time controls" className="flex w-full items-center gap-2">
        <PlayDayButton
          playing={playing}
          disabled={playDisabled}
          reducedMotion={reducedMotion}
          compact
          onPress={onTogglePlay}
        />
        <SunSlider
          compact
          minutes={minutes}
          sunriseMin={sunriseMin}
          sunsetMin={sunsetMin}
          onChange={onMinutes}
          onCommit={onCommit}
        />
      </section>
    );
  }

  return (
    <section
      aria-label="Time controls"
      className="zill-blur-surface pointer-events-auto fixed right-0 bottom-0 left-0 z-20 flex h-[72px] items-center justify-between gap-4 border-t border-hairline px-4"
    >
      <div className="flex shrink-0 items-center gap-2.5">
        <PlayDayButton
          playing={playing}
          disabled={playDisabled}
          reducedMotion={reducedMotion}
          onPress={onTogglePlay}
        />
        <SeasonToggle value={season} onChange={onSeason} />
      </div>

      <SunSlider
        compact
        minutes={minutes}
        sunriseMin={sunriseMin}
        sunsetMin={sunsetMin}
        onChange={onMinutes}
        onCommit={onCommit}
      />

      {stressChart}

      <div className="flex shrink-0 items-center gap-4">
        {capSec !== undefined && onCap ? (
          <div className="flex items-center gap-2">
            <span className="text-[11px] leading-4 text-muted">{COPY.shadeGap.sunLimitLabel}</span>
            <div
              role="radiogroup"
              aria-label={COPY.shadeGap.sunLimitAriaLabel}
              className="flex items-center gap-1"
            >
              {SUN_LIMITS.map((limit) => {
                const active = capSec === limit;
                return (
                  <label
                    key={limit}
                    className={[
                      'inline-flex h-8 min-w-[38px] cursor-pointer select-none items-center justify-center rounded-[2px] border-b-2 px-1.5 font-mono text-[12px] leading-4 tabular-nums transition-colors',
                      active
                        ? 'border-ink font-medium text-ink'
                        : 'border-transparent text-muted hover:text-ink',
                      'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-jade-ink',
                    ].join(' ')}
                  >
                    <input
                      type="radio"
                      name={capGroupName}
                      value={limit}
                      checked={active}
                      onChange={() => onCap(limit)}
                      className="sr-only"
                    />
                    {limit}
                  </label>
                );
              })}
            </div>
          </div>
        ) : null}

        {onOpenMethod ? (
          <button
            type="button"
            onClick={onOpenMethod}
            className="inline-flex h-8 cursor-pointer items-center border-b border-transparent px-1 text-[12px] leading-4 font-normal text-muted transition-colors hover:border-ink hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-jade-ink"
          >
            {COPY.methodLink}
          </button>
        ) : null}
      </div>
    </section>
  );
}
