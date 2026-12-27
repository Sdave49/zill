import { useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import { PRESETS } from './data/presets';
import { ZONES } from './data/zones';
import { getDaylight } from './engine/solar';
import { selectNotice, useRouting } from './hooks/useRouting';
import { useZoneData } from './hooks/useZoneData';
import { MapView } from './map/MapView';
import type { BasemapMode } from './map/style';
import { initialState, reducer } from './state/appState';
import type { LngLat, RoutingMode, SeasonId, ZoneId } from './types/geo';
import { Banner } from './ui/Banner';
import { BasemapToggle } from './ui/BasemapToggle';
import { BottomSheet } from './ui/BottomSheet';
import { ComparisonCard } from './ui/ComparisonCard';
import { ControlPanel } from './ui/ControlPanel';
import { COPY } from './ui/copy';
import { ExposureBar } from './ui/ExposureBar';
import { formatDuration } from './ui/format';
import { HubButton } from './ui/HubButton';
import { Legend } from './ui/Legend';
import { MethodLink } from './ui/MethodLink';
import { MethodSheet } from './ui/MethodSheet';
import { ModeSelector } from './ui/ModeSelector';
import { PresetPills } from './ui/PresetPills';
import { RouteTable } from './ui/RouteTable';
import { TimeBar } from './ui/TimeBar';
import { TopBar } from './ui/TopBar';
import { ZoneSwitch } from './ui/ZoneSwitch';

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 900px)').matches : true,
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 900px)');
    const onChange = (event: MediaQueryListEvent) => setIsDesktop(event.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isDesktop;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = (target as HTMLInputElement).type.toLowerCase();
    return type !== 'range' && type !== 'radio' && type !== 'checkbox' && type !== 'button';
  }
  return false;
}

export default function App() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const { state: zoneData, retry } = useZoneData(state.zone);
  const runtime = zoneData.status === 'ready' ? zoneData.runtime : null;
  const [tilesDown, setTilesDown] = useState(false);
  const [satelliteUnavailable, setSatelliteUnavailable] = useState(false);
  const [basemap, setBasemap] = useState<BasemapMode>('map');
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [commitSeq, setCommitSeq] = useState(0);
  const [fitSeq, setFitSeq] = useState(0);
  const isDesktop = useIsDesktop();

  const handleTilesDown = useCallback(() => {
    setTilesDown(true);
    setBasemap('map');
  }, []);

  const handleSatelliteError = useCallback(() => {
    setSatelliteUnavailable(true);
    setBasemap('map');
  }, []);

  const handleBasemapChange = useCallback(
    (next: BasemapMode) => {
      if (next === 'satellite' && (tilesDown || satelliteUnavailable)) return;
      setBasemap(next);
    },
    [tilesDown, satelliteUnavailable],
  );

  const handleToggleLeft = useCallback(() => {
    setLeftCollapsed((prev) => !prev);
  }, []);

  const handleToggleRight = useCallback(() => {
    setRightCollapsed((prev) => !prev);
  }, []);

  useEffect(() => {
    if (!isDesktop) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (state.methodOpen) return;
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key.toLowerCase() !== 'h') return;
      if (isTypingTarget(event.target)) return;
      event.preventDefault();
      if (!leftCollapsed || !rightCollapsed) {
        setLeftCollapsed(true);
        setRightCollapsed(true);
      } else {
        setLeftCollapsed(false);
        setRightCollapsed(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isDesktop, state.methodOpen, leftCollapsed, rightCollapsed]);

  const handleZoneChange = useCallback((zone: ZoneId) => {
    dispatch({ type: 'SET_ZONE', zone });
    setFitSeq((prev) => prev + 1);
  }, []);

  const handleSeasonChange = useCallback((season: SeasonId) => {
    dispatch({ type: 'SET_SEASON', season });
  }, []);

  const handleMinutesChange = useCallback((minutes: number) => {
    dispatch({ type: 'SET_MINUTES', minutes });
  }, []);

  const handleSliderCommit = useCallback(() => {
    setCommitSeq((prev) => prev + 1);
  }, []);

  const handleModeChange = useCallback((mode: RoutingMode) => {
    dispatch({ type: 'SET_MODE', mode });
  }, []);

  const handlePresetSelect = useCallback((presetId: string) => {
    dispatch({ type: 'SELECT_PRESET', presetId });
    setFitSeq((prev) => prev + 1);
  }, []);

  const handleMapClick = useCallback((point: LngLat) => {
    dispatch({ type: 'MAP_CLICK', point });
  }, []);

  const handleMoveFrom = useCallback((point: LngLat) => {
    dispatch({ type: 'MOVE_FROM', point });
  }, []);

  const handleMoveTo = useCallback((point: LngLat) => {
    dispatch({ type: 'MOVE_TO', point });
  }, []);

  const handleHubPress = useCallback(() => {
    dispatch({ type: 'SET_HUB_TARGET', active: !state.hubTarget });
  }, [state.hubTarget]);

  const handleOpenMethod = useCallback(() => {
    dispatch({ type: 'SET_METHOD_OPEN', open: true });
  }, []);

  const handleCloseMethod = useCallback(() => {
    dispatch({ type: 'SET_METHOD_OPEN', open: false });
  }, []);

  const handleToggleSheet = useCallback(() => {
    dispatch({ type: 'TOGGLE_SHEET' });
  }, []);

  const daylight = useMemo(
    () => getDaylight(state.season, ZONES[state.zone].center),
    [state.season, state.zone],
  );

  const zonePresets = useMemo(
    () => PRESETS.filter((preset) => preset.zone === state.zone),
    [state.zone],
  );

  const routing = useRouting({
    runtime,
    zone: state.zone,
    season: state.season,
    minutes: state.minutes,
    mode: state.mode,
    from: state.from,
    to: state.to,
    hubTarget: state.hubTarget,
    commitSeq,
  });

  const notice = selectNotice({
    dataStatus: zoneData.status,
    zone: state.zone,
    tilesDown,
    from: state.from,
    to: state.to,
    hubTarget: state.hubTarget,
    routing,
  });

  const fitKey = `${fitSeq}|${state.zone}|${state.hubTarget ? (routing.hubRoute?.hub.id ?? 'hub') : 'route'}`;

  const mobilePeek = useMemo(() => {
    if (state.hubTarget) {
      if (!state.from) {
        return <p className="text-sm leading-5 text-muted">{COPY.hub.needsStart}</p>;
      }
      if (!routing.hubRoute) {
        return <p className="text-sm leading-5 text-ink">{COPY.hub.none}</p>;
      }
      const { hub, route } = routing.hubRoute;
      return (
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <p className="truncate text-sm leading-5 font-semibold text-ink">{hub.name}</p>
            <span className="shrink-0 font-mono text-xs leading-4 font-semibold text-indoor-ink tabular-nums">
              {formatDuration(route.durationSec)}
            </span>
          </div>
          {hub.id === 'dmcc-riders-summer' ? (
            <p className="text-xs leading-4 text-muted">{COPY.hub.dmccSummer2026}</p>
          ) : null}
          <ExposureBar
            label={COPY.tableColumns.cool}
            sunSec={route.sunSec}
            shadeSec={route.shadeSec}
            acSec={route.acSec}
            scaleSec={Math.max(route.durationSec, 1)}
          />
          <TimeBar
            embedded
            season={state.season}
            minutes={state.minutes}
            sunriseMin={daylight.sunriseMin}
            sunsetMin={daylight.sunsetMin}
            onSeason={handleSeasonChange}
            onMinutes={handleMinutesChange}
            onCommit={handleSliderCommit}
          />
        </div>
      );
    }

    const ok = routing.outcome?.ok ? routing.outcome.value : null;
    const summaryLine = (() => {
      if (!routing.outcome) {
        return state.from ? COPY.noEndYet : COPY.noStartYet;
      }
      if (!routing.outcome.ok) {
        return routing.outcome.reason === 'same-point' ? COPY.samePoint : COPY.noPath;
      }
      if (!routing.isDay) {
        return COPY.night;
      }
      const roundedExtra = Math.round(ok!.extraSec);
      const walkText =
        roundedExtra > 0
          ? COPY.headline.longer(formatDuration(roundedExtra))
          : roundedExtra < 0
            ? COPY.headline.shorter(formatDuration(Math.abs(roundedExtra)))
            : COPY.headline.same;
      const sunText =
        ok!.sunReductionPct === null
          ? COPY.subHeadline.littleSun
          : ok!.sunReductionPct < 0
            ? COPY.subHeadline.moreSun(Math.abs(ok!.sunReductionPct))
            : COPY.subHeadline.lessSun(ok!.sunReductionPct);
      return `${walkText}, ${sunText}`;
    })();

    const barRoute = ok ? (routing.isDay ? ok.cool : ok.shortest) : null;
    const barScale = ok ? Math.max(ok.shortest.durationSec, ok.cool.durationSec, 1) : 1;

    return (
      <div className="flex flex-col gap-2" aria-live="polite">
        <p className="text-sm leading-5 font-medium text-ink">{summaryLine}</p>
        {barRoute ? (
          <ExposureBar
            label={routing.isDay ? COPY.tableColumns.cool : COPY.tableColumns.shortest}
            sunSec={barRoute.sunSec}
            shadeSec={barRoute.shadeSec}
            acSec={barRoute.acSec}
            scaleSec={barScale}
          />
        ) : null}
        <TimeBar
          embedded
          season={state.season}
          minutes={state.minutes}
          sunriseMin={daylight.sunriseMin}
          sunsetMin={daylight.sunsetMin}
          onSeason={handleSeasonChange}
          onMinutes={handleMinutesChange}
          onCommit={handleSliderCommit}
        />
      </div>
    );
  }, [
    state.hubTarget,
    state.from,
    state.season,
    state.minutes,
    routing,
    daylight.sunriseMin,
    daylight.sunsetMin,
    handleSeasonChange,
    handleMinutesChange,
    handleSliderCommit,
  ]);

  return (
    <main
      className={[
        'relative h-[100dvh] w-full overflow-hidden bg-ground text-ink',
        state.sheetOpen ? 'zill-sheet-open' : '',
      ].join(' ')}
    >
      <MapView
        zone={state.zone}
        runtime={runtime}
        season={state.season}
        minutes={state.minutes}
        isDay={routing.isDay}
        outcome={routing.outcome}
        hubTarget={state.hubTarget}
        hubRoute={routing.hubRoute}
        eligibleHubs={routing.eligibleHubs}
        gaps={routing.gaps}
        from={state.from}
        to={state.to}
        fitKey={fitKey}
        commitSeq={commitSeq}
        basemap={tilesDown ? 'map' : basemap}
        onTilesDown={handleTilesDown}
        onSatelliteError={handleSatelliteError}
        onMapClick={handleMapClick}
        onMoveFrom={handleMoveFrom}
        onMoveTo={handleMoveTo}
      />

      {isDesktop ? (
        <>
          <div className="pointer-events-none fixed top-4 left-1/2 z-30 flex w-[calc(100%-32px)] max-w-[420px] -translate-x-1/2 flex-col items-center gap-2">
            <Banner notice={notice} onRetry={retry} inline />
            {!tilesDown ? (
              <BasemapToggle
                value={basemap}
                onChange={handleBasemapChange}
                disabledSatellite={satelliteUnavailable}
              />
            ) : null}
          </div>

          <ControlPanel
            collapsed={leftCollapsed}
            onToggleCollapse={handleToggleLeft}
            header={
              <header className="flex flex-col gap-0.5">
                <h1 className="text-lg leading-6 font-semibold tracking-[-0.01em] text-ink">
                  {COPY.wordmark}
                </h1>
                <p className="text-xs leading-4 text-muted">{COPY.subtitle}</p>
              </header>
            }
          >
            <ZoneSwitch value={state.zone} onChange={handleZoneChange} />
            <PresetPills
              presets={zonePresets}
              activeId={state.presetId}
              onSelect={handlePresetSelect}
            />
            <ModeSelector value={state.mode} onChange={handleModeChange} />
            <HubButton
              disabled={state.from === null}
              active={state.hubTarget}
              onPress={handleHubPress}
            />
            <MethodLink onPress={handleOpenMethod} />
          </ControlPanel>

          <ComparisonCard
            mode={state.mode}
            outcome={routing.outcome}
            hubRoute={routing.hubRoute}
            isDay={routing.isDay}
            hubActive={state.hubTarget}
            hasStart={state.from !== null}
            collapsed={rightCollapsed}
            onToggleCollapse={handleToggleRight}
          />

          <Legend mode={state.mode} raised={basemap === 'satellite' && !tilesDown} />

          <div className="pointer-events-none fixed bottom-4 left-1/2 z-20 flex w-[calc(100%-32px)] max-w-[min(640px,calc(100%-420px))] -translate-x-1/2 justify-center">
            <TimeBar
              season={state.season}
              minutes={state.minutes}
              sunriseMin={daylight.sunriseMin}
              sunsetMin={daylight.sunsetMin}
              onSeason={handleSeasonChange}
              onMinutes={handleMinutesChange}
              onCommit={handleSliderCommit}
            />
          </div>
        </>
      ) : (
        <>
          <TopBar zone={state.zone} onZone={handleZoneChange} />
          <div className="pointer-events-none fixed top-[calc(64px+env(safe-area-inset-top))] left-1/2 z-30 flex w-[calc(100%-24px)] max-w-[420px] -translate-x-1/2 flex-col items-center gap-2">
            <Banner notice={notice} onRetry={retry} inline />
            {!tilesDown && !state.sheetOpen ? (
              <BasemapToggle
                value={basemap}
                onChange={handleBasemapChange}
                disabledSatellite={satelliteUnavailable}
              />
            ) : null}
          </div>
          <BottomSheet open={state.sheetOpen} onToggle={handleToggleSheet} peek={mobilePeek}>
            <PresetPills
              presets={zonePresets}
              activeId={state.presetId}
              onSelect={handlePresetSelect}
            />
            <ModeSelector value={state.mode} onChange={handleModeChange} />
            <HubButton
              disabled={state.from === null}
              active={state.hubTarget}
              onPress={handleHubPress}
            />
            {!state.hubTarget && routing.outcome?.ok && routing.isDay ? (
              <div className="flex flex-col gap-2 border-t border-line pt-3">
                {state.mode === 'heat' ? (
                  <p
                    className={[
                      'text-xs leading-4',
                      routing.outcome.value.streakCapSec !== null
                        ? 'font-medium text-oasis-ink'
                        : 'text-muted',
                    ].join(' ')}
                  >
                    {routing.outcome.value.streakCapSec !== null
                      ? COPY.capMet(formatDuration(routing.outcome.value.streakCapSec))
                      : COPY.capNotMet}
                  </p>
                ) : null}
                <RouteTable
                  shortest={routing.outcome.value.shortest}
                  cool={routing.outcome.value.cool}
                />
                <p className="text-[11px] leading-4 text-muted">{COPY.estimateNote}</p>
              </div>
            ) : null}
            <Legend mode={state.mode} inline />
            <MethodLink onPress={handleOpenMethod} />
          </BottomSheet>
        </>
      )}

      <MethodSheet open={state.methodOpen} onClose={handleCloseMethod} />
    </main>
  );
}
