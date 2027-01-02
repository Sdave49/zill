import type { ReactNode } from 'react';
import type { SeasonId } from '../types/geo';
import { formatClock } from '../engine/time';
import { COPY } from './copy';
import { formatDuration, formatMetres } from './format';
import { ShadeGapLegend, type ShadeGapLegendCounts } from './ShadeGapLegend';

export type LedgerStatus = 'idle' | 'initializing' | 'updating' | 'streaming' | 'ready' | 'error';

export type LedgerCategory = 'reachable' | 'lostToSun' | 'reconnected' | 'tooFar' | 'notCounted';

export interface LedgerCanopyRow {
  readonly edgeIndex: number;
  readonly lengthM: number;
  readonly gain: number;
  readonly cumulativeGainPer100m: number;
}

export interface LedgerWitnessPath {
  readonly distM: number;
  readonly longestSunSec: number;
}

export interface LedgerWitness {
  readonly buildingId: string;
  readonly loading: boolean;
  readonly category: LedgerCategory | null;
  readonly before: LedgerWitnessPath | null;
  readonly after: LedgerWitnessPath | null;
}

export interface LedgerCounts extends ShadeGapLegendCounts {
  readonly noCap: number;
  readonly baseline: number;
  readonly withPrimary: number;
}

export interface ShadeGapLedgerProps {
  readonly status: LedgerStatus;
  readonly errorMessage: string | null;
  readonly season: SeasonId;
  readonly counts: LedgerCounts | null;
  readonly primaryCanopies: readonly LedgerCanopyRow[];
  readonly furtherOptions: readonly LedgerCanopyRow[];
  readonly fixedChosenAtMinutes: number | null;
  readonly witness: LedgerWitness | null;
  readonly onRetry: () => void;
  readonly controls?: ReactNode;
  readonly onBlock?: (edgeIndex: number) => void;
  readonly onCloseWitness: () => void;
}

function categoryInkClass(cat: LedgerCategory | null): string {
  switch (cat) {
    case 'reachable':
      return 'text-jade-ink';
    case 'lostToSun':
      return 'text-terracotta-ink';
    case 'reconnected':
      return 'text-amber-ink';
    default:
      return 'text-muted';
  }
}

export function ShadeGapLedger({
  status,
  errorMessage,
  season,
  counts,
  primaryCanopies,
  furtherOptions,
  fixedChosenAtMinutes,
  witness,
  onRetry,
  controls,
  onBlock,
  onCloseWitness,
}: ShadeGapLedgerProps) {
  const isUpdating = status === 'initializing' || status === 'updating';
  const canopyCount = primaryCanopies.length;

  return (
    <aside
      aria-label="Shade Gap ledger"
      className="zill-blur-surface zill-ledger-scroll zill-panel-surface pointer-events-auto fixed bottom-[72px] left-0 z-20 max-h-[260px] w-[288px] overflow-y-auto rounded-tr-[4px] border-t border-r border-hairline px-3.5 py-2"
    >
      {witness ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-start justify-between gap-2 border-b border-hairline pb-1.5">
            <div className="min-w-0">
              <p className="truncate text-[13px] leading-4 font-medium text-ink">
                Building {witness.buildingId.replace(/^way\//, '')}
              </p>
              {witness.category ? (
                <p className={`text-[11px] leading-4 ${categoryInkClass(witness.category)}`}>
                  {COPY.shadeGap.categories[witness.category]}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onCloseWitness}
              className="shrink-0 cursor-pointer rounded-[2px] border border-hairline bg-alabaster px-2 py-0.5 text-[11px] leading-4 font-medium text-ink hover:bg-ground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-jade-ink"
            >
              {COPY.shadeGap.closeWitness}
            </button>
          </div>

          {witness.loading ? (
            <p className="text-[12px] leading-4 text-muted">{COPY.shadeGap.updating}</p>
          ) : (
            <div className="flex flex-col gap-2 text-[12px] leading-4">
              {witness.before ? (
                <div className="flex flex-col gap-0.5 border-b border-hairline pb-1.5">
                  <span className="inline-flex items-center gap-1.5 text-[11px] leading-4 font-medium text-terracotta-ink">
                    <svg width="16" height="4" viewBox="0 0 16 4" aria-hidden="true">
                      <line x1="0" y1="2" x2="16" y2="2" stroke="#B8664A" strokeWidth="2.5" strokeDasharray="3 2" />
                    </svg>
                    {COPY.shadeGap.beforeLabel}
                  </span>
                  <div className="flex items-baseline justify-between gap-2 text-ink">
                    <span className="text-[11px] text-muted">{COPY.shadeGap.distance}</span>
                    <span className="font-mono tabular-nums">{formatMetres(witness.before.distM)}</span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 text-ink">
                    <span className="text-[11px] text-muted">{COPY.shadeGap.longestSun}</span>
                    <span className="font-mono tabular-nums">{formatDuration(witness.before.longestSunSec)}</span>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] leading-4 text-muted">
                  {witness.category === 'notCounted'
                    ? COPY.shadeGap.notCountedWitnessNote
                    : COPY.shadeGap.tooFarWitnessNote}
                </p>
              )}

              {witness.category === 'lostToSun' ? (
                <p className="text-[11px] leading-4 text-terracotta-ink">
                  {COPY.shadeGap.lostWitnessNote}
                </p>
              ) : witness.after ? (
                <div className="flex flex-col gap-0.5">
                  <span className="inline-flex items-center gap-1.5 text-[11px] leading-4 font-medium text-jade-ink">
                    <svg width="16" height="4" viewBox="0 0 16 4" aria-hidden="true">
                      <line x1="0" y1="2" x2="16" y2="2" stroke="#2F7563" strokeWidth="3" />
                    </svg>
                    {COPY.shadeGap.afterLabel}
                  </span>
                  <div className="flex items-baseline justify-between gap-2 text-ink">
                    <span className="text-[11px] text-muted">{COPY.shadeGap.distance}</span>
                    <span className="font-mono tabular-nums">{formatMetres(witness.after.distM)}</span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 text-ink">
                    <span className="text-[11px] text-muted">{COPY.shadeGap.longestSun}</span>
                    <span className="font-mono tabular-nums">{formatDuration(witness.after.longestSunSec)}</span>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>
      ) : status === 'error' ? (
        <div className="flex flex-col gap-2" role="alert">
          <p className="text-[12px] leading-4 text-terracotta-ink">
            {errorMessage ?? 'Could not compute Shade Gap for this district.'}
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="w-fit cursor-pointer rounded-[2px] border border-hairline bg-alabaster px-3 py-1 text-[12px] leading-4 font-medium text-ink hover:bg-ground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-jade-ink"
          >
            {COPY.shadeGap.retry}
          </button>
        </div>
      ) : (
        <div aria-live="polite" className="flex flex-col">
          {/* Headline 3-cell grid (separate cells, zero middle dots) */}
          <div className="grid grid-cols-3 gap-x-2 border-b border-hairline pb-1">
            <div className="flex flex-col">
              <span className="font-mono text-[40px] leading-[42px] font-normal tracking-[-0.03em] text-ink tabular-nums">
                {isUpdating || !counts ? '—' : counts.noCap}
              </span>
              <span className="text-[11px] leading-[14px] font-light text-muted">
                {COPY.shadeGap.captionDistance}
              </span>
            </div>
            <div className="flex flex-col">
              <span className="font-mono text-[40px] leading-[42px] font-normal tracking-[-0.03em] text-terracotta-ink tabular-nums">
                {isUpdating || !counts ? '—' : counts.baseline}
              </span>
              <span className="text-[11px] leading-[14px] font-light text-muted">
                {COPY.shadeGap.captionSeason(season)}
              </span>
            </div>
            <div className="flex flex-col">
              <span className="font-mono text-[40px] leading-[42px] font-normal tracking-[-0.03em] text-jade-ink tabular-nums">
                {isUpdating || !counts ? '—' : counts.withPrimary}
              </span>
              <span className="text-[11px] leading-[14px] font-light text-muted">
                {fixedChosenAtMinutes !== null
                  ? COPY.shadeGap.captionCanopies(canopyCount)
                  : status === 'ready'
                    ? COPY.shadeGap.captionCanopies(canopyCount)
                    : COPY.shadeGap.updating}
              </span>
            </div>
          </div>

          {fixedChosenAtMinutes !== null ? (
            <p className="border-b border-hairline py-1 text-[11px] leading-4 text-amber-ink">
              {COPY.shadeGap.fixedCaption(formatClock(fixedChosenAtMinutes))}
            </p>
          ) : null}

          {controls}

          {isUpdating ? (
            <p className="border-b border-hairline py-2 text-[12px] leading-4 text-muted">
              {COPY.shadeGap.updating}
            </p>
          ) : primaryCanopies.length > 0 ? (
            <ol className="flex flex-col border-b border-hairline">
              {primaryCanopies.map((c, idx) => (
                <li
                  key={c.edgeIndex}
                  className="grid grid-cols-[14px_38px_54px_1fr_16px] items-baseline gap-1 border-b border-hairline/70 py-[2px] text-[12px] leading-[16px] last:border-b-0"
                >
                  <span className="font-mono text-muted tabular-nums">{idx + 1}</span>
                  <span className="font-mono font-medium text-amber-ink tabular-nums">+{c.gain}</span>
                  <span className="whitespace-nowrap text-ink">
                    <span className="font-mono tabular-nums">{c.lengthM.toFixed(1)}</span>{' '}
                    <span className="text-[11px] text-muted">m</span>
                  </span>
                  {idx === 0 ? (
                    <span className="text-right text-[11px] leading-4 text-muted">
                      <span className="font-mono text-ink tabular-nums">
                        {Math.round(c.cumulativeGainPer100m)}
                      </span>{' '}
                      per 100 m
                    </span>
                  ) : idx === primaryCanopies.length - 1 ? (
                    <span className="text-right text-[11px] leading-4 text-muted">
                      <span className="font-mono text-ink tabular-nums">
                        {primaryCanopies.reduce((sum, item) => sum + item.lengthM, 0).toFixed(1)}
                      </span>{' '}
                      m total
                    </span>
                  ) : (
                    <span />
                  )}
                  <button type="button" title="Block" aria-label={`Block corridor ${idx + 1}`} onClick={() => onBlock?.(c.edgeIndex)}
                    className="cursor-pointer text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-jade-ink">×</button>
                </li>
              ))}
            </ol>
          ) : status === 'ready' ? (
            <p className="border-b border-hairline py-1.5 text-[11px] leading-4 text-muted">
              {COPY.shadeGap.noCanopyGain}
            </p>
          ) : null}

          {!isUpdating && furtherOptions.length > 0 ? (
            <div className="flex items-baseline justify-between gap-2 border-b border-hairline py-[2px] text-[11px] leading-4 text-muted">
              <span>{COPY.shadeGap.furtherOptions}</span>
              <span className="flex items-center gap-2">
                {furtherOptions.map((c, idx) => (
                  <span key={c.edgeIndex} className="whitespace-nowrap">
                    <span className="font-mono text-ink/70 tabular-nums">#{canopyCount + idx + 1}</span>{' '}
                    <span className="font-mono text-amber-ink/85 tabular-nums">+{c.gain}</span>{' '}
                    <span className="font-mono tabular-nums">{c.lengthM.toFixed(1)}</span> m
                  </span>
                ))}
              </span>
            </div>
          ) : null}

          <ShadeGapLegend counts={isUpdating ? null : counts} />

          {!isUpdating && status === 'ready' && fixedChosenAtMinutes === null ? (
            <p className="pt-0.5 text-[11px] leading-[14px] text-muted">{COPY.shadeGap.selectHint}</p>
          ) : null}
        </div>
      )}
    </aside>
  );
}
