import { useCallback, useMemo, useReducer, useState } from 'react';
import { PRESETS } from './data/presets';
import { ZONES } from './data/zones';
import { getDaylight } from './engine/solar';
import { selectNotice, useRouting } from './hooks/useRouting';
import { useZoneData } from './hooks/useZoneData';
import { MapView } from './map/MapView';
import { initialState, reducer } from './state/appState';
import type { SeasonId, ZoneId } from './types/geo';
import { Banner } from './ui/Banner';
import { COPY } from './ui/copy';
import { TimeBar } from './ui/TimeBar';
import { ZoneSwitch } from './ui/ZoneSwitch';

export default function App() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const { state: zoneData, retry } = useZoneData(state.zone);
  const runtime = zoneData.status === 'ready' ? zoneData.runtime : null;
  const [tilesDown, setTilesDown] = useState(false);

  const handleTilesDown = useCallback(() => {
    setTilesDown(true);
  }, []);

  const handleZoneChange = useCallback((zone: ZoneId) => {
    dispatch({ type: 'SET_ZONE', zone });
  }, []);

  const handleSeasonChange = useCallback((season: SeasonId) => {
    dispatch({ type: 'SET_SEASON', season });
  }, []);

  const handleMinutesChange = useCallback((minutes: number) => {
    dispatch({ type: 'SET_MINUTES', minutes });
  }, []);

  const daylight = useMemo(
    () => getDaylight(state.season, ZONES[state.zone].center),
    [state.season, state.zone],
  );

  const routing = useRouting({
    runtime,
    zone: state.zone,
    season: state.season,
    minutes: state.minutes,
    mode: state.mode,
    from: state.from,
    to: state.to,
  });

  const notice = selectNotice({
    dataStatus: zoneData.status,
    zone: state.zone,
    tilesDown,
    routing,
  });

  const activePreset = useMemo(
    () => (state.presetId ? PRESETS.find((preset) => preset.id === state.presetId) ?? null : null),
    [state.presetId],
  );

  const fitKey = `${state.zone}|${state.presetId ?? 'custom'}|${state.from ? `${state.from[0]},${state.from[1]}` : ''}|${state.to ? `${state.to[0]},${state.to[1]}` : ''}`;

  return (
    <main className="relative h-full w-full overflow-hidden bg-ground text-ink">
      <MapView
        zone={state.zone}
        runtime={runtime}
        season={state.season}
        minutes={state.minutes}
        isDay={routing.isDay}
        outcome={routing.outcome}
        gaps={routing.gaps}
        from={state.from}
        to={state.to}
        fitKey={fitKey}
        onTilesDown={handleTilesDown}
      />

      <Banner notice={notice} onRetry={retry} />

      <header className="pointer-events-auto fixed top-4 left-4 z-20 flex w-[calc(100%-32px)] max-w-[300px] flex-col gap-3 rounded-[10px] border border-line bg-panel p-4 shadow-[0_1px_2px_rgb(28_36_48/0.08)] backdrop-blur-sm min-[1100px]:max-w-[340px]">
        <div className="flex flex-col gap-0.5">
          <h1 className="text-lg leading-6 font-semibold tracking-[-0.01em] text-ink">
            {COPY.wordmark}
          </h1>
          <p className="text-xs leading-4 text-muted">{COPY.subtitle}</p>
        </div>
        <ZoneSwitch value={state.zone} onChange={handleZoneChange} />
        {activePreset ? (
          <p className="text-xs leading-4 text-muted">{activePreset.label}</p>
        ) : null}
      </header>

      <div className="pointer-events-none fixed bottom-4 left-1/2 z-20 flex w-[calc(100%-32px)] max-w-[min(640px,calc(100%-420px))] -translate-x-1/2 justify-center max-[899px]:max-w-[calc(100%-32px)]">
        <TimeBar
          season={state.season}
          minutes={state.minutes}
          sunriseMin={daylight.sunriseMin}
          sunsetMin={daylight.sunsetMin}
          onSeason={handleSeasonChange}
          onMinutes={handleMinutesChange}
        />
      </div>
    </main>
  );
}
