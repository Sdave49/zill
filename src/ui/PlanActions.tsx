import { COPY } from './copy';

export type CopyStatus = 'idle' | 'copied' | 'failed';

export interface PlanActionsProps {
  readonly exportDisabled: boolean;
  readonly copyStatus: CopyStatus;
  readonly compact?: boolean;
  readonly onExportGeoJson: () => void;
  readonly onExportCsv: () => void;
  readonly onExportBrief: () => void;
  readonly onCopyLink: () => void;
}

const BTN_BASE =
  'cursor-pointer rounded-[2px] border border-hairline bg-alabaster text-[11px] leading-4 font-normal text-ink transition-colors hover:bg-ground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-jade-ink disabled:cursor-not-allowed disabled:opacity-40';

export function PlanActions({
  exportDisabled,
  copyStatus,
  compact = false,
  onExportGeoJson,
  onExportCsv,
  onExportBrief,
  onCopyLink,
}: PlanActionsProps) {
  const sizeClass = compact ? 'h-[22px] px-1.5' : 'min-h-[44px] flex-1 px-2.5';
  const copyLabel =
    copyStatus === 'copied'
      ? COPY.shadeGap.copiedLink
      : copyStatus === 'failed'
        ? COPY.shadeGap.copyFailed
        : COPY.shadeGap.copyLink;

  return (
    <div
      className={
        compact
          ? 'mt-1 flex items-center justify-between gap-1 border-t border-hairline pt-1'
          : 'flex flex-wrap items-center gap-1.5 border-t border-hairline pt-2'
      }
    >
      <div className={compact ? 'flex items-center gap-1' : 'flex flex-1 items-center gap-1.5'}>
        <button
          type="button"
          disabled={exportDisabled}
          onClick={onExportGeoJson}
          className={`${BTN_BASE} ${sizeClass}`}
        >
          {COPY.shadeGap.exportGeoJson}
        </button>
        <button
          type="button"
          disabled={exportDisabled}
          onClick={onExportCsv}
          className={`${BTN_BASE} ${sizeClass}`}
        >
          {COPY.shadeGap.exportCsv}
        </button>
        <button
          type="button"
          disabled={exportDisabled}
          onClick={onExportBrief}
          className={`${BTN_BASE} ${sizeClass}`}
        >
          {COPY.shadeGap.exportBrief}
        </button>
      </div>
      <button
        type="button"
        onClick={onCopyLink}
        aria-live="polite"
        className={`${BTN_BASE} ${sizeClass} ${copyStatus === 'copied' ? 'border-jade-ink text-jade-ink' : copyStatus === 'failed' ? 'border-terracotta-ink text-terracotta-ink' : 'text-muted hover:text-ink'}`}
      >
        {copyLabel}
      </button>
    </div>
  );
}
