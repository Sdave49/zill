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

export interface LedgerRankingProgress {
  readonly checked: number;
  readonly total: number;
}

export interface ShadeGapLedgerProps {
  readonly status: LedgerStatus;
  readonly errorMessage: string | null;
  readonly season: SeasonId;
  readonly counts: LedgerCounts | null;
  readonly primaryCanopies: readonly LedgerCanopyRow[];
  readonly furtherOptions: readonly LedgerCanopyRow[];
  readonly blockedCount: number;
  readonly blockDisabled?: boolean;
  readonly rankingProgress: LedgerRankingProgress | null;
  readonly assumedHoursNote: string | null;
  readonly fixedChosenAtMinutes: number | null;
  readonly witness: LedgerWitness | null;
  readonly onRetry: () => void;
  readonly controls?: ReactNode;
  readonly footer?: ReactNode;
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

function marginalPer100m(row: LedgerCanopyRow): number {
  return row.lengthM > 0 ? Math.round((row.gain / row.lengthM) * 100) : 0;
}

export function ShadeGapLedger({
  status,
  errorMessage,
  season,
  counts,
  primaryCanopies,
  furtherOptions,
  blockedCount,
  blockDisabled = false,
  rankingProgress,
  assumedHoursNote,
  fixedChosenAtMinutes,
  witness,
  onRetry,
  controls,
  footer,
  onBlock,
  onCloseWitness,
}: ShadeGapLedgerProps) {
  const isUpdating = status === 'initializing' || status === 'updating';
  const canopyCount = primaryCanopies.length;
  const totalMetres = primaryCanopies.reduce((sum, item) => sum + item.lengthM, 0);
  const updatingText = rankingProgress
    ? COPY.shadeGap.rankingRunnerUps(rankingProgress.checked, rankingProgress.total)
    : COPY.shadeGap.updating;

  return (
    <aside
      aria-label="Shade Gap ledger"
      className="zill-blur-surface zill-panel-surface pointer-events-auto fixed bottom-[72px] left-0 z-20 flex max-h-[244px] w-[288px] flex-col rounded-tr-[4px] border-t border-r border-hairline"
    >
      {witness ? (
        <div className="zill-ledger-scroll flex flex-col gap-2 overflow-y-auto px-3 py-2">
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
        <div className="flex flex-col gap-2 px-3 py-2" role="alert">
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
        <div aria-live="polite" className="flex min-h-0 flex-col">
          {/* Headline 3-cell grid pinned above scroll body (zero middle dots) */}
          <div className="grid shrink-0 grid-cols-3 gap-x-2 border-b border-hairline px-3 pt-1.5 pb-1">
            <div className="flex flex-col">
              <span className="font-mono text-[32px] leading-[34px] font-normal tracking-[-0.03em] text-ink tabular-nums">
                {isUpdating || !counts ? '—' : counts.noCap}
              </span>
              <span className="text-[11px] leading-[13px] font-light text-muted">
                {COPY.shadeGap.captionDistance}
              </span>
            </div>
            <div className="flex flex-col">
              <span className="font-mono text-[32px] leading-[34px] font-normal tracking-[-0.03em] text-terracotta-ink tabular-nums">
                {isUpdating || !counts ? '—' : counts.baseline}
              </span>
              <span className="text-[11px] leading-[13px] font-light text-muted">
                {COPY.shadeGap.captionSeason(season)}
              </span>
            </div>
            <div className="flex flex-col">
              <span className="font-mono text-[32px] leading-[34px] font-normal tracking-[-0.03em] text-jade-ink tabular-nums">
                {isUpdating || !counts ? '—' : counts.withPrimary}
              </span>
              <span className="text-[11px] leading-[13px] font-light text-muted">
                {fixedChosenAtMinutes !== null
                  ? COPY.shadeGap.captionCanopies(canopyCount)
                  : status === 'ready'
                    ? COPY.shadeGap.captionCanopies(canopyCount)
                    : updatingText}
              </span>
            </div>
          </div>

          <div className="zill-ledger-scroll flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pb-1.5">

          {fixedChosenAtMinutes !== null ? (
            <p className="border-b border-hairline py-0.5 text-[11px] leading-4 text-amber-ink">
              {COPY.shadeGap.fixedCaption(formatClock(fixedChosenAtMinutes))}
            </p>
          ) : null}

          {controls}

          {isUpdating ? (
            <p className="border-b border-hairline py-1.5 text-[12px] leading-4 text-muted">
              {updatingText}
            </p>
          ) : primaryCanopies.length > 0 ? (
            <ol className="flex flex-col border-b border-hairline">
              {primaryCanopies.map((c, idx) => (
                <li
                  key={c.edgeIndex}
                  className="grid grid-cols-[12px_34px_50px_1fr_18px] items-center gap-1 border-b border-hairline/70 py-[1.5px] text-[12px] leading-[15px] last:border-b-0"
                >
                  <span className="font-mono text-[11px] text-muted tabular-nums">{idx + 1}</span>
                  <span className="font-mono text-[11px] font-medium text-amber-ink tabular-nums">
                    +{c.gain}
                  </span>
                  <span className="whitespace-nowrap text-[11px] text-ink">
                    <span className="font-mono tabular-nums">{c.lengthM.toFixed(1)}</span>{' '}
                    <span className="text-muted">m</span>
                  </span>
                  <span className="text-right text-[11px] leading-[14px] text-muted">
                    <span className="font-mono text-ink tabular-nums">{marginalPer100m(c)}</span>
                    /100 m
                  </span>
                  <button
                    type="button"
                    disabled={blockDisabled}
                    title={blockDisabled ? COPY.shadeGap.blockPauseHint : 'Block'}
                    aria-label={`Block corridor ${idx + 1}`}
                    onClick={() => onBlock?.(c.edgeIndex)}
                    className="flex h-4 w-4 cursor-pointer items-center justify-center text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-jade-ink disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    ×
                  </button>
                </li>
              ))}
            </ol>
          ) : status === 'ready' ? (
            <p className="border-b border-hairline py-1 text-[11px] leading-4 text-muted">
              {COPY.shadeGap.noCanopyGain}
            </p>
          ) : null}

          {!isUpdating && rankingProgress && status === 'streaming' ? (
            <p className="border-b border-hairline py-0.5 text-[11px] leading-4 text-muted">
              {updatingText}
            </p>
          ) : null}

          {!isUpdating && (primaryCanopies.length > 0 || furtherOptions.length > 0) ? (
            <div className="flex items-baseline justify-between gap-2 border-b border-hairline py-[2px] text-[11px] leading-[14px] text-muted">
              {primaryCanopies.length > 0 ? (
                <span className="whitespace-nowrap">
                  Total <span className="font-mono text-ink tabular-nums">{totalMetres.toFixed(1)}</span> m
                </span>
              ) : (
                <span />
              )}
              {furtherOptions.length > 0 ? (
                <span className="flex items-center gap-1.5 overflow-hidden">
                  {furtherOptions.slice(0, 2).map((c, idx) => (
                    <span key={c.edgeIndex} className="whitespace-nowrap">
                      <span className="font-mono text-ink/70 tabular-nums">#{canopyCount + idx + 1}</span>{' '}
                      <span className="font-mono text-amber-ink/85 tabular-nums">+{c.gain}</span>{' '}
                      <span className="font-mono tabular-nums">{c.lengthM.toFixed(1)}</span> m
                    </span>
                  ))}
                </span>
              ) : null}
            </div>
          ) : null}

          <ShadeGapLegend counts={isUpdating ? null : counts} blockedCount={blockedCount} />

          {!isUpdating && assumedHoursNote ? (
            <p className="pt-0.5 text-[11px] leading-[14px] text-amber-ink">* {assumedHoursNote}</p>
          ) : null}

          {footer}
          </div>
        </div>
      )}
    </aside>
  );
}
