import { useEffect, useMemo, useRef, useState } from 'react';
import { ZONES } from '../data/zones';
import { compareRoutes, routeToNearestHub } from '../engine/compare';
import { SNAP_MAX_M } from '../engine/constants';
import { isOpen } from '../engine/hours';
import { isHubEligible, type ZoneRuntime } from '../engine/runtime';
import { nearestNode } from '../engine/snap';
import { getSunState } from '../engine/solar';
import type {
  ComparisonOutcome,
  CoolingHub,
  HubRoute,
  LngLat,
  RoutingMode,
  SeasonId,
  ZoneId,
} from '../types/geo';
import type { Notice } from '../ui/copy';

export const ROUTE_THROTTLE_MS = 150;
export const SNAP_OFFSET_NOTICE_M = 15;
const NOON_START_MIN = 690;
const NOON_END_MIN = 810;

export interface SnapGaps {
  readonly startGap: readonly [LngLat, LngLat] | null;
  readonly endGap: readonly [LngLat, LngLat] | null;
  readonly startGapM: number;
  readonly endGapM: number;
}

const EMPTY_GAPS: SnapGaps = {
  startGap: null,
  endGap: null,
  startGapM: 0,
  endGapM: 0,
};

interface ComputedRouteState {
  readonly runtime: ZoneRuntime;
  readonly outcome: ComparisonOutcome | null;
  readonly hubRoute: HubRoute | null;
  readonly gaps: SnapGaps;
  readonly snapError: boolean;
}

export interface UseRoutingInput {
  readonly runtime: ZoneRuntime | null;
  readonly zone: ZoneId;
  readonly season: SeasonId;
  readonly minutes: number;
  readonly mode: RoutingMode;
  readonly from: LngLat | null;
  readonly to: LngLat | null;
  readonly hubTarget: boolean;
  readonly commitSeq: number;
}

export interface RoutingOutput {
  readonly isDay: boolean;
  readonly outcome: ComparisonOutcome | null;
  readonly hubRoute: HubRoute | null;
  readonly eligibleHubs: readonly CoolingHub[];
  readonly gaps: SnapGaps;
  readonly snapError: boolean;
  readonly linkClosed: boolean;
  readonly linkAfterClosing: boolean;
  readonly noonOverhead: boolean;
}

function localDistM(runtime: ZoneRuntime, a: LngLat, b: LngLat): number {
  const [ax, ay] = runtime.projection.toLocal(a);
  const [bx, by] = runtime.projection.toLocal(b);
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

function computeGaps(
  runtime: ZoneRuntime,
  from: LngLat,
  to: LngLat,
  outcome: ComparisonOutcome,
): SnapGaps {
  if (!outcome.ok || outcome.value.shortest.coords.length === 0) {
    return EMPTY_GAPS;
  }
  const coords = outcome.value.shortest.coords;
  const snappedStart = coords[0]!;
  const snappedEnd = coords[coords.length - 1]!;
  const startGapM = localDistM(runtime, from, snappedStart);
  const endGapM = localDistM(runtime, to, snappedEnd);
  return {
    startGap: startGapM > SNAP_OFFSET_NOTICE_M ? [from, snappedStart] : null,
    endGap: endGapM > SNAP_OFFSET_NOTICE_M ? [snappedEnd, to] : null,
    startGapM,
    endGapM,
  };
}

function computeHubGaps(runtime: ZoneRuntime, from: LngLat, hubRoute: HubRoute | null): SnapGaps {
  if (!hubRoute || hubRoute.route.coords.length === 0) {
    return EMPTY_GAPS;
  }
  const coords = hubRoute.route.coords;
  const snappedStart = coords[0]!;
  const snappedEnd = coords[coords.length - 1]!;
  const startGapM = localDistM(runtime, from, snappedStart);
  const endGapM = localDistM(runtime, hubRoute.hub.location, snappedEnd);
  return {
    startGap: startGapM > SNAP_OFFSET_NOTICE_M ? [from, snappedStart] : null,
    endGap: endGapM > SNAP_OFFSET_NOTICE_M ? [snappedEnd, hubRoute.hub.location] : null,
    startGapM,
    endGapM,
  };
}

function computeRouteState(
  runtime: ZoneRuntime,
  season: SeasonId,
  minutes: number,
  mode: RoutingMode,
  from: LngLat | null,
  to: LngLat | null,
  hubTarget: boolean,
): ComputedRouteState {
  if (hubTarget) {
    if (!from) {
      return { runtime, outcome: null, hubRoute: null, gaps: EMPTY_GAPS, snapError: false };
    }
    const hubRoute = routeToNearestHub(runtime, { season, minutes, mode, from });
    const snapError =
      hubRoute === null &&
      nearestNode(runtime.localNodes, runtime.projection.toLocal(from), SNAP_MAX_M) === null;
    return {
      runtime,
      outcome: null,
      hubRoute,
      gaps: computeHubGaps(runtime, from, hubRoute),
      snapError,
    };
  }

  if (!from || !to) {
    return { runtime, outcome: null, hubRoute: null, gaps: EMPTY_GAPS, snapError: false };
  }

  const sun = getSunState(season, minutes, runtime.dataset.meta.center);
  const rawOutcome = compareRoutes(runtime, { season, minutes, mode, from, to });

  let snapError = false;
  if (!rawOutcome.ok && rawOutcome.reason === 'no-path') {
    const anyFrom = nearestNode(runtime.localNodes, runtime.projection.toLocal(from), SNAP_MAX_M);
    const anyTo = nearestNode(runtime.localNodes, runtime.projection.toLocal(to), SNAP_MAX_M);
    snapError = anyFrom === null || anyTo === null;
  }

  const outcome: ComparisonOutcome =
    rawOutcome.ok && !sun.isDay
      ? { ok: true, value: { ...rawOutcome.value, streakCapSec: null } }
      : rawOutcome;

  return {
    runtime,
    outcome,
    hubRoute: null,
    gaps: computeGaps(runtime, from, to, outcome),
    snapError,
  };
}

export function useRouting({
  runtime,
  zone,
  season,
  minutes,
  mode,
  from,
  to,
  hubTarget,
  commitSeq,
}: UseRoutingInput): RoutingOutput {
  const [computed, setComputed] = useState<ComputedRouteState | null>(null);
  const lastRunAtRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);
  const prevStructuralRef = useRef<{
    runtime: ZoneRuntime | null;
    season: SeasonId;
    mode: RoutingMode;
    from: LngLat | null;
    to: LngLat | null;
    hubTarget: boolean;
    commitSeq: number;
  } | null>(null);
  const latestRef = useRef({ runtime, season, minutes, mode, from, to, hubTarget });
  latestRef.current = { runtime, season, minutes, mode, from, to, hubTarget };

  useEffect(() => {
    const hasRouteInputs = hubTarget ? Boolean(from) : Boolean(from && to);
    if (!runtime || !hasRouteInputs) {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      prevStructuralRef.current = { runtime, season, mode, from, to, hubTarget, commitSeq };
      setComputed(null);
      return;
    }

    const prev = prevStructuralRef.current;
    const immediate =
      !prev ||
      prev.runtime !== runtime ||
      prev.season !== season ||
      prev.mode !== mode ||
      prev.from !== from ||
      prev.to !== to ||
      prev.hubTarget !== hubTarget ||
      prev.commitSeq !== commitSeq;
    prevStructuralRef.current = { runtime, season, mode, from, to, hubTarget, commitSeq };

    const runNow = () => {
      const latest = latestRef.current;
      if (!latest.runtime) return;
      lastRunAtRef.current = performance.now();
      setComputed(
        computeRouteState(
          latest.runtime,
          latest.season,
          latest.minutes,
          latest.mode,
          latest.from,
          latest.to,
          latest.hubTarget,
        ),
      );
    };

    if (immediate) {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      runNow();
      return;
    }

    if (timerRef.current !== null) {
      return;
    }

    const elapsed = performance.now() - lastRunAtRef.current;
    if (elapsed >= ROUTE_THROTTLE_MS) {
      runNow();
      return;
    }

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      runNow();
    }, ROUTE_THROTTLE_MS - elapsed);
  }, [runtime, season, minutes, mode, from, to, hubTarget, commitSeq]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  const sunCenter = runtime ? runtime.dataset.meta.center : ZONES[zone].center;
  const isDay = useMemo(
    () => getSunState(season, minutes, sunCenter).isDay,
    [season, minutes, sunCenter],
  );

  const eligibleHubs = useMemo(() => {
    if (!runtime) return [];
    return runtime.hubs.filter((hub) => isHubEligible(hub, season, minutes, mode));
  }, [runtime, season, minutes, mode]);

  const metroLinkHours = useMemo(() => {
    if (!runtime || zone !== 'downtown') return null;
    return runtime.hubs.find((hub) => hub.id === 'dubai-mall-link')?.hours ?? null;
  }, [runtime, zone]);

  const linkClosed = metroLinkHours !== null && !isOpen(metroLinkHours, minutes);
  const linkAfterClosing = linkClosed && metroLinkHours !== null && minutes >= metroLinkHours.closeMin;
  const noonOverhead = isDay && season === 'summer' && minutes >= NOON_START_MIN && minutes <= NOON_END_MIN;

  const current = computed && runtime && computed.runtime === runtime ? computed : null;

  return {
    isDay,
    outcome: current?.outcome ?? null,
    hubRoute: current?.hubRoute ?? null,
    eligibleHubs,
    gaps: current?.gaps ?? EMPTY_GAPS,
    snapError: current?.snapError ?? false,
    linkClosed,
    linkAfterClosing,
    noonOverhead,
  };
}

export interface SelectNoticeInput {
  readonly dataStatus: 'loading' | 'error' | 'ready';
  readonly zone: ZoneId;
  readonly tilesDown: boolean;
  readonly from: LngLat | null;
  readonly to: LngLat | null;
  readonly hubTarget: boolean;
  readonly routing: RoutingOutput;
}

/**
 * Resolves the single active banner notice using strict priority order:
 * data-error > tiles-down > loading > no-start/no-end > snap-error > no-path/same-point > night > link-closed > noon-overhead > snap-offset > identical.
 */
export function selectNotice({
  dataStatus,
  zone,
  tilesDown,
  from,
  to,
  hubTarget,
  routing,
}: SelectNoticeInput): Notice | null {
  if (dataStatus === 'error') {
    return { kind: 'data-error', zone };
  }
  if (tilesDown) {
    return { kind: 'tiles-down' };
  }
  if (dataStatus === 'loading') {
    return { kind: 'loading', zone };
  }
  if (!hubTarget && from === null) {
    return { kind: 'no-start' };
  }
  if (!hubTarget && to === null) {
    return { kind: 'no-end' };
  }
  if (routing.snapError) {
    return { kind: 'snap-error' };
  }
  if (!hubTarget && routing.outcome && !routing.outcome.ok) {
    return { kind: routing.outcome.reason };
  }
  if (!routing.isDay) {
    return { kind: 'night' };
  }
  if (routing.linkClosed) {
    return { kind: 'link-closed', afterClosing: routing.linkAfterClosing };
  }
  if (routing.noonOverhead) {
    return { kind: 'noon-overhead' };
  }
  if (routing.gaps.startGap !== null || routing.gaps.endGap !== null) {
    return {
      kind: 'snap-offset',
      startGapM: routing.gaps.startGap !== null ? routing.gaps.startGapM : null,
      endGapM: routing.gaps.endGap !== null ? routing.gaps.endGapM : null,
    };
  }
  if (!hubTarget && routing.outcome?.ok && routing.outcome.value.identical) {
    return { kind: 'identical' };
  }
  return null;
}
