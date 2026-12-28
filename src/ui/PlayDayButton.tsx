import { COPY } from './copy';

export interface PlayDayButtonProps {
  readonly playing: boolean;
  readonly disabled?: boolean;
  readonly reducedMotion?: boolean;
  readonly compact?: boolean;
  readonly onPress: () => void;
}

export function PlayDayButton({
  playing,
  disabled = false,
  reducedMotion = false,
  compact = false,
  onPress,
}: PlayDayButtonProps) {
  const label = playing
    ? COPY.playDay.pause
    : reducedMotion
      ? COPY.playDay.step
      : COPY.playDay.play;
  const ariaLabel = playing
    ? COPY.playDay.ariaPause
    : reducedMotion
      ? COPY.playDay.ariaStep
      : COPY.playDay.ariaPlay;

  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={playing}
      aria-label={ariaLabel}
      onClick={onPress}
      className={[
        'inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[2px] border border-hairline bg-alabaster text-[12px] leading-4 font-medium text-ink transition-colors hover:bg-ground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-jade-ink disabled:cursor-not-allowed disabled:opacity-45',
        compact ? 'min-h-[44px] px-2.5' : 'min-h-[32px] px-2.5 max-[899px]:min-h-[44px]',
      ].join(' ')}
    >
      {playing ? (
        <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true">
          <rect x="1.5" y="1.5" width="2.5" height="7" />
          <rect x="6" y="1.5" width="2.5" height="7" />
        </svg>
      ) : (
        <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true">
          <polygon points="2,1 9,5 2,9" />
        </svg>
      )}
      {!compact ? <span className="whitespace-nowrap">{label}</span> : null}
    </button>
  );
}
