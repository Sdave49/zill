import type { ReactNode } from 'react';

export interface ControlPanelProps {
  readonly children: ReactNode;
}

export function ControlPanel({ children }: ControlPanelProps) {
  return (
    <aside
      aria-label="Route controls"
      className="pointer-events-auto fixed top-4 left-4 z-20 flex max-h-[calc(100dvh-32px)] w-[300px] flex-col gap-4 overflow-y-auto rounded-[10px] border border-line bg-panel p-4 shadow-[0_1px_2px_rgb(28_36_48/0.08)] backdrop-blur-sm min-[1100px]:w-[340px]"
    >
      {children}
    </aside>
  );
}
