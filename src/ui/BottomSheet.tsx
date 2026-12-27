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
      aria-label="Route summary and options"
      className={[
        'pointer-events-auto fixed right-0 bottom-0 left-0 z-20 flex flex-col rounded-t-[14px] border-t border-line bg-panel shadow-[0_-2px_10px_rgb(28_36_48/0.08)] backdrop-blur-sm pb-[env(safe-area-inset-bottom)]',
        open ? 'max-h-[72dvh]' : 'max-h-[268px]',
      ].join(' ')}
    >
      <div className="flex flex-col gap-2.5 overflow-y-auto px-4 pt-3 pb-3">
        {peek}
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className="inline-flex min-h-[44px] w-full shrink-0 cursor-pointer items-center justify-center rounded-[6px] border border-line bg-[#FFFDF9] px-3 py-2 text-xs leading-4 font-semibold text-ink transition-colors hover:bg-ground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-oasis"
        >
          {open ? COPY.sheet.fewerOptions : COPY.sheet.moreOptions}
        </button>
        {open ? (
          <div className="flex flex-col gap-4 border-t border-line pt-3">{children}</div>
        ) : null}
      </div>
    </section>
  );
}
