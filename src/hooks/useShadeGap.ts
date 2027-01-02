import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_MAX_CANOPIES,
  DEFAULT_MIN_CANOPY_M,
  type CanopyChoice,
  type DestinationCategory,
  type OptimizeStoppedReason,
  type ShadeGapCapSec,
  type WitnessPath,
} from '../engine/shadeGap/types';
import type { SeasonId, ZoneId } from '../types/geo';
import { createShadeGapClient, type ShadeGapClient } from '../workers/shadeGapClient';
import type { ShadeGapResponse } from '../workers/shadeGap.protocol';

const DEBOUNCE_MS = 250;
const CANOPY_REVEAL_GAP_MS = 500;
const BUILDING_FLIP_DELAY_MS = 350;
const PRIMARY_CANOPY_COUNT = 3;

export type ShadeGapStatus = 'idle' | 'initializing' | 'updating' | 'streaming' | 'ready' | 'error';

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

interface CachedRun {
  readonly counts: ShadeGapCounts;
  readonly categories: Readonly<Record<string, DestinationCategory>>;
  readonly primaryCanopies: readonly CanopyChoice[];
  readonly furtherOptions: readonly CanopyChoice[];
  readonly stoppedReason: OptimizeStoppedReason;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function cacheKey(zone: ZoneId, season: SeasonId, minutes: number, capSec: ShadeGapCapSec, excluded: readonly number[] = []): string {
  return `${zone}|${season}|${minutes}|${capSec}|${excluded.join(',')}`;
}

function snapshotKey(
  zone: ZoneId,
  season: SeasonId,
  minutes: number,
  capSec: ShadeGapCapSec,
  edgeIndices: readonly number[],
): string {
  return `${zone}|${season}|${minutes}|${capSec}|${edgeIndices.join(',')}`;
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
  readonly delta: number | null;
  readonly errorMessage: string | null;
  readonly counts: ShadeGapCounts | null;
  readonly categories: Readonly<Record<string, DestinationCategory>> | null;
  readonly primaryCanopies: readonly AnimatedCanopy[];
  readonly furtherOptions: readonly CanopyChoice[];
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
  const [primaryCanopies, setPrimaryCanopies] = useState<readonly AnimatedCanopy[]>([]);
  const [furtherOptions, setFurtherOptions] = useState<readonly CanopyChoice[]>([]);
  const [witness, setWitness] = useState<ShadeGapWitnessState | null>(null);
  const [stoppedReason, setStoppedReason] = useState<OptimizeStoppedReason | null>(null);
  const [retrySeq, setRetrySeq] = useState(0);

  const clientRef = useRef<ShadeGapClient | null>(null);
  const readyZoneRef = useRef<ZoneId | null>(null);
  const initReqIdRef = useRef<number | null>(null);
  const activeRunReqIdRef = useRef<number | null>(null);
  const activeEvalReqIdRef = useRef<number | null>(null);
  const activeWitnessReqIdRef = useRef<number | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const revealTimerRef = useRef<number | null>(null);
  const flipTimersRef = useRef<number[]>([]);
  const evalSettledCbRef = useRef<(() => void) | null>(null);

  const runTokenRef = useRef(0);
  const lastRevealAtRef = useRef(0);
  const cacheRef = useRef<Map<string, CachedRun>>(new Map());
  const workerSnapKeyRef = useRef<string | null>(null);
  const lastDisplayedKeyRef = useRef<string | null>(null);

  // Per-run mutable buffers for streaming + caching without losing 3-canopy consistency.
  const runMetaRef = useRef<{
    key: string;
    zone: ZoneId;
    season: SeasonId;
    minutes: number;
    capSec: ShadeGapCapSec;
    baselineCounts: ShadeGapCounts | null;
    baselineCategories: Record<string, DestinationCategory> | null;
    categoriesAt3: Record<string, DestinationCategory> | null;
    countsAt3: ShadeGapCounts | null;
    primaryBuffer: CanopyChoice[];
    furtherBuffer: CanopyChoice[];
    stoppedReason: OptimizeStoppedReason | null;
    doneReceived: boolean;
  } | null>(null);
  const revealQueueRef = useRef<CanopyChoice[]>([]);
  const revealedPrimaryCountRef = useRef(0);
  const categoriesRef = useRef<Record<string, DestinationCategory> | null>(null);
  const countsRef = useRef<ShadeGapCounts | null>(null);

  const paramsRef = useRef({
    excluded,
    active,
    zone,
    season,
    minutes,
    capSec,
    selectedBuildingId,
    fixedEvalActive,
    fixedEdgeIndices,
  });
  paramsRef.current = {
    excluded,
    active,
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

  const clearRunVisuals = useCallback((nextStatus: ShadeGapStatus) => {
    categoriesRef.current = null;
    countsRef.current = null;
    revealQueueRef.current = [];
    revealedPrimaryCountRef.current = 0;
    runMetaRef.current = null;
    setStatus(nextStatus);
    setCounts(null);
    setCategories(null);
    setPrimaryCanopies([]);
    setFurtherOptions([]);
    setStoppedReason(null);
    setWitness(null);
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
    activeRunReqIdRef.current = null;
    activeEvalReqIdRef.current = null;
    activeWitnessReqIdRef.current = null;
    revealQueueRef.current = [];
    runMetaRef.current = null;
  }, [clearTimers]);

  const finishRunIfReady = useCallback((token: number) => {
    if (runTokenRef.current !== token) return;
    const meta = runMetaRef.current;
    if (!meta || !meta.doneReceived) return;
    if (revealQueueRef.current.length > 0) return;
    if (flipTimersRef.current.length > 0) return;

    const finalCounts = meta.countsAt3 ?? countsRef.current;
    const finalCategories = meta.categoriesAt3 ?? categoriesRef.current;
    if (finalCounts && finalCategories && meta.stoppedReason) {
      const entry: CachedRun = {
        counts: finalCounts,
        categories: finalCategories,
        primaryCanopies: [...meta.primaryBuffer],
        furtherOptions: [...meta.furtherBuffer],
        stoppedReason: meta.stoppedReason,
      };
      cacheRef.current.set(meta.key, entry);
      setFurtherOptions(entry.furtherOptions);
      setStoppedReason(entry.stoppedReason);
      setStatus('ready');
    }
  }, []);

  const applyCanopyFlip = useCallback(
    (canopy: CanopyChoice, token: number) => {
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
      meta.categoriesAt3 = nextCats;
      meta.countsAt3 = nextCounts;

      setCategories(nextCats);
      setCounts(nextCounts);
    },
    [],
  );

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
        revealedPrimaryCountRef.current++;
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
    const waitMs = revealedPrimaryCountRef.current === 0 ? 0 : Math.max(0, CANOPY_REVEAL_GAP_MS - elapsed);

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
      revealedPrimaryCountRef.current++;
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
    (entry: CachedRun, key: string) => {
      lastDisplayedKeyRef.current = key;
      const now = performance.now();
      const catsCopy = { ...entry.categories };
      categoriesRef.current = catsCopy;
      countsRef.current = entry.counts;
      setErrorMessage(null);
      setStatus('ready');
      setCounts(entry.counts);
      setCategories(catsCopy);
      setPrimaryCanopies(
        entry.primaryCanopies.map((c) => ({ ...c, revealStartedAt: now, instant: true })),
      );
      setFurtherOptions(entry.furtherOptions);
      setStoppedReason(entry.stoppedReason);
    },
    [],
  );

  const startWorkerRun = useCallback(
    (targetZone: ZoneId, targetSeason: SeasonId, targetMinutes: number, targetCap: ShadeGapCapSec) => {
      const client = clientRef.current;
      if (!client || readyZoneRef.current !== targetZone) return;

      const key = cacheKey(targetZone, targetSeason, targetMinutes, targetCap, paramsRef.current.excluded);
      const cached = cacheRef.current.get(key);
      if (cached) {
        applyCachedEntry(cached, key);
        return;
      }

      runTokenRef.current++;
      clearTimers();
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
        excludedEdgeIndices: paramsRef.current.excluded,
      });
      activeRunReqIdRef.current = reqId;
      runMetaRef.current = {
        key,
        zone: targetZone,
        season: targetSeason,
        minutes: targetMinutes,
        capSec: targetCap,
        baselineCounts: null,
        baselineCategories: null,
        categoriesAt3: null,
        countsAt3: null,
        primaryBuffer: [],
        furtherBuffer: [],
        stoppedReason: null,
        doneReceived: false,
      };
    },
    [applyCachedEntry, clearRunVisuals, clearTimers],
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
          setErrorMessage(msg.message || 'Shade Gap calculation failed.');
          setStatus('error');
          return;
        }
        if (msg.requestId === activeEvalReqIdRef.current) {
          activeEvalReqIdRef.current = null;
          const cb = evalSettledCbRef.current;
          evalSettledCbRef.current = null;
          setErrorMessage(msg.message || 'Couldn’t evaluate fixed canopies at this hour.');
          setStatus('error');
          cb?.();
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
        meta.baselineCategories = baseCats;
        meta.countsAt3 = baseCounts;
        meta.categoriesAt3 = baseCats;
        categoriesRef.current = baseCats;
        countsRef.current = baseCounts;
        workerSnapKeyRef.current = snapshotKey(meta.zone, meta.season, meta.minutes, meta.capSec, []);
        setStatus('streaming');
        setCounts(baseCounts);
        setCategories(baseCats);
        return;
      }

      if (msg.type === 'canopy') {
        if (msg.requestId !== activeRunReqIdRef.current) return;
        const meta = runMetaRef.current;
        if (!meta) return;

        if (meta.primaryBuffer.length < PRIMARY_CANOPY_COUNT) {
          meta.primaryBuffer.push(msg.canopy);
          workerSnapKeyRef.current = snapshotKey(
            meta.zone,
            meta.season,
            meta.minutes,
            meta.capSec,
            meta.primaryBuffer.map((c) => c.edgeIndex),
          );
          revealQueueRef.current.push(msg.canopy);
          pumpQueueRef.current(runTokenRef.current);
        } else {
          meta.furtherBuffer.push(msg.canopy);
        }
        return;
      }

      if (msg.type === 'done') {
        if (msg.requestId !== activeRunReqIdRef.current) return;
        activeRunReqIdRef.current = null;
        const meta = runMetaRef.current;
        if (!meta) return;
        meta.stoppedReason = msg.stoppedReason;
        meta.doneReceived = true;
        finishRunIfReady(runTokenRef.current);
        return;
      }

      if (msg.type === 'evaluate') {
        if (msg.requestId !== activeEvalReqIdRef.current) return;
        activeEvalReqIdRef.current = null;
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
            msg.baselineCount + msg.lostToSunCount + msg.reconnectedCount + msg.tooFarCount + msg.notCountedCount,
        };
        const nextCats: Record<string, DestinationCategory> = { ...msg.categories };
        categoriesRef.current = nextCats;
        countsRef.current = nextCounts;
        workerSnapKeyRef.current = snapshotKey(p.zone, msg.season, msg.minutes, msg.capSec, msg.edgeIndices);
        setErrorMessage(null);
        setCounts(nextCounts);
        setCategories(nextCats);
        setStatus('ready');
        const cb = evalSettledCbRef.current;
        evalSettledCbRef.current = null;
        cb?.();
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

  // Trigger run on parameter change with immediate cancel + neutral state + 250 ms debounce.
  useEffect(() => {
    if (!active || fixedEvalActive) return;
    if (readyZoneRef.current !== zone) return;

    const key = cacheKey(zone, season, minutes, capSec, excluded);
    const cached = cacheRef.current.get(key);
    if (cached) {
      if (lastDisplayedKeyRef.current !== key || status === 'idle' || status === 'initializing') {
        cancelAll();
        applyCachedEntry(cached, key);
      }
      return;
    }

    if (lastDisplayedKeyRef.current === key && (activeRunReqIdRef.current !== null || status === 'updating')) {
      return;
    }

    // Immediate cancellation, neutral buildings, "Updating" label.
    cancelAll();
    clearRunVisuals('updating');
    setErrorMessage(null);
    lastDisplayedKeyRef.current = key;

    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      startWorkerRun(zone, season, minutes, capSec);
    }, DEBOUNCE_MS);
  }, [active, zone, season, minutes, capSec, fixedEvalActive, cancelAll, clearRunVisuals, applyCachedEntry, startWorkerRun, status, excluded]);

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

  // Handle witness lookup whenever selectedBuildingId changes.
  useEffect(() => {
    if (!active || !selectedBuildingId) {
      activeWitnessReqIdRef.current = null;
      setWitness(null);
      return;
    }
    const client = clientRef.current;
    if (!client || readyZoneRef.current !== zone) return;

    const activeEdges = fixedEvalActive
      ? fixedEdgeIndices
      : primaryCanopies.map((c) => c.edgeIndex);
    const expectedSnap = snapshotKey(zone, season, minutes, capSec, activeEdges);
    if (workerSnapKeyRef.current !== expectedSnap) {
      // Worker holds another cached run's snapshot; sync it FIFO before witness lookup.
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
  }, [active, selectedBuildingId, zone, season, minutes, capSec, fixedEvalActive, fixedEdgeIndices, primaryCanopies]);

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
      runTokenRef.current++;
      evalSettledCbRef.current = onSettled;
      setStatus('updating');
      const reqId = client.evaluate({
        minutes: evalMinutes,
        season: evalSeason,
        capSec: evalCapSec,
        edgeIndices,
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

  // Slice the computed canopies to the budget, then recolour the map for that slice.
  useEffect(() => {
    if (!active || fixedEvalActive || status !== 'ready') return;
    const entry = cacheRef.current.get(lastDisplayedKeyRef.current ?? '');
    if (!entry) return;
    const all = [...entry.primaryCanopies, ...entry.furtherOptions];
    const slice = all.slice(0, budget);
    const ids = (list: readonly CanopyChoice[]) => list.map((c) => c.edgeIndex).join(',');
    const shown = countsRef.current === entry.counts ? entry.primaryCanopies : primaryCanopies;
    if (ids(slice) === ids(shown)) return;
    const now = performance.now();
    setPrimaryCanopies(slice.map((c) => ({ ...c, revealStartedAt: now, instant: true })));
    setFurtherOptions(all.slice(budget));
    evaluateFixed(minutes, season, capSec, slice.map((c) => c.edgeIndex), () => {});
  }, [active, fixedEvalActive, status, budget, primaryCanopies, minutes, season, capSec, evaluateFixed]);

  let delta: number | null = null;
  const open = cacheRef.current.get(cacheKey(zone, season, minutes, capSec));
  if (excluded.length > 0 && status === 'ready' && !fixedEvalActive && counts && open) {
    const best = [...open.primaryCanopies, ...open.furtherOptions].slice(0, budget);
    delta = counts.withPrimary - (best[best.length - 1]?.totalReachable ?? open.counts.baseline);
  }

  return {
    delta,
    status,
    errorMessage,
    counts,
    categories,
    primaryCanopies,
    furtherOptions,
    witness,
    stoppedReason,
    retry,
    evaluateFixed,
    cancelAll,
    flushNow,
  };
}
