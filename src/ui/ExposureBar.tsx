import { COPY } from './copy';
import { formatDuration } from './format';

export interface ExposureBarProps {
  readonly label: string;
  readonly sunSec: number;
  readonly shadeSec: number;
  readonly acSec: number;
  readonly scaleSec: number;
  readonly showLegend?: boolean;
}

export function ExposureBar({
  label,
  sunSec,
  shadeSec,
  acSec,
  scaleSec,
  showLegend = false,
}: ExposureBarProps) {
  const totalSec = Math.max(0, sunSec + shadeSec + acSec);
  const safeScale = Math.max(scaleSec, totalSec, 1);
  const barWidthPct = Math.min(100, (totalSec / safeScale) * 100);
  const sunPct = totalSec > 0 ? (Math.max(0, sunSec) / totalSec) * 100 : 0;
  const shadePct = totalSec > 0 ? (Math.max(0, shadeSec) / totalSec) * 100 : 0;
  const acPct = totalSec > 0 ? (Math.max(0, acSec) / totalSec) * 100 : 0;

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-2 text-xs leading-4">
        <span className="font-medium text-ink">{label}</span>
        <span className="font-mono text-muted tabular-nums">{formatDuration(totalSec)}</span>
      </div>
      <div
        className="h-2.5 w-full overflow-hidden rounded-full bg-ground"
        role="img"
        aria-label={`${label}: ${formatDuration(sunSec)} ${COPY.barLegend.sun}, ${formatDuration(shadeSec)} ${COPY.barLegend.shade}, ${formatDuration(acSec)} ${COPY.barLegend.ac}`}
      >
        <div className="flex h-full overflow-hidden rounded-full" style={{ width: `${barWidthPct}%` }}>
          {sunPct > 0 ? (
            <div className="h-full bg-sun" style={{ width: `${sunPct}%` }} />
          ) : null}
          {shadePct > 0 ? (
            <div className="h-full bg-oasis" style={{ width: `${shadePct}%` }} />
          ) : null}
          {acPct > 0 ? (
            <div
              className="relative h-full bg-indoor"
              style={{ width: `${acPct}%` }}
            >
              <span className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 bg-[#FFFDF9]" />
            </div>
          ) : null}
        </div>
      </div>
      {showLegend ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[11px] leading-4 text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-[2px] bg-sun" aria-hidden="true" />
            {COPY.barLegend.sun}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-[2px] bg-oasis" aria-hidden="true" />
            {COPY.barLegend.shade}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="relative inline-block h-2 w-3 rounded-[2px] bg-indoor"
              aria-hidden="true"
            >
              <span className="absolute inset-x-0 top-1/2 h-[1.5px] -translate-y-1/2 bg-[#FFFDF9]" />
            </span>
            {COPY.barLegend.ac}
          </span>
        </div>
      ) : null}
    </div>
  );
}
