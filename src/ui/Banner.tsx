import { COPY, getNoticeText, type Notice } from './copy';

export interface BannerProps {
  readonly notice: Notice | null;
  readonly onRetry?: () => void;
  readonly inline?: boolean;
}

function accentClass(notice: Notice): string {
  switch (notice.kind) {
    case 'data-error':
    case 'snap-error':
    case 'no-path':
    case 'same-point':
      return 'border-l-shortest';
    case 'tiles-down':
    case 'noon-overhead':
      return 'border-l-sun';
    case 'night':
      return 'border-l-shade';
    case 'loading':
    case 'no-start':
    case 'no-end':
    case 'link-closed':
    case 'snap-offset':
    case 'identical':
      return 'border-l-oasis';
  }
}

export function Banner({ notice, onRetry, inline = false }: BannerProps) {
  if (!notice) return null;

  const isError = notice.kind === 'data-error';
  const positionClass = inline
    ? 'pointer-events-auto flex w-full max-w-[420px]'
    : 'pointer-events-auto fixed top-4 left-1/2 z-30 flex w-[calc(100%-32px)] max-w-[420px] -translate-x-1/2 max-[899px]:top-[calc(64px+env(safe-area-inset-top))]';

  return (
    <div
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      className={[
        positionClass,
        'items-center justify-between gap-3 rounded-[10px] border border-line border-l-[3px] bg-[#FFFDF9] px-4 py-2.5 text-xs leading-4 text-ink shadow-[0_1px_2px_rgb(28_36_48/0.08)]',
        accentClass(notice),
      ].join(' ')}
    >
      <span>{getNoticeText(notice)}</span>
      {isError && onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 cursor-pointer rounded-[6px] border border-line bg-[#FFFDF9] px-3 py-1.5 text-xs leading-4 font-medium text-ink transition-colors hover:bg-ground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-oasis"
        >
          {COPY.dataError.retry}
        </button>
      ) : null}
    </div>
  );
}
