import type { SeasonId } from '../types/geo';
import { COPY } from './copy';

const SEASON_IDS: readonly SeasonId[] = ['summer', 'winter'];

export interface SeasonToggleProps {
  readonly value: SeasonId;
  readonly onChange: (season: SeasonId) => void;
}

export function SeasonToggle({ value, onChange }: SeasonToggleProps) {
  return (
    <div
      role="radiogroup"
      aria-label={COPY.seasonsAriaLabel}
      className="inline-flex shrink-0 rounded-[6px] border border-line bg-ground p-[2px]"
    >
      {SEASON_IDS.map((seasonId) => {
        const active = value === seasonId;
        return (
          <label
            key={seasonId}
            className={[
              'relative cursor-pointer select-none rounded-[4px] px-3 py-1.5 text-xs leading-4 font-medium transition-colors whitespace-nowrap min-h-[32px] inline-flex items-center justify-center',
              active
                ? 'bg-[#FFFDF9] text-ink shadow-[0_1px_2px_rgb(28_36_48/0.08)]'
                : 'text-muted hover:text-ink',
              'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-oasis',
            ].join(' ')}
          >
            <input
              type="radio"
              name="zill-season"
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
