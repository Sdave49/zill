import { useId } from 'react';
import type { ZoneId } from '../types/geo';
import { COPY } from './copy';

const ZONE_IDS: readonly ZoneId[] = ['marina', 'downtown'];

export interface ZoneSwitchProps {
  readonly value: ZoneId;
  readonly onChange: (zone: ZoneId) => void;
}

export function ZoneSwitch({ value, onChange }: ZoneSwitchProps) {
  const groupName = useId();
  return (
    <div
      role="radiogroup"
      aria-label={COPY.zonesAriaLabel}
      className="inline-flex rounded-[6px] border border-line bg-ground p-[2px]"
    >
      {ZONE_IDS.map((zoneId) => {
        const active = value === zoneId;
        return (
          <label
            key={zoneId}
            className={[
              'relative inline-flex min-h-[32px] cursor-pointer select-none items-center justify-center rounded-[4px] px-3 py-1.5 text-xs leading-4 font-medium whitespace-nowrap transition-colors max-[899px]:min-h-[44px] max-[899px]:px-2.5',
              active
                ? 'bg-[#FFFDF9] text-ink shadow-[0_1px_2px_rgb(28_36_48/0.08)]'
                : 'text-muted hover:text-ink',
              'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-oasis',
            ].join(' ')}
          >
            <input
              type="radio"
              name={groupName}
              value={zoneId}
              checked={active}
              onChange={() => onChange(zoneId)}
              className="sr-only"
            />
            {COPY.zones[zoneId]}
          </label>
        );
      })}
    </div>
  );
}
