import { useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import { PRESETS } from './data/presets';
import { ZONES } from './data/zones';
import { formatClock } from './engine/time';
import { getDaylight } from './engine/solar';
import { usePlayDay } from './hooks/usePlayDay';
import { selectNotice, useRouting } from './hooks/useRouting';
import { useShadeGap } from './hooks/useShadeGap';
import { useZoneData } from './hooks/useZoneData';
import { MapView } from './map/MapView';
import type { BasemapMode } from './map/style';
import { initialState, reducer, type AppTab } from './state/appState';
import type { LngLat, RoutingMode, SeasonId, ZoneId } from './types/geo';
import { Banner } from './ui/Banner';
import { BasemapToggle } from './ui/BasemapToggle';
import { BottomSheet } from './ui/BottomSheet';
import { ComparisonCard } from './ui/ComparisonCard';
import { ControlPanel } from './ui/ControlPanel';
import { COPY } from './ui/copy';
import { ExposureBar } from './ui/ExposureBar';
import { formatDuration, formatMetres } from './ui/format';
import { HubButton } from './ui/HubButton';
import { Legend } from './ui/Legend';
import { MethodLink } from './ui/MethodLink';
import { MethodSheet } from './ui/MethodSheet';
import { ModeSelector } from './ui/ModeSelector';
import { PresetPills } from './ui/PresetPills';
import { RouteTable } from './ui/RouteTable';
import { SeasonToggle } from './ui/SeasonToggle';
import { ShadeGapLedger } from './ui/ShadeGapLedger';
import { PlanControls } from './ui/PlanControls';
import { ShadeGapLegend } from './ui/ShadeGapLegend';
import { TabBar } from './ui/TabBar';
import { TimeBar, type SunLimitSec } from './ui/TimeBar';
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

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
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

const SUN_LIMIT_OPTIONS: readonly SunLimitSec[] = [90, 180, 300];

export default function App() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const activeTab = state.activeTab;
  const activeZone = activeTab === 'shadegap' ? state.shadeGap.zone : state.route.zone;
  const activeSeason = activeTab === 'shadegap' ? state.shadeGap.season : state.route.season;
  const activeMinutes = activeTab === 'shadegap' ? state.shadeGap.minutes : state.route.minutes;

  const { state: zoneData, retry: retryZone } = useZoneData(activeZone);
  const runtime = zoneData.status === 'ready' ? zoneData.runtime : null;

  const [tilesDown, setTilesDown] = useState(false);
  const [satelliteUnavailable, setSatelliteUnavailable] = useState(false);
  const [basemap, setBasemap] = useState<BasemapMode>('map');
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [orbiting, setOrbiting] = useState(false);
  const [commitSeq, setCommitSeq] = useState(0);
  const [fitSeq, setFitSeq] = useState(0);
  const isDesktop = useIsDesktop();
  const reducedMotion = useReducedMotion();

  const handleCancelOrbit = useCallback(() => {
    setOrbiting(false);
  }, []);

  const handleToggleOrbit = useCallback(() => {
    if (reducedMotion) return;
    setOrbiting((prev) => !prev);
  }, [reducedMotion]);

  useEffect(() => {
    if (reducedMotion && orbiting) {
      setOrbiting(false);
    }
  }, [reducedMotion, orbiting]);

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

  // Shade Gap fixed canopy lock lives inside usePlayDay, so we hold its edge indices in state
  // via a lightweight mirror updated cleanly before evaluateFixed fires.
  const [fixedLockState, setFixedLockState] = useState<{
    readonly active: boolean;
    readonly edgeIndices: readonly number[];
  }>({ active: false, edgeIndices: [] });

  const [budget, setBudget] = useState(3);
  const [blocked, setBlocked] = useState<{ readonly zone: ZoneId; readonly ids: readonly number[] }>({ zone: 'marina', ids: [] });
  const excluded = useMemo(() => (blocked.zone === state.shadeGap.zone ? blocked.ids : []), [blocked, state.shadeGap.zone]);

  const shadeGap = useShadeGap({
    budget,
    excluded,
    active: activeTab === 'shadegap',
    zone: state.shadeGap.zone,
    season: state.shadeGap.season,
    minutes: state.shadeGap.minutes,
    capSec: state.shadeGap.capSec,
    selectedBuildingId: state.shadeGap.selectedBuildingId,
    fixedEvalActive: fixedLockState.active,
    fixedEdgeIndices: fixedLockState.edgeIndices,
  });

  const handleStepMinutes = useCallback((nextMinutes: number) => {
    dispatch({ type: 'SET_MINUTES', minutes: nextMinutes });
  }, []);

  const handleEvaluateFixed = useCallback(
    (
      nextMinutes: number,
      evalSeason: SeasonId,
      edgeIndices: readonly number[],
      onDone: () => void,
    ) => {
      setFixedLockState({ active: true, edgeIndices });
      shadeGap.evaluateFixed(nextMinutes, evalSeason, state.shadeGap.capSec, edgeIndices, onDone);
    },
    [shadeGap, state.shadeGap.capSec],
  );

  const playDay = usePlayDay({
    activeTab,
    minutes: activeMinutes,
    season: activeSeason,
    canStartShadeGap:
      shadeGap.status === 'ready' && shadeGap.primaryCanopies.length > 0 && !shadeGap.errorMessage,
    currentPrimaryCanopies: shadeGap.primaryCanopies,
    onStepMinutes: handleStepMinutes,
    onEvaluateFixed: handleEvaluateFixed,
  });

  // Sync fixed lock mirror cleanly whenever playDay clears/sets its lock.
  useEffect(() => {
    if (playDay.fixedLock) {
      setFixedLockState((prev) => {
        if (
          prev.active &&
          prev.edgeIndices.length === playDay.fixedLock!.edgeIndices.length &&
          prev.edgeIndices.every((v, i) => v === playDay.fixedLock!.edgeIndices[i])
        ) {
          return prev;
        }
        return { active: true, edgeIndices: playDay.fixedLock!.edgeIndices };
      });
    } else {
      setFixedLockState((prev) => (prev.active ? { active: false, edgeIndices: [] } : prev));
    }
  }, [playDay.fixedLock]);

  const handleTabChange = useCallback(
    (tab: AppTab) => {
      setOrbiting(false);
      playDay.pause(true);
      dispatch({ type: 'SET_TAB', tab });
    },
    [playDay],
  );

  const handleZoneChange = useCallback(
    (zone: ZoneId) => {
      setOrbiting(false);
      playDay.pause(true);
      dispatch({ type: 'SET_ZONE', zone });
      setFitSeq((prev) => prev + 1);
    },
    [playDay],
  );

  const handleSeasonChange = useCallback(
    (season: SeasonId) => {
      setOrbiting(false);
      playDay.pause(true);
      dispatch({ type: 'SET_SEASON', season });
    },
    [playDay],
  );

  const handleMinutesChange = useCallback(
    (minutes: number) => {
      setOrbiting(false);
      playDay.pause(true);
      dispatch({ type: 'SET_MINUTES', minutes });
    },
    [playDay],
  );

  const handleSliderCommit = useCallback(() => {
    setCommitSeq((prev) => prev + 1);
    if (activeTab === 'shadegap') {
      shadeGap.flushNow();
    }
  }, [activeTab, shadeGap]);

  const handleCapChange = useCallback(
    (capSec: SunLimitSec) => {
      setOrbiting(false);
      playDay.pause(true);
      dispatch({ type: 'SET_CAP', capSec });
    },
    [playDay],
  );

  const handleModeChange = useCallback(
    (mode: RoutingMode) => {
      setOrbiting(false);
      playDay.pause(false);
      dispatch({ type: 'SET_MODE', mode });
    },
    [playDay],
  );

  const handlePresetSelect = useCallback(
    (presetId: string) => {
      setOrbiting(false);
      playDay.pause(false);
      dispatch({ type: 'SELECT_PRESET', presetId });
      setFitSeq((prev) => prev + 1);
    },
    [playDay],
  );

  const handleMapClick = useCallback(
    (point: LngLat) => {
      setOrbiting(false);
      playDay.pause(false);
      dispatch({ type: 'MAP_CLICK', point });
    },
    [playDay],
  );

  const handleMoveFrom = useCallback(
    (point: LngLat) => {
      playDay.pause(false);
      dispatch({ type: 'MOVE_FROM', point });
    },
    [playDay],
  );

  const handleMoveTo = useCallback(
    (point: LngLat) => {
      playDay.pause(false);
      dispatch({ type: 'MOVE_TO', point });
    },
    [playDay],
  );

  const handleSelectBuilding = useCallback(
    (buildingId: string | null) => {
      setOrbiting(false);
      playDay.pause(false);
      dispatch({ type: 'SELECT_BUILDING', buildingId });
    },
    [playDay],
  );

  const handleCloseWitness = useCallback(() => {
    dispatch({ type: 'SELECT_BUILDING', buildingId: null });
  }, []);

  const handleHubPress = useCallback(() => {
    playDay.pause(false);
    dispatch({ type: 'SET_HUB_TARGET', active: !state.route.hubTarget });
  }, [playDay, state.route.hubTarget]);

  const handleOpenMethod = useCallback(() => {
    dispatch({ type: 'SET_METHOD_OPEN', open: true });
  }, []);

  const handleCloseMethod = useCallback(() => {
    dispatch({ type: 'SET_METHOD_OPEN', open: false });
  }, []);

  const handleToggleSheet = useCallback(() => {
    dispatch({ type: 'TOGGLE_SHEET' });
  }, []);

  const handleToggleLeft = useCallback(() => {
    setLeftCollapsed((prev) => !prev);
  }, []);

  const handleToggleRight = useCallback(() => {
    setRightCollapsed((prev) => !prev);
  }, []);

  // Keyboard shortcuts: `h` hides chrome (attribution stays visible), `o` toggles Orbit,
  // `Escape` closes witness, and any other key cancels an active Orbit immediately.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (state.methodOpen) return;
      const lower = event.key.toLowerCase();
      if (lower === 'o' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && !isTypingTarget(event.target)) {
        if (!reducedMotion) {
          event.preventDefault();
          setOrbiting((prev) => !prev);
        }
        return;
      }
      if (lower !== 'h' && orbiting) {
        setOrbiting(false);
      }
      if (event.key === 'Escape' && activeTab === 'shadegap' && state.shadeGap.selectedBuildingId) {
        event.preventDefault();
        dispatch({ type: 'SELECT_BUILDING', buildingId: null });
        return;
      }
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (lower !== 'h') return;
      if (isTypingTarget(event.target)) return;
      event.preventDefault();
      dispatch({ type: 'TOGGLE_CHROME_HIDDEN' });
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [state.methodOpen, activeTab, state.shadeGap.selectedBuildingId, reducedMotion, orbiting]);

  const daylight = useMemo(
    () => getDaylight(activeSeason, ZONES[activeZone].center),
    [activeSeason, activeZone],
  );

  const zonePresets = useMemo(
    () => PRESETS.filter((preset) => preset.zone === state.route.zone),
    [state.route.zone],
  );

  const routing = useRouting({
    runtime: activeTab === 'route' ? runtime : null,
    zone: state.route.zone,
    season: state.route.season,
    minutes: state.route.minutes,
    mode: state.route.mode,
    from: state.route.from,
    to: state.route.to,
    hubTarget: state.route.hubTarget,
    commitSeq,
  });

  const routeNotice = selectNotice({
    dataStatus: zoneData.status,
    zone: state.route.zone,
    tilesDown,
    from: state.route.from,
    to: state.route.to,
    hubTarget: state.route.hubTarget,
    routing,
  });

  const activeNotice =
    activeTab === 'shadegap'
      ? zoneData.status === 'error'
        ? { kind: 'data-error' as const, zone: state.shadeGap.zone }
        : tilesDown
          ? { kind: 'tiles-down' as const }
          : zoneData.status === 'loading'
            ? { kind: 'loading' as const, zone: state.shadeGap.zone }
            : null
      : routeNotice;

  const fitKey = `${fitSeq}|${state.route.zone}|${state.route.hubTarget ? (routing.hubRoute?.hub.id ?? 'hub') : 'route'}`;

  const shownPrimaryCanopies = useMemo(() => {
    if (playDay.fixedLock && playDay.fixedLock.canopies.length > 0) {
      return playDay.fixedLock.canopies.map((c) => ({
        ...c,
        revealStartedAt: 0,
        instant: true,
      }));
    }
    return shadeGap.primaryCanopies;
  }, [playDay.fixedLock, shadeGap.primaryCanopies]);

  const shownFurtherOptions = playDay.fixedLock ? [] : shadeGap.furtherOptions;

  const handleBlock = (edgeIndex: number) => {
    playDay.pause(true);
    setBlocked({ zone: state.shadeGap.zone, ids: [...excluded, edgeIndex] });
  };
  const planControls = (
    <PlanControls
      budget={budget}
      blockedCount={excluded.length}
      delta={shadeGap.delta}
      onBudget={(n) => {
        playDay.pause(true);
        setBudget(n);
      }}
      onReset={() => {
        playDay.pause(true);
        setBlocked({ zone: state.shadeGap.zone, ids: [] });
      }}
    />
  );

  const mobilePeek = useMemo(() => {
    if (activeTab === 'shadegap') {
      const isUpdating = shadeGap.status === 'initializing' || shadeGap.status === 'updating';
      const w = shadeGap.witness;
      if (w) {
        return (
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-[12px] leading-4 font-medium text-ink">
                Building {w.buildingId.replace(/^way\//, '')}
              </p>
              <button
                type="button"
                onClick={handleCloseWitness}
                className="shrink-0 cursor-pointer rounded-[2px] border border-hairline bg-alabaster px-2 py-0.5 text-[11px] leading-4 text-ink"
              >
                {COPY.shadeGap.closeWitness}
              </button>
            </div>
            <p className="text-[11px] leading-4 text-muted">
              {w.loading
                ? COPY.shadeGap.updating
                : w.category === 'lostToSun'
                  ? COPY.shadeGap.lostWitnessNote
                  : w.after
                    ? `${formatMetres(w.after.distM)}, ${formatDuration(w.after.longestSunSec)} ${COPY.shadeGap.longestSun}`
                    : COPY.shadeGap.tooFarWitnessNote}
            </p>
            <TimeBar
              embedded
              season={activeSeason}
              minutes={activeMinutes}
              sunriseMin={daylight.sunriseMin}
              sunsetMin={daylight.sunsetMin}
              playing={playDay.playing}
              playDisabled={
                !playDay.playing &&
                (shadeGap.status !== 'ready' || shadeGap.primaryCanopies.length === 0)
              }
              reducedMotion={reducedMotion}
              onTogglePlay={playDay.toggle}
              onSeason={handleSeasonChange}
              onMinutes={handleMinutesChange}
              onCommit={handleSliderCommit}
            />
          </div>
        );
      }

      return (
        <div className="flex flex-col gap-1" aria-live="polite">
          <div className="grid grid-cols-3 gap-x-2">
            <span className="font-mono text-[28px] leading-[32px] font-normal tracking-[-0.02em] text-ink tabular-nums">
              {isUpdating || !shadeGap.counts ? '—' : shadeGap.counts.noCap}
            </span>
            <span className="font-mono text-[28px] leading-[32px] font-normal tracking-[-0.02em] text-terracotta-ink tabular-nums">
              {isUpdating || !shadeGap.counts ? '—' : shadeGap.counts.baseline}
            </span>
            <span className="font-mono text-[28px] leading-[32px] font-normal tracking-[-0.02em] text-jade-ink tabular-nums">
              {isUpdating || !shadeGap.counts ? '—' : shadeGap.counts.withPrimary}
            </span>
          </div>
          {playDay.fixedLock ? (
            <p className="text-[11px] leading-4 text-amber-ink">
              {COPY.shadeGap.fixedCaption(formatClock(playDay.fixedLock.chosenAtMinutes))}
            </p>
          ) : (
            <ShadeGapLegend counts={isUpdating ? null : shadeGap.counts} compact />
          )}
          <TimeBar
            embedded
            season={activeSeason}
            minutes={activeMinutes}
            sunriseMin={daylight.sunriseMin}
            sunsetMin={daylight.sunsetMin}
            playing={playDay.playing}
            playDisabled={shadeGap.status !== 'ready' || shadeGap.primaryCanopies.length === 0}
            reducedMotion={reducedMotion}
            onTogglePlay={playDay.toggle}
            onSeason={handleSeasonChange}
            onMinutes={handleMinutesChange}
            onCommit={handleSliderCommit}
          />
        </div>
      );
    }

    if (state.route.hubTarget) {
      if (!state.route.from) {
        return <p className="text-[12px] leading-4 text-muted">{COPY.hub.needsStart}</p>;
      }
      if (!routing.hubRoute) {
        return <p className="text-[12px] leading-4 text-ink">{COPY.hub.none}</p>;
      }
      const { hub, route } = routing.hubRoute;
      return (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <p className="truncate text-[13px] leading-4 font-medium text-ink">{hub.name}</p>
            <span className="shrink-0 font-mono text-[12px] leading-4 font-medium text-indoor-ink tabular-nums">
              {formatDuration(route.durationSec)}
            </span>
          </div>
          <ExposureBar
            label={COPY.tableColumns.cool}
            sunSec={route.sunSec}
            shadeSec={route.shadeSec}
            acSec={route.acSec}
            scaleSec={Math.max(route.durationSec, 1)}
          />
          <TimeBar
            embedded
            season={activeSeason}
            minutes={activeMinutes}
            sunriseMin={daylight.sunriseMin}
            sunsetMin={daylight.sunsetMin}
            playing={playDay.playing}
            reducedMotion={reducedMotion}
            onTogglePlay={playDay.toggle}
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
        return state.route.from ? COPY.noEndYet : COPY.noStartYet;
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
      <div className="flex flex-col gap-1.5" aria-live="polite">
        <p className="truncate text-[12px] leading-4 font-medium text-ink">{summaryLine}</p>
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
          season={activeSeason}
          minutes={activeMinutes}
          sunriseMin={daylight.sunriseMin}
          sunsetMin={daylight.sunsetMin}
          playing={playDay.playing}
          reducedMotion={reducedMotion}
          onTogglePlay={playDay.toggle}
          onSeason={handleSeasonChange}
          onMinutes={handleMinutesChange}
          onCommit={handleSliderCommit}
        />
      </div>
    );
  }, [
    activeTab,
    shadeGap,
    activeSeason,
    activeMinutes,
    daylight.sunriseMin,
    daylight.sunsetMin,
    playDay,
    reducedMotion,
    handleCloseWitness,
    handleSeasonChange,
    handleMinutesChange,
    handleSliderCommit,
    state.route.hubTarget,
    state.route.from,
    routing,
  ]);

  return (
    <main
      className={[
        'relative h-[100dvh] w-full overflow-hidden bg-ground text-ink',
        state.sheetOpen ? 'zill-sheet-open' : '',
        state.chromeHidden ? 'zill-chrome-hidden' : '',
      ].join(' ')}
    >
      <MapView
        activeTab={activeTab}
        zone={activeZone}
        runtime={runtime}
        season={activeSeason}
        minutes={activeMinutes}
        isDay={routing.isDay}
        outcome={routing.outcome}
        hubTarget={state.route.hubTarget}
        hubRoute={routing.hubRoute}
        eligibleHubs={routing.eligibleHubs}
        gaps={routing.gaps}
        from={state.route.from}
        to={state.route.to}
        fitKey={fitKey}
        commitSeq={commitSeq}
        basemap={tilesDown ? 'map' : basemap}
        orbiting={orbiting}
        sgCategories={shadeGap.categories}
        sgPrimaryCanopies={shownPrimaryCanopies}
        sgFurtherOptions={shownFurtherOptions}
        sgSelectedBuildingId={state.shadeGap.selectedBuildingId}
        sgWitness={shadeGap.witness}
        onTilesDown={handleTilesDown}
        onSatelliteError={handleSatelliteError}
        onMapClick={handleMapClick}
        onMoveFrom={handleMoveFrom}
        onMoveTo={handleMoveTo}
        onSelectBuilding={handleSelectBuilding}
        onCancelOrbit={handleCancelOrbit}
      />

      {!state.chromeHidden ? (
        <>
          <TabBar
            activeTab={activeTab}
            zone={activeZone}
            basemap={tilesDown ? 'map' : basemap}
            tilesDown={tilesDown}
            satelliteDisabled={satelliteUnavailable}
            isDesktop={isDesktop}
            orbiting={orbiting}
            reducedMotion={reducedMotion}
            onTab={handleTabChange}
            onZone={handleZoneChange}
            onBasemap={handleBasemapChange}
            onToggleOrbit={handleToggleOrbit}
          />

          {isDesktop ? (
            <>
              <div className="pointer-events-none fixed top-14 left-1/2 z-30 flex w-[calc(100%-32px)] max-w-[420px] -translate-x-1/2 flex-col items-center gap-2">
                <Banner notice={activeNotice} onRetry={retryZone} inline />
              </div>

              {activeTab === 'shadegap' ? (
                <ShadeGapLedger
                  status={shadeGap.status}
                  errorMessage={shadeGap.errorMessage}
                  season={state.shadeGap.season}
                  counts={shadeGap.counts}
                  primaryCanopies={shownPrimaryCanopies}
                  furtherOptions={shownFurtherOptions}
                  fixedChosenAtMinutes={playDay.fixedLock?.chosenAtMinutes ?? null}
                  witness={shadeGap.witness}
                  onRetry={shadeGap.retry}
                  controls={planControls}
                  onBlock={handleBlock}
                  onCloseWitness={handleCloseWitness}
                />
              ) : (
                <>
                  <ControlPanel
                    collapsed={leftCollapsed}
                    onToggleCollapse={handleToggleLeft}
                  >
                    <PresetPills
                      presets={zonePresets}
                      activeId={state.route.presetId}
                      onSelect={handlePresetSelect}
                    />
                    <ModeSelector value={state.route.mode} onChange={handleModeChange} />
                    <HubButton
                      disabled={state.route.from === null}
                      active={state.route.hubTarget}
                      onPress={handleHubPress}
                    />
                    <MethodLink onPress={handleOpenMethod} />
                  </ControlPanel>

                  <ComparisonCard
                    mode={state.route.mode}
                    outcome={routing.outcome}
                    hubRoute={routing.hubRoute}
                    isDay={routing.isDay}
                    hubActive={state.route.hubTarget}
                    hasStart={state.route.from !== null}
                    collapsed={rightCollapsed}
                    onToggleCollapse={handleToggleRight}
                  />

                  <Legend mode={state.route.mode} raised={basemap === 'satellite' && !tilesDown} />
                </>
              )}

              <TimeBar
                season={activeSeason}
                minutes={activeMinutes}
                sunriseMin={daylight.sunriseMin}
                sunsetMin={daylight.sunsetMin}
                playing={playDay.playing}
                playDisabled={
                  activeTab === 'shadegap' &&
                  !playDay.playing &&
                  (shadeGap.status !== 'ready' || shadeGap.primaryCanopies.length === 0)
                }
                reducedMotion={reducedMotion}
                onTogglePlay={playDay.toggle}
                onSeason={handleSeasonChange}
                onMinutes={handleMinutesChange}
                onCommit={handleSliderCommit}
                capSec={activeTab === 'shadegap' ? state.shadeGap.capSec : undefined}
                onCap={activeTab === 'shadegap' ? handleCapChange : undefined}
                onOpenMethod={handleOpenMethod}
              />
            </>
          ) : (
            <>
              <div className="pointer-events-none fixed top-[calc(58px+env(safe-area-inset-top))] left-1/2 z-30 flex w-[calc(100%-24px)] max-w-[420px] -translate-x-1/2 flex-col items-center gap-2">
                <Banner notice={activeNotice} onRetry={retryZone} inline />
              </div>

              <BottomSheet open={state.sheetOpen} onToggle={handleToggleSheet} peek={mobilePeek}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <ZoneSwitch value={activeZone} onChange={handleZoneChange} />
                  {!tilesDown ? (
                    <BasemapToggle
                      value={basemap}
                      onChange={handleBasemapChange}
                      disabledSatellite={satelliteUnavailable}
                    />
                  ) : null}
                </div>

                <SeasonToggle value={activeSeason} onChange={handleSeasonChange} />

                {activeTab === 'shadegap' ? (
                  <>
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[11px] leading-4 text-muted">
                        {COPY.shadeGap.sunLimitLabel}
                      </span>
                      <div
                        role="radiogroup"
                        aria-label={COPY.shadeGap.sunLimitAriaLabel}
                        className="grid grid-cols-3 gap-1"
                      >
                        {SUN_LIMIT_OPTIONS.map((limit) => {
                          const active = state.shadeGap.capSec === limit;
                          return (
                            <label
                              key={limit}
                              className={[
                                'inline-flex min-h-[44px] cursor-pointer select-none items-center justify-center rounded-[2px] border font-mono text-[13px] leading-4 tabular-nums transition-colors',
                                active
                                  ? 'border-ink bg-alabaster font-medium text-ink'
                                  : 'border-hairline bg-ground text-muted',
                                'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-jade-ink',
                              ].join(' ')}
                            >
                              <input
                                type="radio"
                                name="mobile-sun-limit"
                                value={limit}
                                checked={active}
                                onChange={() => handleCapChange(limit)}
                                className="sr-only"
                              />
                              {limit}
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    {shownPrimaryCanopies.length > 0 ? (
                      <ol className="flex flex-col border-t border-hairline pt-2">
                        {shownPrimaryCanopies.map((c, idx) => (
                          <li
                            key={c.edgeIndex}
                            className="grid grid-cols-[16px_42px_54px_1fr_44px] items-baseline gap-1 border-b border-hairline/70 py-1.5 text-[12px] leading-4 last:border-b-0"
                          >
                            <span className="font-mono text-muted tabular-nums">{idx + 1}</span>
                            <span className="font-mono font-medium text-amber-ink tabular-nums">
                              +{c.gain}
                            </span>
                            <span>
                              <span className="font-mono tabular-nums">{c.lengthM.toFixed(1)}</span>{' '}
                              <span className="text-[11px] text-muted">m</span>
                            </span>
                            {idx === 0 ? (
                              <span className="text-right text-[11px] text-muted">
                                <span className="font-mono text-ink tabular-nums">
                                  {Math.round(c.cumulativeGainPer100m)}
                                </span>{' '}
                                per 100 m
                              </span>
                            ) : idx === shownPrimaryCanopies.length - 1 ? (
                              <span className="text-right text-[11px] text-muted">
                                <span className="font-mono text-ink tabular-nums">
                                  {shownPrimaryCanopies.reduce((sum, item) => sum + item.lengthM, 0).toFixed(1)}
                                </span>{' '}
                                m total
                              </span>
                            ) : (
                              <span />
                            )}
                            <button type="button" aria-label={`Block corridor ${idx + 1}`} onClick={() => handleBlock(c.edgeIndex)} className="h-11 w-11 cursor-pointer text-muted">×</button>
                          </li>
                        ))}
                      </ol>
                    ) : null}

                    {planControls}
                    {shownFurtherOptions.length > 0 ? (
                      <div className="flex items-baseline justify-between gap-2 border-t border-hairline pt-2 text-[11px] leading-4 text-muted">
                        <span>{COPY.shadeGap.furtherOptions}</span>
                        <span className="flex items-center gap-2">
                          {shownFurtherOptions.map((c, idx) => (
                            <span key={c.edgeIndex}>
                              <span className="font-mono text-ink/70 tabular-nums">#{shownPrimaryCanopies.length + idx + 1}</span>{' '}
                              <span className="font-mono text-amber-ink tabular-nums">+{c.gain}</span>{' '}
                              <span className="font-mono tabular-nums">{c.lengthM.toFixed(1)}</span> m
                            </span>
                          ))}
                        </span>
                      </div>
                    ) : null}

                    {shadeGap.status === 'error' ? (
                      <div className="flex items-center justify-between gap-2 border-t border-hairline pt-2">
                        <p className="text-[12px] leading-4 text-terracotta-ink">
                          {shadeGap.errorMessage ?? 'Shade Gap error.'}
                        </p>
                        <button
                          type="button"
                          onClick={shadeGap.retry}
                          className="min-h-[44px] cursor-pointer rounded-[2px] border border-hairline bg-alabaster px-3 text-[12px] font-medium text-ink"
                        >
                          {COPY.shadeGap.retry}
                        </button>
                      </div>
                    ) : null}

                    <div className="border-t border-hairline pt-1">
                      <ShadeGapLegend counts={shadeGap.counts} />
                    </div>
                  </>
                ) : (
                  <>
                    <PresetPills
                      presets={zonePresets}
                      activeId={state.route.presetId}
                      onSelect={handlePresetSelect}
                    />
                    <ModeSelector value={state.route.mode} onChange={handleModeChange} />
                    <HubButton
                      disabled={state.route.from === null}
                      active={state.route.hubTarget}
                      onPress={handleHubPress}
                    />
                    {!state.route.hubTarget && routing.outcome?.ok && routing.isDay ? (
                      <div className="flex flex-col gap-2 border-t border-hairline pt-3">
                        {state.route.mode === 'heat' ? (
                          <p
                            className={[
                              'text-[12px] leading-4',
                              routing.outcome.value.streakCapSec !== null
                                ? 'font-medium text-jade-ink'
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
                    <Legend mode={state.route.mode} inline />
                  </>
                )}

                <MethodLink onPress={handleOpenMethod} />
              </BottomSheet>
            </>
          )}
        </>
      ) : null}

      <MethodSheet open={state.methodOpen} onClose={handleCloseMethod} />
    </main>
  );
}
