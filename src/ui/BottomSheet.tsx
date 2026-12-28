import type { ReactNode } from 'react';
import { COPY } from './copy';

export interface BottomSheetProps {
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly peek: ReactNode;
  readonly children: ReactNode;
}

export function BottomSheet({ open, onToggle, peek, children }: BottomSheetProps) {
  return (
    <section
      aria-label="Summary and options"
      className={[
        'zill-blur-surface pointer-events-auto fixed right-0 bottom-0 left-0 z-20 flex flex-col rounded-t-[4px] border-t border-hairline pb-[env(safe-area-inset-bottom)]',
        open ? 'max-h-[55dvh]' : 'h-[168px]',
      ].join(' ')}
    >
      <div className="flex flex-1 flex-col gap-1.5 overflow-y-auto px-3 pt-2 pb-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">{peek}</div>
          <button
            type="button"
            aria-expanded={open}
            aria-label={open ? COPY.sheet.fewerOptions : COPY.sheet.moreOptions}
            onClick={onToggle}
            className="inline-flex h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-[2px] border border-hairline bg-alabaster px-2 text-[11px] leading-4 font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-jade-ink"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 14 14"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              {open ? <path d="M3 5.5 7 9.5l4-4" /> : <path d="M3 8.5 7 4.5l4 4" />}
            </svg>
          </button>
        </div>

        {open ? (
          <div className="flex flex-col gap-3 border-t border-hairline pt-2.5">{children}</div>
        ) : null}
      </div>
    </section>
  );
}
