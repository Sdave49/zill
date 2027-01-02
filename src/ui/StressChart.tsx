import { formatClock } from '../engine/time';
import { COPY } from './copy';

const DEFAULT_SLOTS: readonly number[] = [480, 600, 720, 780, 900, 1050];

export interface StressChartHour {
  readonly minutes: number;
  readonly noCap: number;
  readonly baseline: number;
  readonly withCanopies: number;
  readonly gained: number;
  readonly closedIndoorEdges: number;
  readonly assumedHoursNote: string | null;
}

export interface StressChartProps {
  readonly hours: readonly StressChartHour[];
  readonly activeMinutes: number;
  readonly sweepingProgress: { readonly completed: number; readonly total: number } | null;
  readonly compact?: boolean;
  readonly onSelectMinutes: (minutes: number) => void;
}

function shortLabel(minutes: number): string {
  const clock = formatClock(minutes);
  return clock.endsWith(':00') ? clock.slice(0, 2) : clock;
}

export function StressChart({
  hours,
  activeMinutes,
  sweepingProgress,
  compact = false,
  onSelectMinutes,
}: StressChartProps) {
  const byMinutes = new Map<number, StressChartHour>();
  let maxNoCap = 1;
  for (const h of hours) {
    byMinutes.set(h.minutes, h);
    if (h.noCap > maxNoCap) maxNoCap = h.noCap;
  }

  const barTrackH = compact ? 26 : 30;
  const anyAssumed = hours.some((h) => h.assumedHoursNote !== null);

  return (
    <div
      role="group"
      aria-label={COPY.shadeGap.stressChartAriaLabel}
      className={
        compact
          ? 'flex shrink-0 items-end gap-1 border-l border-hairline pl-3'
          : 'flex flex-col gap-1 border-t border-hairline pt-2'
      }
    >
      {!compact ? (
        <div className="flex items-baseline justify-between gap-2 text-[11px] leading-4 text-muted">
          <span>All-day canopy check</span>
          <span className="font-mono tabular-nums">
            {sweepingProgress && sweepingProgress.completed < sweepingProgress.total
              ? COPY.shadeGap.stressChartSweeping(sweepingProgress.completed, sweepingProgress.total)
              : anyAssumed
                ? `* ${COPY.shadeGap.stressAssumedFlag}`
                : 'Same canopies'}
          </span>
        </div>
      ) : null}

      <div className="flex items-end gap-1">
        {DEFAULT_SLOTS.map((slotMin) => {
          const row = byMinutes.get(slotMin);
          const isActive = slotMin === activeMinutes;
          const clock = formatClock(slotMin);
          const hasAssumed = row !== undefined && row.assumedHoursNote !== null;
          const noCapPct = row ? Math.max(2, (row.noCap / maxNoCap) * 100) : 0;
          const withPct = row ? (row.withCanopies / maxNoCap) * 100 : 0;
          const basePct = row ? (row.baseline / maxNoCap) * 100 : 0;
          const gainPct = Math.max(0, withPct - basePct);

          const titleText = row
            ? [
                `${clock}: ${row.noCap} by distance, ${row.baseline} under limit, ${row.withCanopies} with canopies (+${row.gained}).`,
                row.assumedHoursNote,
              ]
                .filter(Boolean)
                .join(' ')
            : `${clock}: sweeping`;

          return (
            <button
              key={slotMin}
              type="button"
              title={titleText}
              aria-label={titleText}
              aria-pressed={isActive}
              onClick={() => onSelectMinutes(slotMin)}
              className={[
                'group flex cursor-pointer flex-col items-center rounded-[2px] border-b-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-jade-ink',
                compact ? 'w-[30px] pt-0.5 pb-0.5' : 'min-h-[44px] flex-1 justify-end py-1',
                isActive
                  ? 'border-ink bg-ink/5'
                  : 'border-transparent hover:bg-ink/5',
              ].join(' ')}
            >
              <div
                className="relative w-3.5 overflow-hidden rounded-t-[1px] bg-hairline/45"
                style={{ height: `${barTrackH}px` }}
                aria-hidden="true"
              >
                {row ? (
                  <>
                    <div
                      className="absolute right-0 bottom-0 left-0 bg-ink/18"
                      style={{ height: `${noCapPct.toFixed(1)}%` }}
                    />
                    <div
                      className="absolute right-0 bottom-0 left-0 bg-[#B8664A]"
                      style={{ height: `${basePct.toFixed(1)}%` }}
                    />
                    {gainPct > 0 ? (
                      <div
                        className="absolute right-0 left-0 bg-[#2F7563]"
                        style={{
                          bottom: `${basePct.toFixed(1)}%`,
                          height: `${Math.max(gainPct, 4).toFixed(1)}%`,
                        }}
                      />
                    ) : null}
                  </>
                ) : null}
              </div>
              <span
                className={[
                  'mt-0.5 font-mono text-[10px] leading-[11px] tabular-nums',
                  isActive ? 'font-medium text-ink' : 'text-muted group-hover:text-ink',
                ].join(' ')}
              >
                {shortLabel(slotMin)}
                {hasAssumed ? (
                  <span className="text-amber-ink" aria-hidden="true">
                    *
                  </span>
                ) : null}
              </span>
            </button>
          );
        })}
      </div>

      {compact && sweepingProgress && sweepingProgress.completed < sweepingProgress.total ? (
        <span
          className="ml-1 self-center font-mono text-[10px] leading-3 text-muted tabular-nums"
          aria-live="polite"
        >
          {sweepingProgress.completed}/{sweepingProgress.total}
        </span>
      ) : null}
    </div>
  );
}
