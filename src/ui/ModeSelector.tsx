import { useId } from 'react';
import type { RoutingMode } from '../types/geo';
import { COPY } from './copy';

const MODE_IDS: readonly RoutingMode[] = ['commuter', 'rider', 'heat'];

export interface ModeSelectorProps {
  readonly value: RoutingMode;
  readonly onChange: (mode: RoutingMode) => void;
}

export function ModeSelector({ value, onChange }: ModeSelectorProps) {
  const groupName = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <div
        role="radiogroup"
        aria-label="Routing mode"
        className="grid grid-cols-3 rounded-[6px] border border-line bg-ground p-[2px]"
      >
        {MODE_IDS.map((modeId) => {
          const active = value === modeId;
          return (
            <label
              key={modeId}
              className={[
                'relative inline-flex min-h-[36px] cursor-pointer select-none items-center justify-center rounded-[4px] px-1.5 py-1.5 text-center text-xs leading-4 font-medium transition-colors max-[899px]:min-h-[44px]',
                active
                  ? 'bg-[#FFFDF9] text-ink shadow-[0_1px_2px_rgb(28_36_48/0.08)]'
                  : 'text-muted hover:text-ink',
                'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-oasis',
              ].join(' ')}
            >
              <input
                type="radio"
                name={groupName}
                value={modeId}
                checked={active}
                onChange={() => onChange(modeId)}
                className="sr-only"
              />
              {COPY.modes[modeId]}
            </label>
          );
        })}
      </div>
      <p className="text-xs leading-4 text-muted">{COPY.modeHelp[value]}</p>
    </div>
  );
}
