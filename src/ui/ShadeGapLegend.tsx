import { COPY } from './copy';

export interface ShadeGapLegendCounts {
  readonly reachable: number;
  readonly lostToSun: number;
  readonly reconnected: number;
  readonly tooFar: number;
  readonly notCounted: number;
}

export interface ShadeGapLegendProps {
  readonly counts: ShadeGapLegendCounts | null;
  readonly blockedCount?: number;
  readonly compact?: boolean;
}

export function ShadeGapLegend({ counts, blockedCount = 0, compact = false }: ShadeGapLegendProps) {
  const num = (val: number | undefined): string => (val === undefined ? '—' : String(val));

  if (compact) {
    return (
      <div
        aria-label="Category legend"
        className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] leading-4 text-muted"
      >
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          <span className="inline-block h-2 w-2 bg-[#2F7563]" aria-hidden="true" />
          <span className="text-jade-ink">{COPY.shadeGap.categoriesShort.reachable}</span>
          {counts ? <span className="font-mono text-ink tabular-nums">{counts.reachable}</span> : null}
        </span>
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          <svg width="9" height="9" viewBox="0 0 10 10" aria-hidden="true">
            <polygon points="5,1 9,5 5,9 1,5" fill="#B8664A" fillOpacity="0.3" stroke="#8F4428" strokeWidth="1.4" />
          </svg>
          <span className="text-terracotta-ink">{COPY.shadeGap.categoriesShort.lostToSun}</span>
          {counts ? <span className="font-mono text-ink tabular-nums">{counts.lostToSun}</span> : null}
        </span>
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          <svg width="9" height="9" viewBox="0 0 10 10" aria-hidden="true">
            <circle cx="5" cy="5" r="4" fill="#E2AE48" stroke="#7A5410" strokeWidth="1" />
          </svg>
          <span className="text-amber-ink">{COPY.shadeGap.categoriesShort.reconnected}</span>
          {counts ? <span className="font-mono text-ink tabular-nums">{counts.reconnected}</span> : null}
        </span>
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          <span className="inline-block h-2 w-2 border border-hairline bg-[#D5CDBB]" aria-hidden="true" />
          <span>{COPY.shadeGap.categoriesShort.tooFar}</span>
          {counts ? <span className="font-mono text-ink tabular-nums">{counts.tooFar}</span> : null}
        </span>
        {blockedCount > 0 ? (
          <span className="inline-flex items-center gap-1 whitespace-nowrap text-[#516072]">
            <svg width="12" height="4" viewBox="0 0 12 4" aria-hidden="true">
              <line x1="0" y1="2" x2="12" y2="2" stroke="#516072" strokeWidth="2" strokeDasharray="3 2" />
            </svg>
            <span>{COPY.shadeGap.blockedLegend}</span>
            <span className="font-mono text-ink tabular-nums">{blockedCount}</span>
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <div aria-label="Category legend" className="flex flex-col gap-0.5 pt-1 text-[11px] leading-[14px]">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
        <span className="inline-flex items-center gap-1 whitespace-nowrap text-jade-ink">
          <span className="inline-block h-2 w-2 shrink-0 bg-[#2F7563]" aria-hidden="true" />
          <span>{COPY.shadeGap.categories.reachable}</span>
          <span className="font-mono text-ink tabular-nums">{num(counts?.reachable)}</span>
        </span>
        <span className="inline-flex items-center gap-1 whitespace-nowrap text-terracotta-ink">
          <svg width="9" height="9" viewBox="0 0 10 10" className="shrink-0" aria-hidden="true">
            <polygon points="5,1 9,5 5,9 1,5" fill="#B8664A" fillOpacity="0.25" stroke="#8F4428" strokeWidth="1.5" />
          </svg>
          <span>{COPY.shadeGap.categories.lostToSun}</span>
          <span className="font-mono text-ink tabular-nums">{num(counts?.lostToSun)}</span>
        </span>
        <span className="inline-flex items-center gap-1 whitespace-nowrap text-amber-ink">
          <svg width="9" height="9" viewBox="0 0 10 10" className="shrink-0" aria-hidden="true">
            <circle cx="5" cy="5" r="4" fill="#E2AE48" stroke="#7A5410" strokeWidth="1" />
          </svg>
          <span>{COPY.shadeGap.categories.reconnected}</span>
          <span className="font-mono text-ink tabular-nums">{num(counts?.reconnected)}</span>
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-muted">
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          <span className="inline-block h-2 w-2 shrink-0 bg-[#D5CDBB]" aria-hidden="true" />
          <span>{COPY.shadeGap.categories.tooFar}</span>
          <span className="font-mono text-ink tabular-nums">{num(counts?.tooFar)}</span>
        </span>
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          <span className="inline-block h-2 w-2 shrink-0 border border-hairline bg-[#EAE5D9]" aria-hidden="true" />
          <span>{COPY.shadeGap.categories.notCounted}</span>
          <span className="font-mono text-ink tabular-nums">{num(counts?.notCounted)}</span>
        </span>
        {blockedCount > 0 ? (
          <span className="inline-flex items-center gap-1 whitespace-nowrap text-[#516072]">
            <svg width="12" height="4" viewBox="0 0 12 4" className="shrink-0" aria-hidden="true">
              <line x1="0" y1="2" x2="12" y2="2" stroke="#516072" strokeWidth="2" strokeDasharray="3 2" />
            </svg>
            <span>{COPY.shadeGap.blockedLegend}</span>
            <span className="font-mono text-ink tabular-nums">{blockedCount}</span>
          </span>
        ) : null}
      </div>
    </div>
  );
}
