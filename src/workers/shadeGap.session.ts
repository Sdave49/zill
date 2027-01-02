import type { CoolingHub, ZoneDataset, ZoneId } from '../types/geo';
import { createRuntime, type RuntimeGraphEdge, type ZoneRuntime } from '../engine/runtime';
import { optimizeCanopies } from '../engine/shadeGap/optimize';
import {
  buildWitnessPath,
  classifyAllDestinations,
  classifyDestination,
  resolveDestinations,
  resolveStationSources,
  searchReach,
} from '../engine/shadeGap/reach';
import {
  evaluateCanopySet,
  SWEEP_MINUTES,
  sweepDayHours,
  type SweepHour,
} from '../engine/shadeGap/sweepDay';
import type {
  Destination,
  ReachResult,
} from '../engine/shadeGap/types';
import type {
  EvaluateRequest,
  RunRequest,
  ShadeGapRequest,
  ShadeGapResponse,
  SweepDayRequest,
} from './shadeGap.protocol';

export interface LoadedZoneData {
  readonly dataset: ZoneDataset;
  readonly hubs: readonly CoolingHub[];
}

export interface ShadeGapSessionDeps {
  readonly post: (message: ShadeGapResponse) => void;
  readonly schedule: (callback: () => void) => () => void;
  readonly loadZoneData: (zone: ZoneId) => Promise<LoadedZoneData>;
  readonly now?: () => number;
  readonly sliceYields?: number;
}

export interface ShadeGapSession {
  handleMessage: (message: ShadeGapRequest) => Promise<void>;
  dispose: () => void;
}

interface SnapshotState {
  readonly adjacency: readonly (readonly RuntimeGraphEdge[])[];
  readonly noCap: ReachResult;
  readonly baseline: ReachResult;
  readonly current: ReachResult;
  readonly canopies: ReadonlySet<number>;
}

function countCategories(categories: Readonly<Record<string, string>>): {
  tooFarCount: number;
  notCountedCount: number;
  lostToSunCount: number;
  reconnectedCount: number;
} {
  let tooFarCount = 0;
  let notCountedCount = 0;
  let lostToSunCount = 0;
  let reconnectedCount = 0;
  for (const key of Object.keys(categories)) {
    const cat = categories[key];
    if (cat === 'tooFar') tooFarCount++;
    else if (cat === 'notCounted') notCountedCount++;
    else if (cat === 'lostToSun') lostToSunCount++;
    else if (cat === 'reconnected') reconnectedCount++;
  }
  return { tooFarCount, notCountedCount, lostToSunCount, reconnectedCount };
}

/**
 * Pure session logic for the Shade Gap Web Worker.
 * Message posting, scheduling, and data loading are injected so the session is testable in Node.
 * Any new run or zone switch cancels the active run and prevents stale messages from being posted.
 */
export function createShadeGapSession(deps: ShadeGapSessionDeps): ShadeGapSession {
  const { post, schedule, loadZoneData } = deps;
  const now = deps.now ?? (() => performance.now());
  const sliceYields = Math.max(1, deps.sliceYields ?? 2);

  let disposed = false;
  let initEpoch = 0;
  let runtime: ZoneRuntime | null = null;
  let destinations: readonly Destination[] = [];
  let sources: readonly number[] = [];

  let activeRunId: number | null = null;
  let activeGenerator: Generator<unknown, unknown, void> | null = null;
  let cancelScheduled: (() => void) | null = null;
  let activeCanopySet = new Set<number>();
  let snapshot: SnapshotState | null = null;
  let witnessSnapshot: SnapshotState | null = null;

  const stopActiveRun = (emitCancelled: boolean): void => {
    if (cancelScheduled !== null) {
      cancelScheduled();
      cancelScheduled = null;
    }
    activeGenerator = null;
    if (activeRunId !== null) {
      const stoppedId = activeRunId;
      activeRunId = null;
      if (emitCancelled && !disposed) {
        post({ type: 'cancelled', requestId: stoppedId });
      }
    }
  };

  const handleInit = async (zone: ZoneId, requestId: number): Promise<void> => {
    stopActiveRun(true);
    const epoch = ++initEpoch;
    runtime = null;
    destinations = [];
    sources = [];
    snapshot = null;
    witnessSnapshot = null;

    try {
      const { dataset, hubs } = await loadZoneData(zone);
      if (disposed || epoch !== initEpoch) return;

      const nextRuntime = createRuntime(dataset, hubs);
      const nextDestinations = resolveDestinations(nextRuntime);
      const nextSources = resolveStationSources(nextRuntime);
      runtime = nextRuntime;
      destinations = nextDestinations;
      sources = nextSources;

      let notCountedCount = 0;
      for (let i = 0; i < nextDestinations.length; i++) {
        if (nextDestinations[i]!.nodeId === null) notCountedCount++;
      }

      post({
        type: 'ready',
        requestId,
        zone,
        totalDestinations: nextDestinations.length,
        notCountedCount,
      });
    } catch (err) {
      if (disposed || epoch !== initEpoch) return;
      const message = err instanceof Error ? err.message : 'Failed to load zone data.';
      post({ type: 'error', requestId, message });
    }
  };

  const handleRun = (req: RunRequest): void => {
    stopActiveRun(true);
    if (disposed) return;

    if (runtime === null) {
      post({
        type: 'error',
        requestId: req.requestId,
        message: 'Zone is not initialized. Send init before run.',
      });
      return;
    }

    const runId = req.requestId;
    const allowRevisit = req.allowRevisit ?? false;
    const startMs = now();
    const activeRuntime = runtime;
    const adjacency = activeRuntime.buildAdjacency(req.season, req.minutes, 'commuter');

    const noCap = searchReach({
      adjacency,
      sources,
      destinations,
      capSec: Infinity,
      allowRevisit,
    });

    const baseline = searchReach({
      adjacency,
      sources,
      destinations,
      capSec: req.capSec,
      allowRevisit,
    });

    activeRunId = runId;
    activeCanopySet = new Set<number>();
    const baseSnapshot: SnapshotState = {
      adjacency,
      noCap,
      baseline,
      current: baseline,
      canopies: activeCanopySet,
    };
    snapshot = baseSnapshot;
    witnessSnapshot = baseSnapshot;

    const baseCategories = classifyAllDestinations(noCap, baseline, baseline);
    const baseCounts = countCategories(baseCategories);
    post({
      type: 'baseline',
      requestId: runId,
      noCapCount: noCap.reachableCount,
      cappedCount: baseline.reachableCount,
      tooFarCount: baseCounts.tooFarCount,
      notCountedCount: baseCounts.notCountedCount,
      lostToSunCount: baseCounts.lostToSunCount,
      totalDestinations: baseline.totalDestinations,
      categories: baseCategories,
    });

    if (disposed || activeRunId !== runId) return;

    const gen = optimizeCanopies(activeRuntime, {
      season: req.season,
      minutes: req.minutes,
      capSec: req.capSec,
      minCanopyM: req.minCanopyM,
      maxCanopies: req.maxCanopies,
      allowRevisit,
      sources,
      destinations,
      precomputedNoCap: noCap,
      precomputedBaseline: baseline,
      excludedEdgeIndices: req.excludedEdgeIndices,
    });
    activeGenerator = gen;

    const runSlice = (): void => {
      cancelScheduled = null;
      if (disposed || activeRunId !== runId || activeGenerator !== gen) return;

      try {
        for (let step = 0; step < sliceYields; step++) {
          const next = gen.next();
          if (disposed || activeRunId !== runId || activeGenerator !== gen) return;

          if (next.done) {
            activeGenerator = null;
            activeRunId = null;
            return;
          }

          const event = next.value;
          if (event.kind === 'progress' && event.progress.ranking) {
            post({
              type: 'progress',
              requestId: runId,
              progress: event.progress,
            });
          } else if (event.kind === 'canopy') {
            activeCanopySet.add(event.canopy.edgeIndex);
            const nextSnap: SnapshotState = {
              adjacency,
              noCap,
              baseline,
              current: event.reach,
              canopies: new Set<number>(activeCanopySet),
            };
            snapshot = nextSnap;
            if (activeCanopySet.size <= 3) {
              witnessSnapshot = nextSnap;
            }
            const cats = classifyAllDestinations(noCap, baseline, event.reach);
            const counts = countCategories(cats);
            post({
              type: 'canopy',
              requestId: runId,
              canopy: event.canopy,
              lostToSunCount: counts.lostToSunCount,
              reconnectedCount: counts.reconnectedCount,
            });
          } else if (event.kind === 'done') {
            const { result } = event;
            const finalSnap: SnapshotState = {
              adjacency,
              noCap: result.noCap,
              baseline: result.baseline,
              current: result.finalReach,
              canopies: new Set<number>(activeCanopySet),
            };
            snapshot = finalSnap;
            if (activeCanopySet.size <= 3) {
              witnessSnapshot = finalSnap;
            }
            const cats = classifyAllDestinations(result.noCap, result.baseline, result.finalReach);
            const counts = countCategories(cats);
            activeGenerator = null;
            activeRunId = null;
            post({
              type: 'done',
              requestId: runId,
              canopies: result.canopies,
              totalReachable: result.finalReach.reachableCount,
              noCapCount: result.noCap.reachableCount,
              baselineCount: result.baseline.reachableCount,
              tooFarCount: counts.tooFarCount,
              notCountedCount: counts.notCountedCount,
              lostToSunCount: counts.lostToSunCount,
              reconnectedCount: counts.reconnectedCount,
              stoppedReason: result.stoppedReason,
              regressedIds: result.regressedIds,
              regressionEdgeIndex: result.regressionEdgeIndex,
              durationMs: now() - startMs,
              topAlternatives: result.topAlternatives,
              excludedEdgeIndices: result.excludedEdgeIndices,
            });
            return;
          }
        }
      } catch (err) {
        if (disposed || activeRunId !== runId) return;
        activeGenerator = null;
        activeRunId = null;
        const message = err instanceof Error ? err.message : 'Shade gap calculation failed.';
        post({ type: 'error', requestId: runId, message });
        return;
      }

      if (!disposed && activeRunId === runId && activeGenerator === gen) {
        cancelScheduled = schedule(runSlice);
      }
    };

    cancelScheduled = schedule(runSlice);
  };

  const handleEvaluate = (req: EvaluateRequest): void => {
    stopActiveRun(true);
    if (disposed) return;
    if (runtime === null) {
      post({
        type: 'error',
        requestId: req.requestId,
        message: 'Zone is not initialized. Send init before evaluate.',
      });
      return;
    }

    const evalSnap: SnapshotState = evaluateCanopySet(runtime, {
      ...req,
      sources,
      destinations,
    });
    const { noCap, baseline, current } = evalSnap;
    snapshot = evalSnap;
    witnessSnapshot = evalSnap;

    const categories = classifyAllDestinations(noCap, baseline, current);
    const counts = countCategories(categories);
    post({
      type: 'evaluate',
      requestId: req.requestId,
      minutes: req.minutes,
      season: req.season,
      capSec: req.capSec,
      edgeIndices: req.edgeIndices,
      noCapCount: noCap.reachableCount,
      baselineCount: baseline.reachableCount,
      totalReachable: current.reachableCount,
      tooFarCount: counts.tooFarCount,
      notCountedCount: counts.notCountedCount,
      lostToSunCount: counts.lostToSunCount,
      reconnectedCount: counts.reconnectedCount,
      categories,
    });
  };

  const handleSweepDay = (req: SweepDayRequest): void => {
    stopActiveRun(true);
    if (disposed) return;
    if (runtime === null) {
      post({
        type: 'error',
        requestId: req.requestId,
        message: 'Zone is not initialized. Send init before sweepDay.',
      });
      return;
    }

    const runId = req.requestId;
    const gen = sweepDayHours(runtime, { ...req, sources, destinations });
    const hours: SweepHour[] = [];
    activeRunId = runId;
    activeGenerator = gen;

    // One hour per slice, so a cancel message can land between hours.
    const runSlice = (): void => {
      cancelScheduled = null;
      if (disposed || activeRunId !== runId || activeGenerator !== gen) return;
      try {
        const next = gen.next();
        if (!next.done) {
          hours.push(next.value);
          post({
            type: 'sweepProgress',
            requestId: runId,
            completed: hours.length,
            total: SWEEP_MINUTES.length,
            hour: next.value,
          });
        }
        if (disposed || activeRunId !== runId || activeGenerator !== gen) return;
        if (hours.length < SWEEP_MINUTES.length) {
          cancelScheduled = schedule(runSlice);
          return;
        }
        activeGenerator = null;
        activeRunId = null;
        post({
          type: 'sweepDay',
          requestId: runId,
          season: req.season,
          capSec: req.capSec,
          edgeIndices: req.edgeIndices,
          hours,
        });
      } catch (err) {
        if (disposed || activeRunId !== runId) return;
        activeGenerator = null;
        activeRunId = null;
        const message = err instanceof Error ? err.message : 'All-day sweep failed.';
        post({ type: 'error', requestId: runId, message });
      }
    };

    cancelScheduled = schedule(runSlice);
  };

  const handleCancel = (requestId: number): void => {
    if (activeRunId === requestId) {
      stopActiveRun(true);
    }
  };

  const handleWitness = (requestId: number, buildingId: string): void => {
    if (disposed) return;
    const activeSnap = witnessSnapshot ?? snapshot;
    if (runtime === null || activeSnap === null) {
      post({
        type: 'error',
        requestId,
        message: 'No shade gap run available for witness lookup.',
      });
      return;
    }

    const dest = activeSnap.noCap.destinations.find((d) => d.buildingId === buildingId);
    if (!dest) {
      post({
        type: 'error',
        requestId,
        message: `Unknown building ID: ${buildingId}`,
      });
      return;
    }

    const category = classifyDestination(
      dest,
      activeSnap.noCap,
      activeSnap.baseline,
      activeSnap.current,
    );
    const before = buildWitnessPath(
      activeSnap.noCap,
      buildingId,
      activeSnap.adjacency,
      runtime.dataset.nodes,
    );
    const after = buildWitnessPath(
      activeSnap.current,
      buildingId,
      activeSnap.adjacency,
      runtime.dataset.nodes,
      activeSnap.canopies,
    );

    post({
      type: 'witness',
      requestId,
      buildingId,
      category,
      before,
      after,
    });
  };

  return {
    async handleMessage(message: ShadeGapRequest): Promise<void> {
      if (disposed) return;
      switch (message.type) {
        case 'init':
          await handleInit(message.zone, message.requestId ?? 0);
          return;
        case 'run':
          handleRun(message);
          return;
        case 'evaluate':
          handleEvaluate(message);
          return;
        case 'sweepDay':
          handleSweepDay(message);
          return;
        case 'cancel':
          handleCancel(message.requestId);
          return;
        case 'witness':
          handleWitness(message.requestId, message.buildingId);
          return;
      }
    },
    dispose(): void {
      disposed = true;
      initEpoch++;
      stopActiveRun(false);
    },
  };
}
