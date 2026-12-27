import { useId } from 'react';
import type { SeasonId } from '../types/geo';
import { COPY } from './copy';

const SEASON_IDS: readonly SeasonId[] = ['summer', 'winter'];

export interface SeasonToggleProps {
  readonly value: SeasonId;
  readonly onChange: (season: SeasonId) => void;
}

export function SeasonToggle({ value, onChange }: SeasonToggleProps) {
  const groupName = useId();
  return (
    <div
      role="radiogroup"
      aria-label={COPY.seasonsAriaLabel}
      className="inline-flex shrink-0 rounded-[6px] border border-line bg-ground p-[2px] max-[899px]:grid max-[899px]:w-full max-[899px]:grid-cols-2"
    >
      {SEASON_IDS.map((seasonId) => {
        const active = value === seasonId;
        return (
          <label
            key={seasonId}
            className={[
              'relative inline-flex min-h-[32px] cursor-pointer select-none items-center justify-center rounded-[4px] px-3 py-1.5 text-xs leading-4 font-medium whitespace-nowrap transition-colors max-[899px]:min-h-[44px]',
              active
                ? 'bg-[#FFFDF9] text-ink shadow-[0_1px_2px_rgb(28_36_48/0.08)]'
                : 'text-muted hover:text-ink',
              'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-oasis',
            ].join(' ')}
          >
            <input
              type="radio"
              name={groupName}
              value={seasonId}
              checked={active}
              onChange={() => onChange(seasonId)}
              className="sr-only"
            />
            {COPY.seasons[seasonId]}
          </label>
        );
      })}
    </div>
  );
}
