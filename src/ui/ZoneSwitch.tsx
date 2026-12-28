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
      className="inline-flex rounded-[2px] border border-hairline bg-ground p-[2px]"
    >
      {ZONE_IDS.map((zoneId) => {
        const active = value === zoneId;
        return (
          <label
            key={zoneId}
            className={[
              'relative inline-flex min-h-[32px] cursor-pointer select-none items-center justify-center rounded-[2px] px-2.5 py-1 text-[12px] leading-4 font-medium whitespace-nowrap transition-colors max-[899px]:min-h-[44px]',
              active
                ? 'bg-alabaster text-ink'
                : 'text-muted hover:text-ink',
              'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-jade-ink',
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
