import { useEffect, useId, useRef } from 'react';
import { COPY } from './copy';

export interface MethodSheetProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function MethodSheet({ open, onClose }: MethodSheetProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeBtnRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key !== 'Tab') return;
      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusables = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
      if (focusables.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      const active = document.activeElement;

      if (event.shiftKey) {
        if (active === first || !dialog.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !dialog.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/30 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="max-h-[85dvh] w-full max-w-[540px] overflow-y-auto rounded-[4px] border border-hairline bg-alabaster p-5"
      >
        <div className="mb-3 flex items-start justify-between gap-4 border-b border-hairline pb-3">
          <h2 id={titleId} className="text-[16px] leading-6 font-medium text-ink">
            {COPY.methodHeading}
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            className="min-h-[36px] shrink-0 cursor-pointer rounded-[2px] border border-hairline bg-ground px-3 py-1.5 text-[12px] leading-4 font-medium text-ink transition-colors hover:bg-hairline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-jade-ink max-[899px]:min-h-[44px]"
          >
            {COPY.methodClose}
          </button>
        </div>

        <section className="mb-4 flex flex-col gap-2 text-[13px] leading-5 text-ink">
          <h3 className="text-[13px] leading-5 font-medium text-ink">
            {COPY.method.shadeGapHeading}
          </h3>
          {COPY.method.shadeGapParagraphs.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </section>

        <section className="flex flex-col gap-2 border-t border-hairline pt-3 text-[13px] leading-5 text-ink">
          <h3 className="text-[13px] leading-5 font-medium text-ink">
            {COPY.method.routeHeading}
          </h3>
          {COPY.method.paragraphs.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </section>
      </div>
    </div>
  );
}
