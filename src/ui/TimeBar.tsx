import type { SeasonId } from '../types/geo';
import { SeasonToggle } from './SeasonToggle';
import { SunSlider } from './SunSlider';

export interface TimeBarProps {
  readonly season: SeasonId;
  readonly minutes: number;
  readonly sunriseMin: number;
  readonly sunsetMin: number;
  readonly onSeason: (season: SeasonId) => void;
  readonly onMinutes: (minutes: number) => void;
  readonly onCommit?: () => void;
  readonly embedded?: boolean;
}

export function TimeBar({
  season,
  minutes,
  sunriseMin,
  sunsetMin,
  onSeason,
  onMinutes,
  onCommit,
  embedded = false,
}: TimeBarProps) {
  const className = embedded
    ? 'flex w-full flex-col gap-2'
    : 'pointer-events-auto flex w-full max-w-[640px] flex-col gap-3 rounded-[10px] border border-line bg-panel px-4 py-3 shadow-[0_1px_2px_rgb(28_36_48/0.08)] backdrop-blur-sm sm:flex-row sm:items-center sm:gap-4';

  return (
    <section aria-label="Time controls" className={className}>
      <SeasonToggle value={season} onChange={onSeason} />
      <SunSlider
        minutes={minutes}
        sunriseMin={sunriseMin}
        sunsetMin={sunsetMin}
        onChange={onMinutes}
        onCommit={onCommit}
      />
    </section>
  );
}
