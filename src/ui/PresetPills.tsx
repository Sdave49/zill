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
                'min-h-[44px] cursor-pointer rounded-[6px] border px-2.5 py-2 text-left text-xs leading-4 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-oasis',
                active
                  ? 'border-oasis bg-oasis/10 text-oasis-ink'
                  : 'border-line bg-[#FFFDF9] text-ink hover:bg-ground',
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
