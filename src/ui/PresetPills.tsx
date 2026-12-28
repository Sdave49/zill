import type { RoutePreset } from '../types/geo';
import { COPY } from './copy';

export interface PresetPillsProps {
  readonly presets: readonly RoutePreset[];
  readonly activeId: string | null;
  readonly onSelect: (id: string) => void;
}

export function PresetPills({ presets, activeId, onSelect }: PresetPillsProps) {
  return (
    <section aria-label={COPY.presetsHeading} className="flex flex-col gap-2">
      <h2 className="text-xs leading-4 font-semibold text-ink">{COPY.presetsHeading}</h2>
      <div className="grid grid-cols-2 gap-2">
        {presets.map((preset) => {
          const active = preset.id === activeId;
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={active}
              onClick={() => onSelect(preset.id)}
              className={[
                'min-h-[40px] cursor-pointer rounded-[2px] border px-2.5 py-1.5 text-left text-[12px] leading-4 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-jade-ink max-[899px]:min-h-[44px]',
                active
                  ? 'border-jade-ink bg-alabaster text-jade-ink'
                  : 'border-hairline bg-ground text-ink hover:bg-alabaster',
              ].join(' ')}
            >
              {preset.label}
            </button>
          );
        })}
      </div>
      <p className="text-xs leading-4 text-muted">{COPY.mapHint}</p>
    </section>
  );
}
