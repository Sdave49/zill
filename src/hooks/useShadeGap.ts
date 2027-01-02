import { useCallback, useEffect, useRef, useState } from 'react';
import { compareAtBudget, normalizeEdgeIndices } from '../engine/shadeGap/optimize';
import type { SweepHour } from '../engine/shadeGap/sweepDay';
import {
  DEFAULT_MAX_CANOPIES,
  DEFAULT_MIN_CANOPY_M,
  type CanopyAlternative,
  type CanopyChoice,
  type DestinationCategory,
  type OptimizeStoppedReason,
  type ShadeGapCapSec,
  type WitnessPath,
} from '../engine/shadeGap/types';
import type { SeasonId, ZoneId } from '../types/geo';
import type { ShadeGapResponse } from '../workers/shadeGap.protocol';
import { createShadeGapClient, type ShadeGapClient } from '../workers/shadeGapClient';

const DEBOUNCE_MS = 250;
const CANOPY_REVEAL_GAP_MS = 500;
const BUILDING_FLIP_DELAY_MS = 350;
const WORKER_WITNESS_MAX_CANOPIES = 3;

export type ShadeGapStatus = 'idle' | 'initializing' | 'updating' | 'streaming' | 'ready' | 'error';

export type SweepStatus = 'idle' | 'running' | 'ready' | 'error';

export interface AnimatedCanopy extends CanopyChoice {
  readonly revealStartedAt: number;
  readonly instant: boolean;
}

export interface ShadeGapCounts {
  readonly noCap: number;
  readonly baseline: number;
  readonly withPrimary: number;
  readonly reachable: number;
  readonly lostToSun: number;
  readonly reconnected: number;
  readonly tooFar: number;
  readonly notCounted: number;
  readonly totalDestinations: number;
}

export interface ShadeGapWitnessState {
  readonly buildingId: string;
  readonly loading: boolean;
  readonly category: DestinationCategory | null;
  readonly before: WitnessPath | null;
  readonly after: WitnessPath | null;
  readonly receivedAt: number;
}

export interface RankingProgress {
  readonly checked: number;
  readonly total: number;
}

export interface CachedSweep {
  readonly season: SeasonId;
  readonly capSec: ShadeGapCapSec;
  readonly edgeIndices: readonly number[];
  readonly hours: readonly SweepHour[];
}

export interface SweepProgressState {
  readonly completed: number;
  readonly total: number;
}

interface CachedEval {
  readonly counts: ShadeGapCounts;
  readonly categories: Readonly<Record<string, DestinationCategory>>;
}

interface CachedRun {
  readonly baselineCounts: ShadeGapCounts;
  readonly baselineCategories: Readonly<Record<string, DestinationCategory>>;
  readonly allCanopies: readonly CanopyChoice[];
  readonly topAlternatives: readonly CanopyAlternative[];
  readonly stoppedReason: OptimizeStoppedReason;
  readonly excludedEdgeIndices: readonly number[];
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function runCacheKey(
  zone: ZoneId,
  season: SeasonId,
  minutes: number,
  capSec: ShadeGapCapSec,
  excluded: readonly number[] = [],
): string {
  return `${zone}|${season}|${minutes}|${capSec}|${normalizeEdgeIndices(excluded).join(',')}`;
}

function evalCacheKey(
  zone: ZoneId,
  season: SeasonId,
  minutes: number,
  capSec: ShadeGapCapSec,
  edgeIndices: readonly number[],
): string {
  return `${zone}|${season}|${minutes}|${capSec}|${normalizeEdgeIndices(edgeIndices).join(',')}`;
}

function sweepCacheKey(
  zone: ZoneId,
  season: SeasonId,
  capSec: ShadeGapCapSec,
  edgeIndices: readonly number[],
): string {
  return `${zone}|${season}|${capSec}|${normalizeEdgeIndices(edgeIndices).join(',')}`;
}

function sameSortedEdges(a: readonly number[], b: readonly number[]): boolean {
  const na = normalizeEdgeIndices(a);
  const nb = normalizeEdgeIndices(b);
  return na.length === nb.length && na.every((v, i) => v === nb[i]);
}

export interface UseShadeGapParams {
  readonly active: boolean;
  readonly budget: number;
  readonly excluded: readonly number[];
  readonly zone: ZoneId;
  readonly season: SeasonId;
  readonly minutes: number;
  readonly capSec: ShadeGapCapSec;
  readonly selectedBuildingId: string | null;
  readonly fixedEvalActive: boolean;
  readonly fixedEdgeIndices: readonly number[];
}

export interface UseShadeGapResult {
  readonly status: ShadeGapStatus;
  readonly isSyncing: boolean;
  readonly delta: number | null;
  readonly errorMessage: string | null;
  readonly counts: ShadeGapCounts | null;
  readonly categories: Readonly<Record<string, DestinationCategory>> | null;
  readonly allCanopies: readonly CanopyChoice[];
  readonly primaryCanopies: readonly AnimatedCanopy[];
  readonly furtherOptions: readonly CanopyChoice[];
  readonly topAlternatives: readonly CanopyAlternative[];
  readonly unconstrainedCanopies: readonly CanopyChoice[] | undefined;
  readonly rankingProgress: RankingProgress | null;
  readonly sweep: CachedSweep | null;
  readonly sweepHours: readonly SweepHour[];
  readonly sweepStatus: SweepStatus;
  readonly sweepProgress: SweepProgressState | null;
  readonly displayedScenarioKey: string | null;
  readonly witness: ShadeGapWitnessState | null;
  readonly stoppedReason: OptimizeStoppedReason | null;
  readonly retry: () => void;
  readonly evaluateFixed: (
    evalMinutes: number,
    evalSeason: SeasonId,
    evalCapSec: ShadeGapCapSec,
    edgeIndices: readonly number[],
    onSettled: () => void,
  ) => void;
  readonly cancelAll: () => void;
  readonly flushNow: () => void;
}

export function useShadeGap({
  active,
  budget,
  excluded,
  zone,
  season,
  minutes,
  capSec,
  selectedBuildingId,
  fixedEvalActive,
  fixedEdgeIndices,
}: UseShadeGapParams): UseShadeGapResult {
  const [status, setStatus] = useState<ShadeGapStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [counts, setCounts] = useState<ShadeGapCounts | null>(null);
  const [categories, setCategories] = useState<Record<string, DestinationCategory> | null>(null);
  const [allCanopies, setAllCanopies] = useState<readonly CanopyChoice[]>([]);
  const [primaryCanopies, setPrimaryCanopies] = useState<readonly AnimatedCanopy[]>([]);
  const [furtherOptions, setFurtherOptions] = useState<readonly CanopyChoice[]>([]);
  const [topAlternatives, setTopAlternatives] = useState<readonly CanopyAlternative[]>([]);
  const [rankingProgress, setRankingProgress] = useState<RankingProgress | null>(null);
  const [sweep, setSweep] = useState<CachedSweep | null>(null);
  const [sweepPartialHours, setSweepPartialHours] = useState<readonly SweepHour[]>([]);
  const [sweepStatus, setSweepStatus] = useState<SweepStatus>('idle');
  const [sweepProgress, setSweepProgress] = useState<SweepProgressState | null>(null);
  const [witness, setWitness] = useState<ShadeGapWitnessState | null>(null);
  const [stoppedReason, setStoppedReason] = useState<OptimizeStoppedReason | null>(null);
  const [syncedEvalKey, setSyncedEvalKey] = useState<string | null>(null);
  const [displayedRunKey, setDisplayedRunKey] = useState<string | null>(null);
  const [retrySeq, setRetrySeq] = useState(0);

  const clientRef = useRef<ShadeGapClient | null>(null);
  const readyZoneRef = useRef<ZoneId | null>(null);
  const initReqIdRef = useRef<number | null>(null);
  const activeRunReqIdRef = useRef<number | null>(null);
  const activeEvalReqIdRef = useRef<number | null>(null);
  const activeEvalPurposeRef = useRef<'fixed' | 'budget' | null>(null);
  const expectedBudgetEvalKeyRef = useRef<string | null>(null);
  const activeSweepReqIdRef = useRef<number | null>(null);
  const activeSweepKeyRef = useRef<string | null>(null);
  const activeWitnessReqIdRef = useRef<number | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const revealTimerRef = useRef<number | null>(null);
  const flipTimersRef = useRef<number[]>([]);
  const evalSettledCbRef = useRef<(() => void) | null>(null);

  const runTokenRef = useRef(0);
  const lastRevealAtRef = useRef(0);
  const cacheRef = useRef<Map<string, CachedRun>>(new Map());
  const evalCacheRef = useRef<Map<string, CachedEval>>(new Map());
  const sweepCacheRef = useRef<Map<string, CachedSweep>>(new Map());
  const workerSnapKeyRef = useRef<string | null>(null);
  const lastDisplayedKeyRef = useRef<string | null>(null);

  const runMetaRef = useRef<{
    key: string;
    zone: ZoneId;
    season: SeasonId;
    minutes: number;
    capSec: ShadeGapCapSec;
    targetBudget: number;
    excludedEdgeIndices: readonly number[];
    baselineCounts: ShadeGapCounts | null;
    baselineCategories: Record<string, DestinationCategory> | null;
    allCanopiesBuffer: CanopyChoice[];
    topAlternatives: readonly CanopyAlternative[];
    revealedEdges: number[];
    stoppedReason: OptimizeStoppedReason | null;
    doneReceived: boolean;
  } | null>(null);
  const revealQueueRef = useRef<CanopyChoice[]>([]);
  const revealedCountRef = useRef(0);
  const categoriesRef = useRef<Record<string, DestinationCategory> | null>(null);
  const countsRef = useRef<ShadeGapCounts | null>(null);

  const normalizedExcluded = normalizeEdgeIndices(excluded);
  const currentRunKey = runCacheKey(zone, season, minutes, capSec, normalizedExcluded);

  const paramsRef = useRef({
    excluded: normalizedExcluded,
    active,
    budget,
    zone,
    season,
    minutes,
    capSec,
    selectedBuildingId,
    fixedEvalActive,
    fixedEdgeIndices,
  });
  paramsRef.current = {
    excluded: normalizedExcluded,
    active,
    budget,
    zone,
    season,
    minutes,
    capSec,
    selectedBuildingId,
    fixedEvalActive,
    fixedEdgeIndices,
  };

  const clearTimers = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (revealTimerRef.current !== null) {
      window.clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
    for (const id of flipTimersRef.current) {
      window.clearTimeout(id);
    }
    flipTimersRef.current = [];
  }, []);

  const cancelSweep = useCallback((resetVisual = false) => {
    const client = clientRef.current;
    if (client && activeSweepReqIdRef.current !== null) {
      client.cancel(activeSweepReqIdRef.current);
    }
    activeSweepReqIdRef.current = null;
    activeSweepKeyRef.current = null;
    if (resetVisual) {
      setSweep(null);
      setSweepPartialHours([]);
      setSweepStatus('idle');
      setSweepProgress(null);
    }
  }, []);

  const clearRunVisuals = useCallback((nextStatus: ShadeGapStatus) => {
    categoriesRef.current = null;
    countsRef.current = null;
    revealQueueRef.current = [];
    revealedCountRef.current = 0;
    runMetaRef.current = null;
    setStatus(nextStatus);
    setCounts(null);
    setCategories(null);
    setAllCanopies([]);
    setPrimaryCanopies([]);
    setFurtherOptions([]);
    setTopAlternatives([]);
    setRankingProgress(null);
    setStoppedReason(null);
    setSyncedEvalKey(null);
    setDisplayedRunKey(null);
    setWitness(null);
    setSweep(null);
    setSweepPartialHours([]);
    setSweepStatus('idle');
    setSweepProgress(null);
    activeWitnessReqIdRef.current = null;
  }, []);

  const cancelAll = useCallback(() => {
    runTokenRef.current++;
    clearTimers();
    evalSettledCbRef.current = null;
    const client = clientRef.current;
    if (client && activeRunReqIdRef.current !== null) {
      client.cancel(activeRunReqIdRef.current);
    }
    if (client && activeSweepReqIdRef.current !== null) {
      client.cancel(activeSweepReqIdRef.current);
    }
    activeRunReqIdRef.current = null;
    activeEvalReqIdRef.current = null;
    activeEvalPurposeRef.current = null;
    expectedBudgetEvalKeyRef.current = null;
    activeSweepReqIdRef.current = null;
    activeSweepKeyRef.current = null;
    activeWitnessReqIdRef.current = null;
    revealQueueRef.current = [];
    runMetaRef.current = null;
    setRankingProgress(null);
  }, [clearTimers]);

  const sendBudgetEval = useCallback(
    (
      evalZone: ZoneId,
      evalMinutes: number,
      evalSeason: SeasonId,
      evalCapSec: ShadeGapCapSec,
      edgeIndices: readonly number[],
    ) => {
      const client = clientRef.current;
      if (!client || readyZoneRef.current !== evalZone) return;
      const normEdges = normalizeEdgeIndices(edgeIndices);
      const eKey = evalCacheKey(evalZone, evalSeason, evalMinutes, evalCapSec, normEdges);

      if (activeSweepReqIdRef.current !== null) {
        client.cancel(activeSweepReqIdRef.current);
        activeSweepReqIdRef.current = null;
        activeSweepKeyRef.current = null;
        setSweepStatus('idle');
        setSweepProgress(null);
      }

      activeEvalPurposeRef.current = 'budget';
      expectedBudgetEvalKeyRef.current = eKey;
      setSyncedEvalKey(null);
      setCounts(null);
      setCategories(null);
      setWitness(null);
      setStatus('updating');

      const reqId = client.evaluate({
        minutes: evalMinutes,
        season: evalSeason,
        capSec: evalCapSec,
        edgeIndices: normEdges,
        allowRevisit: false,
      });
      activeEvalReqIdRef.current = reqId;
    },
    [],
  );

  const finishRunIfReady = useCallback(
    (token: number) => {
      if (runTokenRef.current !== token) return;
      const meta = runMetaRef.current;
      if (!meta || !meta.doneReceived) return;
      if (revealQueueRef.current.length > 0) return;
      if (flipTimersRef.current.length > 0) return;
      if (!meta.baselineCounts || !meta.baselineCategories || !meta.stoppedReason) return;

      const entry: CachedRun = {
        baselineCounts: meta.baselineCounts,
        baselineCategories: meta.baselineCategories,
        allCanopies: [...meta.allCanopiesBuffer],
        topAlternatives: [...meta.topAlternatives],
        stoppedReason: meta.stoppedReason,
        excludedEdgeIndices: meta.excludedEdgeIndices,
      };
      cacheRef.current.set(meta.key, entry);

      // Cache the exact revealed snapshot if we streamed all revealed canopies.
      const revealedKey = evalCacheKey(
        meta.zone,
        meta.season,
        meta.minutes,
        meta.capSec,
        meta.revealedEdges,
      );
      if (countsRef.current && categoriesRef.current) {
        evalCacheRef.current.set(revealedKey, {
          counts: countsRef.current,
          categories: { ...categoriesRef.current },
        });
      }

      // Worker witnessSnapshot reflects the first min(3, allCanopies) edges from handleRun.
      const workerHeldEdges = entry.allCanopies
        .slice(0, WORKER_WITNESS_MAX_CANOPIES)
        .map((c) => c.edgeIndex);
      workerSnapKeyRef.current = evalCacheKey(
        meta.zone,
        meta.season,
        meta.minutes,
        meta.capSec,
        workerHeldEdges,
      );

      setRankingProgress(null);
      setAllCanopies(entry.allCanopies);
      setTopAlternatives(entry.topAlternatives);
      setStoppedReason(entry.stoppedReason);
      setDisplayedRunKey(meta.key);

      // Reconcile against the current budget (handles both budget changes during streaming and budget 4-5).
      const liveBudget = paramsRef.current.budget;
      const targetSlice = entry.allCanopies.slice(0, liveBudget);
      const targetRest = entry.allCanopies.slice(liveBudget);
      const targetEvalKey = evalCacheKey(
        meta.zone,
        meta.season,
        meta.minutes,
        meta.capSec,
        targetSlice.map((c) => c.edgeIndex),
      );
      const now = performance.now();

      if (targetEvalKey === revealedKey && countsRef.current && categoriesRef.current) {
        setFurtherOptions(targetRest);
        setSyncedEvalKey(targetEvalKey);
        setStatus('ready');
        return;
      }

      const cachedEval = evalCacheRef.current.get(targetEvalKey);
      setPrimaryCanopies(targetSlice.map((c) => ({ ...c, revealStartedAt: now, instant: true })));
      setFurtherOptions(targetRest);
      if (cachedEval) {
        countsRef.current = cachedEval.counts;
        categoriesRef.current = { ...cachedEval.categories };
        setCounts(cachedEval.counts);
        setCategories({ ...cachedEval.categories });
        setSyncedEvalKey(targetEvalKey);
        setStatus('ready');
      } else {
        sendBudgetEval(
          meta.zone,
          meta.minutes,
          meta.season,
          meta.capSec,
          targetSlice.map((c) => c.edgeIndex),
        );
      }
    },
    [sendBudgetEval],
  );

  const applyCanopyFlip = useCallback((canopy: CanopyChoice, token: number) => {
    if (runTokenRef.current !== token) return;
    const prevCats = categoriesRef.current;
    const prevCounts = countsRef.current;
    const meta = runMetaRef.current;
    if (!prevCats || !prevCounts || !meta) return;

    const nextCats: Record<string, DestinationCategory> = { ...prevCats };
    let added = 0;
    for (const id of canopy.newlyReconnectedIds) {
      if (nextCats[id] === 'lostToSun') {
        nextCats[id] = 'reconnected';
        added++;
      }
    }
    const nextReconnected = prevCounts.reconnected + added;
    const nextLost = Math.max(0, prevCounts.lostToSun - added);
    const nextCounts: ShadeGapCounts = {
      ...prevCounts,
      withPrimary: canopy.totalReachable,
      reconnected: nextReconnected,
      lostToSun: nextLost,
    };

    categoriesRef.current = nextCats;
    countsRef.current = nextCounts;
    meta.revealedEdges.push(canopy.edgeIndex);

    setCategories(nextCats);
    setCounts(nextCounts);
  }, []);

  const pumpQueueRef = useRef<(token: number) => void>(() => {});
  pumpQueueRef.current = (token: number) => {
    if (runTokenRef.current !== token) return;
    if (revealTimerRef.current !== null) return;

    const next = revealQueueRef.current[0];
    if (!next) {
      finishRunIfReady(token);
      return;
    }

    const reduced = prefersReducedMotion();
    if (reduced) {
      while (revealQueueRef.current.length > 0) {
        const canopy = revealQueueRef.current.shift()!;
        revealedCountRef.current++;
        setPrimaryCanopies((prev) => [
          ...prev,
          { ...canopy, revealStartedAt: performance.now(), instant: true },
        ]);
        applyCanopyFlip(canopy, token);
      }
      lastRevealAtRef.current = performance.now();
      finishRunIfReady(token);
      return;
    }

    const elapsed = performance.now() - lastRevealAtRef.current;
    const waitMs = revealedCountRef.current === 0 ? 0 : Math.max(0, CANOPY_REVEAL_GAP_MS - elapsed);

    revealTimerRef.current = window.setTimeout(() => {
      revealTimerRef.current = null;
      if (runTokenRef.current !== token) return;
      const canopy = revealQueueRef.current.shift();
      if (!canopy) {
        finishRunIfReady(token);
        return;
      }

      const startedAt = performance.now();
      lastRevealAtRef.current = startedAt;
      revealedCountRef.current++;
      setPrimaryCanopies((prev) => [
        ...prev,
        { ...canopy, revealStartedAt: startedAt, instant: false },
      ]);

      const flipId = window.setTimeout(() => {
        flipTimersRef.current = flipTimersRef.current.filter((id) => id !== flipId);
        applyCanopyFlip(canopy, token);
        finishRunIfReady(token);
      }, BUILDING_FLIP_DELAY_MS);
      flipTimersRef.current.push(flipId);

      if (revealQueueRef.current.length > 0) {
        pumpQueueRef.current(token);
      }
    }, waitMs);
  };

  const applyCachedEntry = useCallback(
    (
      entry: CachedRun,
      key: string,
      targetZone: ZoneId,
      targetSeason: SeasonId,
      targetMinutes: number,
      targetCap: ShadeGapCapSec,
      targetBudget: number,
    ) => {
      lastDisplayedKeyRef.current = key;
      const now = performance.now();
      const slice = entry.allCanopies.slice(0, targetBudget);
      const rest = entry.allCanopies.slice(targetBudget);
      const sliceEdges = slice.map((c) => c.edgeIndex);
      const eKey = evalCacheKey(targetZone, targetSeason, targetMinutes, targetCap, sliceEdges);

      setErrorMessage(null);
      setRankingProgress(null);
      setAllCanopies(entry.allCanopies);
      setPrimaryCanopies(slice.map((c) => ({ ...c, revealStartedAt: now, instant: true })));
      setFurtherOptions(rest);
      setTopAlternatives(entry.topAlternatives);
      setStoppedReason(entry.stoppedReason);
      setDisplayedRunKey(key);

      const cachedEval =
        slice.length === 0
          ? { counts: entry.baselineCounts, categories: entry.baselineCategories }
          : evalCacheRef.current.get(eKey);

      if (cachedEval) {
        const catsCopy = { ...cachedEval.categories };
        categoriesRef.current = catsCopy;
        countsRef.current = cachedEval.counts;
        setCounts(cachedEval.counts);
        setCategories(catsCopy);
        setSyncedEvalKey(eKey);
        setStatus('ready');
      } else {
        categoriesRef.current = null;
        countsRef.current = null;
        sendBudgetEval(targetZone, targetMinutes, targetSeason, targetCap, sliceEdges);
      }
    },
    [sendBudgetEval],
  );

  const startWorkerRun = useCallback(
    (targetZone: ZoneId, targetSeason: SeasonId, targetMinutes: number, targetCap: ShadeGapCapSec) => {
      const client = clientRef.current;
      if (!client || readyZoneRef.current !== targetZone) return;

      const normExcl = paramsRef.current.excluded;
      const targetBudget = paramsRef.current.budget;
      const key = runCacheKey(targetZone, targetSeason, targetMinutes, targetCap, normExcl);
      const cached = cacheRef.current.get(key);
      if (cached) {
        applyCachedEntry(cached, key, targetZone, targetSeason, targetMinutes, targetCap, targetBudget);
        return;
      }

      runTokenRef.current++;
      clearTimers();
      cancelSweep(true);
      clearRunVisuals('updating');
      setErrorMessage(null);
      lastDisplayedKeyRef.current = key;

      const reqId = client.run({
        minutes: targetMinutes,
        season: targetSeason,
        capSec: targetCap,
        minCanopyM: DEFAULT_MIN_CANOPY_M,
        maxCanopies: DEFAULT_MAX_CANOPIES,
        allowRevisit: false,
        excludedEdgeIndices: normExcl,
      });
      activeRunReqIdRef.current = reqId;
      runMetaRef.current = {
        key,
        zone: targetZone,
        season: targetSeason,
        minutes: targetMinutes,
        capSec: targetCap,
        targetBudget,
        excludedEdgeIndices: normExcl,
        baselineCounts: null,
        baselineCategories: null,
        allCanopiesBuffer: [],
        topAlternatives: [],
        revealedEdges: [],
        stoppedReason: null,
        doneReceived: false,
      };
    },
    [applyCachedEntry, cancelSweep, clearRunVisuals, clearTimers],
  );

  const handleWorkerMessage = useCallback(
    (msg: ShadeGapResponse) => {
      if (msg.type === 'error') {
        if (msg.requestId === 0) {
          cancelAll();
          readyZoneRef.current = null;
          setErrorMessage('The Shade Gap calculation stopped unexpectedly.');
          setStatus('error');
          return;
        }
        if (msg.requestId === initReqIdRef.current) {
          initReqIdRef.current = null;
          readyZoneRef.current = null;
          setErrorMessage(msg.message || 'Couldn’t load district data for Shade Gap.');
          setStatus('error');
          return;
        }
        if (msg.requestId === activeRunReqIdRef.current) {
          activeRunReqIdRef.current = null;
          clearTimers();
          setRankingProgress(null);
          setErrorMessage(msg.message || 'Shade Gap calculation failed.');
          setStatus('error');
          return;
        }
        if (msg.requestId === activeEvalReqIdRef.current) {
          const purpose = activeEvalPurposeRef.current;
          activeEvalReqIdRef.current = null;
          activeEvalPurposeRef.current = null;
          expectedBudgetEvalKeyRef.current = null;
          const cb = evalSettledCbRef.current;
          evalSettledCbRef.current = null;
          setErrorMessage(
            msg.message ||
              (purpose === 'fixed'
                ? 'Couldn’t evaluate fixed canopies at this hour.'
                : 'Couldn’t evaluate this canopy budget.'),
          );
          setStatus('error');
          cb?.();
          return;
        }
        if (msg.requestId === activeSweepReqIdRef.current) {
          activeSweepReqIdRef.current = null;
          activeSweepKeyRef.current = null;
          setSweepStatus('error');
          setSweepProgress(null);
          return;
        }
        if (msg.requestId === activeWitnessReqIdRef.current) {
          activeWitnessReqIdRef.current = null;
          setWitness(null);
        }
        return;
      }

      if (msg.type === 'cancelled') {
        return;
      }

      if (msg.type === 'ready') {
        if (msg.requestId !== initReqIdRef.current) return;
        initReqIdRef.current = null;
        readyZoneRef.current = msg.zone;
        workerSnapKeyRef.current = null;
        const p = paramsRef.current;
        if (p.active && p.zone === msg.zone && !p.fixedEvalActive) {
          startWorkerRun(p.zone, p.season, p.minutes, p.capSec);
        }
        return;
      }

      if (msg.type === 'baseline') {
        if (msg.requestId !== activeRunReqIdRef.current) return;
        const meta = runMetaRef.current;
        if (!meta) return;

        const baseCounts: ShadeGapCounts = {
          noCap: msg.noCapCount,
          baseline: msg.cappedCount,
          withPrimary: msg.cappedCount,
          reachable: msg.cappedCount,
          lostToSun: msg.lostToSunCount,
          reconnected: 0,
          tooFar: msg.tooFarCount,
          notCounted: msg.notCountedCount,
          totalDestinations: msg.totalDestinations,
        };
        const baseCats: Record<string, DestinationCategory> = { ...msg.categories };
        meta.baselineCounts = baseCounts;
        meta.baselineCategories = { ...baseCats };
        categoriesRef.current = baseCats;
        countsRef.current = baseCounts;

        const zeroKey = evalCacheKey(meta.zone, meta.season, meta.minutes, meta.capSec, []);
        evalCacheRef.current.set(zeroKey, { counts: baseCounts, categories: { ...baseCats } });
        workerSnapKeyRef.current = zeroKey;
        setStatus('streaming');
        setCounts(baseCounts);
        setCategories(baseCats);
        return;
      }

      if (msg.type === 'progress') {
        if (msg.requestId !== activeRunReqIdRef.current) return;
        if (msg.progress.ranking) {
          setRankingProgress({
            checked: msg.progress.checked,
            total: msg.progress.totalCandidates,
          });
        }
        return;
      }

      if (msg.type === 'canopy') {
        if (msg.requestId !== activeRunReqIdRef.current) return;
        const meta = runMetaRef.current;
        if (!meta) return;

        meta.allCanopiesBuffer.push(msg.canopy);
        const heldEdges = meta.allCanopiesBuffer
          .slice(0, WORKER_WITNESS_MAX_CANOPIES)
          .map((c) => c.edgeIndex);
        workerSnapKeyRef.current = evalCacheKey(
          meta.zone,
          meta.season,
          meta.minutes,
          meta.capSec,
          heldEdges,
        );

        if (meta.allCanopiesBuffer.length <= meta.targetBudget) {
          revealQueueRef.current.push(msg.canopy);
          pumpQueueRef.current(runTokenRef.current);
        }
        return;
      }

      if (msg.type === 'done') {
        if (msg.requestId !== activeRunReqIdRef.current) return;
        activeRunReqIdRef.current = null;
        const meta = runMetaRef.current;
        if (!meta) return;
        meta.topAlternatives = msg.topAlternatives;
        meta.stoppedReason = msg.stoppedReason;
        meta.doneReceived = true;
        setRankingProgress(null);
        finishRunIfReady(runTokenRef.current);
        return;
      }

      if (msg.type === 'evaluate') {
        const p = paramsRef.current;
        const nextCounts: ShadeGapCounts = {
          noCap: msg.noCapCount,
          baseline: msg.baselineCount,
          withPrimary: msg.totalReachable,
          reachable: msg.baselineCount,
          lostToSun: msg.lostToSunCount,
          reconnected: msg.reconnectedCount,
          tooFar: msg.tooFarCount,
          notCounted: msg.notCountedCount,
          totalDestinations:
            msg.baselineCount +
            msg.lostToSunCount +
            msg.reconnectedCount +
            msg.tooFarCount +
            msg.notCountedCount,
        };
        const nextCats: Record<string, DestinationCategory> = { ...msg.categories };
        const respKey = evalCacheKey(
          p.zone,
          msg.season,
          msg.minutes,
          msg.capSec,
          msg.edgeIndices,
        );
        evalCacheRef.current.set(respKey, { counts: nextCounts, categories: { ...nextCats } });
        workerSnapKeyRef.current = respKey;

        if (msg.requestId !== activeEvalReqIdRef.current) return;
        const purpose = activeEvalPurposeRef.current;
        const expectedBudgetKey = expectedBudgetEvalKeyRef.current;
        activeEvalReqIdRef.current = null;
        activeEvalPurposeRef.current = null;
        expectedBudgetEvalKeyRef.current = null;

        if (purpose === 'budget' && expectedBudgetKey !== null && respKey !== expectedBudgetKey) {
          return;
        }

        categoriesRef.current = nextCats;
        countsRef.current = nextCounts;
        setErrorMessage(null);
        setCounts(nextCounts);
        setCategories(nextCats);
        setSyncedEvalKey(respKey);
        setStatus('ready');
        const cb = evalSettledCbRef.current;
        evalSettledCbRef.current = null;
        cb?.();
        return;
      }

      if (msg.type === 'sweepProgress') {
        if (msg.requestId !== activeSweepReqIdRef.current) return;
        setSweepProgress({ completed: msg.completed, total: msg.total });
        setSweepPartialHours((prev) => [...prev, msg.hour]);
        return;
      }

      if (msg.type === 'sweepDay') {
        if (msg.requestId !== activeSweepReqIdRef.current) return;
        const key = activeSweepKeyRef.current;
        activeSweepReqIdRef.current = null;
        activeSweepKeyRef.current = null;
        const cached: CachedSweep = {
          season: msg.season,
          capSec: msg.capSec,
          edgeIndices: normalizeEdgeIndices(msg.edgeIndices),
          hours: msg.hours,
        };
        if (key) {
          sweepCacheRef.current.set(key, cached);
        }
        setSweep(cached);
        setSweepPartialHours(msg.hours);
        setSweepStatus('ready');
        setSweepProgress(null);
        return;
      }

      if (msg.type === 'witness') {
        if (msg.requestId !== activeWitnessReqIdRef.current) return;
        activeWitnessReqIdRef.current = null;
        setWitness({
          buildingId: msg.buildingId,
          loading: false,
          category: msg.category,
          before: msg.before,
          after: msg.after,
          receivedAt: performance.now(),
        });
      }
    },
    [cancelAll, clearTimers, finishRunIfReady, startWorkerRun],
  );

  // Create worker once per hook lifetime (or recreate on retry after fatal error).
  useEffect(() => {
    const client = createShadeGapClient();
    clientRef.current = client;
    readyZoneRef.current = null;
    workerSnapKeyRef.current = null;
    const unsubscribe = client.onMessage(handleWorkerMessage);

    return () => {
      unsubscribe();
      cancelAll();
      client.terminate();
      clientRef.current = null;
      readyZoneRef.current = null;
    };
  }, [retrySeq, handleWorkerMessage, cancelAll]);

  // Initialize active zone when Shade Gap is active or zone changes.
  useEffect(() => {
    if (!active) {
      cancelAll();
      return;
    }
    const client = clientRef.current;
    if (!client) return;
    if (readyZoneRef.current === zone) return;

    cancelAll();
    clearRunVisuals('initializing');
    setErrorMessage(null);
    const reqId = client.init(zone);
    initReqIdRef.current = reqId;
  }, [active, zone, retrySeq, cancelAll, clearRunVisuals]);

  const excludedKey = normalizedExcluded.join(',');

  // Trigger run on scenario change with immediate cancel + neutral state + 250 ms debounce.
  useEffect(() => {
    if (!active || fixedEvalActive) return;
    if (readyZoneRef.current !== zone) return;

    const cached = cacheRef.current.get(currentRunKey);
    if (cached) {
      if (
        lastDisplayedKeyRef.current !== currentRunKey ||
        displayedRunKey !== currentRunKey ||
        status === 'idle' ||
        status === 'initializing'
      ) {
        cancelAll();
        cancelSweep(true);
        applyCachedEntry(
          cached,
          currentRunKey,
          zone,
          season,
          minutes,
          capSec,
          paramsRef.current.budget,
        );
      }
      return;
    }

    if (
      lastDisplayedKeyRef.current === currentRunKey &&
      (activeRunReqIdRef.current !== null || status === 'updating' || status === 'streaming')
    ) {
      return;
    }

    cancelAll();
    clearRunVisuals('updating');
    setErrorMessage(null);
    lastDisplayedKeyRef.current = currentRunKey;

    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      startWorkerRun(zone, season, minutes, capSec);
    }, DEBOUNCE_MS);
  }, [
    active,
    zone,
    season,
    minutes,
    capSec,
    excludedKey,
    currentRunKey,
    fixedEvalActive,
    displayedRunKey,
    status,
    cancelAll,
    cancelSweep,
    clearRunVisuals,
    applyCachedEntry,
    startWorkerRun,
  ]);

  const flushNow = useCallback(() => {
    const p = paramsRef.current;
    if (!p.active || p.fixedEvalActive) return;
    if (readyZoneRef.current !== p.zone) return;
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
      startWorkerRun(p.zone, p.season, p.minutes, p.capSec);
    }
  }, [startWorkerRun]);

  // Slice cached canopies whenever budget 1-5 changes, keeping counts/map/delta strictly in sync.
  useEffect(() => {
    if (!active || fixedEvalActive) return;
    if (displayedRunKey !== currentRunKey) return;
    if (activeRunReqIdRef.current !== null || activeEvalReqIdRef.current !== null) return;
    if (status !== 'ready') return;

    const entry = cacheRef.current.get(currentRunKey);
    if (!entry) return;
    const slice = entry.allCanopies.slice(0, budget);
    const rest = entry.allCanopies.slice(budget);
    const sliceEdges = slice.map((c) => c.edgeIndex);
    const expectedKey = evalCacheKey(zone, season, minutes, capSec, sliceEdges);
    const shownMatchesSlice = sameSortedEdges(
      primaryCanopies.map((c) => c.edgeIndex),
      sliceEdges,
    );

    if (shownMatchesSlice && syncedEvalKey === expectedKey) return;

    const now = performance.now();
    setPrimaryCanopies(slice.map((c) => ({ ...c, revealStartedAt: now, instant: true })));
    setFurtherOptions(rest);
    setWitness(null);

    const cachedEval =
      slice.length === 0
        ? { counts: entry.baselineCounts, categories: entry.baselineCategories }
        : evalCacheRef.current.get(expectedKey);
    if (cachedEval) {
      const catsCopy = { ...cachedEval.categories };
      countsRef.current = cachedEval.counts;
      categoriesRef.current = catsCopy;
      setCounts(cachedEval.counts);
      setCategories(catsCopy);
      setSyncedEvalKey(expectedKey);
    } else {
      countsRef.current = null;
      categoriesRef.current = null;
      sendBudgetEval(zone, minutes, season, capSec, sliceEdges);
    }
  }, [
    active,
    fixedEvalActive,
    displayedRunKey,
    currentRunKey,
    status,
    budget,
    zone,
    season,
    minutes,
    capSec,
    primaryCanopies,
    syncedEvalKey,
    sendBudgetEval,
  ]);

  // Queue the 6-hour sweepDay strictly AFTER done + reveal + any budget evaluate settle.
  useEffect(() => {
    if (!active || fixedEvalActive) {
      cancelSweep(false);
      return;
    }
    if (status !== 'ready' || displayedRunKey !== currentRunKey) return;
    if (readyZoneRef.current !== zone) return;
    if (activeRunReqIdRef.current !== null || activeEvalReqIdRef.current !== null) return;
    if (revealQueueRef.current.length > 0 || flipTimersRef.current.length > 0) return;

    const entry = cacheRef.current.get(currentRunKey);
    if (!entry) return;
    const sliceEdges = normalizeEdgeIndices(
      entry.allCanopies.slice(0, budget).map((c) => c.edgeIndex),
    );
    const expectedEval = evalCacheKey(zone, season, minutes, capSec, sliceEdges);
    if (syncedEvalKey !== expectedEval) return;

    const sKey = sweepCacheKey(zone, season, capSec, sliceEdges);
    const cachedSweep = sweepCacheRef.current.get(sKey);
    if (cachedSweep) {
      if (activeSweepReqIdRef.current !== null) {
        cancelSweep(false);
      }
      if (sweep !== cachedSweep || sweepStatus !== 'ready') {
        setSweep(cachedSweep);
        setSweepPartialHours(cachedSweep.hours);
        setSweepStatus('ready');
        setSweepProgress(null);
      }
      return;
    }

    if (activeSweepReqIdRef.current !== null && activeSweepKeyRef.current === sKey) {
      return;
    }

    const client = clientRef.current;
    if (!client) return;
    cancelSweep(true);
    activeSweepKeyRef.current = sKey;
    setSweepStatus('running');
    setSweepPartialHours([]);
    setSweepProgress({ completed: 0, total: 6 });
    const reqId = client.sweepDay({
      season,
      capSec,
      edgeIndices: sliceEdges,
      allowRevisit: false,
    });
    activeSweepReqIdRef.current = reqId;
  }, [
    active,
    fixedEvalActive,
    status,
    displayedRunKey,
    currentRunKey,
    zone,
    season,
    minutes,
    capSec,
    budget,
    syncedEvalKey,
    sweep,
    sweepStatus,
    cancelSweep,
  ]);

  // Handle witness lookup whenever selectedBuildingId changes.
  useEffect(() => {
    if (!active || !selectedBuildingId) {
      activeWitnessReqIdRef.current = null;
      setWitness(null);
      return;
    }
    const client = clientRef.current;
    if (!client || readyZoneRef.current !== zone) return;

    const activeEdges = normalizeEdgeIndices(
      fixedEvalActive ? fixedEdgeIndices : primaryCanopies.map((c) => c.edgeIndex),
    );
    const expectedSnap = evalCacheKey(zone, season, minutes, capSec, activeEdges);
    if (workerSnapKeyRef.current !== expectedSnap) {
      // Sync worker witnessSnapshot FIFO before witness lookup.
      if (activeSweepReqIdRef.current !== null) {
        activeSweepReqIdRef.current = null;
        activeSweepKeyRef.current = null;
        setSweepStatus('idle');
        setSweepProgress(null);
      }
      client.evaluate({
        minutes,
        season,
        capSec,
        edgeIndices: activeEdges,
        allowRevisit: false,
      });
      workerSnapKeyRef.current = expectedSnap;
    }

    const reqId = client.witness(selectedBuildingId);
    activeWitnessReqIdRef.current = reqId;
    setWitness({
      buildingId: selectedBuildingId,
      loading: true,
      category: categoriesRef.current?.[selectedBuildingId] ?? null,
      before: null,
      after: null,
      receivedAt: performance.now(),
    });
  }, [
    active,
    selectedBuildingId,
    zone,
    season,
    minutes,
    capSec,
    fixedEvalActive,
    fixedEdgeIndices,
    primaryCanopies,
  ]);

  const evaluateFixed = useCallback(
    (
      evalMinutes: number,
      evalSeason: SeasonId,
      evalCapSec: ShadeGapCapSec,
      edgeIndices: readonly number[],
      onSettled: () => void,
    ) => {
      const client = clientRef.current;
      if (!client || readyZoneRef.current !== paramsRef.current.zone) {
        onSettled();
        return;
      }
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (activeRunReqIdRef.current !== null) {
        client.cancel(activeRunReqIdRef.current);
        activeRunReqIdRef.current = null;
      }
      if (activeSweepReqIdRef.current !== null) {
        client.cancel(activeSweepReqIdRef.current);
        activeSweepReqIdRef.current = null;
        activeSweepKeyRef.current = null;
        setSweepStatus('idle');
        setSweepProgress(null);
      }
      runTokenRef.current++;
      setRankingProgress(null);
      activeEvalPurposeRef.current = 'fixed';
      expectedBudgetEvalKeyRef.current = null;
      evalSettledCbRef.current = onSettled;
      setStatus('updating');
      const reqId = client.evaluate({
        minutes: evalMinutes,
        season: evalSeason,
        capSec: evalCapSec,
        edgeIndices: normalizeEdgeIndices(edgeIndices),
        allowRevisit: false,
      });
      activeEvalReqIdRef.current = reqId;
    },
    [],
  );

  const retry = useCallback(() => {
    setErrorMessage(null);
    lastDisplayedKeyRef.current = null;
    readyZoneRef.current = null;
    workerSnapKeyRef.current = null;
    setRetrySeq((prev) => prev + 1);
  }, []);

  const expectedSliceEdges = normalizeEdgeIndices(
    allCanopies.slice(0, budget).map((c) => c.edgeIndex),
  );
  const expectedSliceEvalKey = evalCacheKey(zone, season, minutes, capSec, expectedSliceEdges);
  const isSyncing =
    !fixedEvalActive &&
    (displayedRunKey !== currentRunKey ||
      syncedEvalKey !== expectedSliceEvalKey ||
      activeEvalReqIdRef.current !== null ||
      activeRunReqIdRef.current !== null);

  const openRun = cacheRef.current.get(runCacheKey(zone, season, minutes, capSec, []));
  const unconstrainedCanopies = openRun ? openRun.allCanopies : undefined;

  let delta: number | null = null;
  if (
    normalizedExcluded.length > 0 &&
    status === 'ready' &&
    !fixedEvalActive &&
    !isSyncing &&
    counts &&
    openRun &&
    displayedRunKey === currentRunKey
  ) {
    delta = compareAtBudget(
      allCanopies,
      openRun.allCanopies,
      openRun.baselineCounts.baseline,
      budget,
    ).delta;
  }

  return {
    status,
    isSyncing,
    delta,
    errorMessage,
    counts,
    categories,
    allCanopies,
    primaryCanopies,
    furtherOptions,
    topAlternatives,
    unconstrainedCanopies,
    rankingProgress,
    sweep,
    sweepHours: sweepStatus === 'running' ? sweepPartialHours : (sweep?.hours ?? []),
    sweepStatus,
    sweepProgress,
    displayedScenarioKey: displayedRunKey,
    witness,
    stoppedReason,
    retry,
    evaluateFixed,
    cancelAll,
    flushNow,
  };
}
