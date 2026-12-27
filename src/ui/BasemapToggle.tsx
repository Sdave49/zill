import { useId } from 'react';
import { COPY } from './copy';

export type BasemapChoice = 'map' | 'satellite';

export interface BasemapToggleProps {
  readonly value: BasemapChoice;
  readonly onChange: (value: BasemapChoice) => void;
  readonly disabledSatellite?: boolean;
}

const CHOICES: readonly BasemapChoice[] = ['map', 'satellite'];

export function BasemapToggle({
  value,
  onChange,
  disabledSatellite = false,
}: BasemapToggleProps) {
  const groupName = useId();
  return (
    <div
      role="radiogroup"
      aria-label={COPY.basemapAriaLabel}
      className="pointer-events-auto inline-flex rounded-full border border-line bg-[#FFFDF9] p-[2px] shadow-[0_1px_2px_rgb(28_36_48/0.08)]"
    >
      {CHOICES.map((choice) => {
        const active = value === choice;
        const disabled = choice === 'satellite' && disabledSatellite;
        return (
          <label
            key={choice}
            className={[
              'relative inline-flex min-h-[32px] select-none items-center justify-center rounded-full px-3 py-1 text-xs leading-4 font-medium whitespace-nowrap transition-colors max-[899px]:min-h-[40px] max-[899px]:px-3.5',
              disabled
                ? 'cursor-not-allowed text-muted/50'
                : active
                  ? 'cursor-pointer bg-ink text-[#FFFDF9] shadow-[0_1px_2px_rgb(28_36_48/0.14)]'
                  : 'cursor-pointer text-muted hover:text-ink',
              'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-oasis',
            ].join(' ')}
          >
            <input
              type="radio"
              name={groupName}
              value={choice}
              checked={active}
              disabled={disabled}
              onChange={() => {
                if (!disabled) onChange(choice);
              }}
              className="sr-only"
            />
            {COPY.basemap[choice]}
          </label>
        );
      })}
    </div>
  );
}
