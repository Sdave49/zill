import type { ZoneId } from '../types/geo';
import { COPY } from './copy';
import { ZoneSwitch } from './ZoneSwitch';

export interface TopBarProps {
  readonly zone: ZoneId;
  readonly onZone: (zone: ZoneId) => void;
}

export function TopBar({ zone, onZone }: TopBarProps) {
  return (
    <header className="pointer-events-auto fixed top-0 right-0 left-0 z-20 flex min-h-[calc(56px+env(safe-area-inset-top))] items-center justify-between gap-3 border-b border-line bg-panel px-4 pt-[env(safe-area-inset-top)] shadow-[0_1px_2px_rgb(28_36_48/0.08)] backdrop-blur-sm">
      <h1 className="text-lg leading-6 font-semibold tracking-[-0.01em] text-ink">
        {COPY.wordmark}
      </h1>
      <ZoneSwitch value={zone} onChange={onZone} />
    </header>
  );
}
