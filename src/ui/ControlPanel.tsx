import type { ReactNode } from 'react';
import { COPY } from './copy';

export interface ControlPanelProps {
  readonly header?: ReactNode;
  readonly collapsed?: boolean;
  readonly onToggleCollapse?: () => void;
  readonly children: ReactNode;
}

function PanelLeftIcon({ open }: { readonly open: boolean }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="2" y="2.5" width="12" height="11" rx="2" />
      <line x1="6" y1="2.5" x2="6" y2="13.5" />
      {open ? (
        <path d="M10.5 6.5 9 8l1.5 1.5" />
      ) : (
        <path d="M9 6.5 10.5 8 9 9.5" />
      )}
    </svg>
  );
}

export function ControlPanel({
  header,
  collapsed = false,
  onToggleCollapse,
  children,
}: ControlPanelProps) {
  if (collapsed && onToggleCollapse) {
    return (
      <aside
        aria-label="Route controls"
        className="zill-panel-surface pointer-events-auto fixed top-14 left-4 z-20"
      >
        <button
          type="button"
          aria-expanded={false}
          aria-label={COPY.panels.expandControls}
          title={`${COPY.panels.expandControls} (${COPY.panels.toggleShortcutHint})`}
          onClick={onToggleCollapse}
          className="inline-flex min-h-[36px] min-w-[36px] cursor-pointer items-center gap-2 rounded-[2px] border border-hairline bg-alabaster-solid px-3 py-1.5 text-[12px] leading-4 font-medium text-ink transition-colors hover:bg-alabaster focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-jade-ink"
        >
          <PanelLeftIcon open={false} />
          <span>{COPY.panels.controls}</span>
        </button>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Route controls"
      className="zill-panel-surface pointer-events-auto fixed top-14 left-4 z-20 flex max-h-[calc(100dvh-144px)] w-[288px] flex-col gap-3.5 overflow-y-auto rounded-[2px] border border-hairline bg-alabaster-solid p-3.5"
    >
      {header || onToggleCollapse ? (
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">{header}</div>
          {onToggleCollapse ? (
            <button
              type="button"
              aria-expanded={true}
              aria-label={COPY.panels.collapseControls}
              title={`${COPY.panels.collapseControls} (${COPY.panels.toggleShortcutHint})`}
              onClick={onToggleCollapse}
              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[6px] border border-transparent text-muted transition-colors hover:border-line hover:bg-ground hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-oasis"
            >
              <PanelLeftIcon open={true} />
            </button>
          ) : null}
        </div>
      ) : null}
      {children}
    </aside>
  );
}
