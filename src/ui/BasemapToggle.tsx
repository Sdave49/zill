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
      className="pointer-events-auto inline-flex rounded-[2px] border border-hairline bg-ground p-[2px]"
    >
      {CHOICES.map((choice) => {
        const active = value === choice;
        const disabled = choice === 'satellite' && disabledSatellite;
        return (
          <label
            key={choice}
            className={[
              'relative inline-flex min-h-[32px] select-none items-center justify-center rounded-[2px] px-2.5 py-1 text-[12px] leading-4 font-medium whitespace-nowrap transition-colors max-[899px]:min-h-[44px] max-[899px]:px-3',
              disabled
                ? 'cursor-not-allowed text-muted/50'
                : active
                  ? 'cursor-pointer bg-alabaster text-ink'
                  : 'cursor-pointer text-muted hover:text-ink',
              'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-jade-ink',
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
