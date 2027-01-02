import type { EdgeExposure } from '../../types/geo';
import { isOpen } from '../hours';
import type { ZoneRuntime } from '../runtime';
import { getSunState } from '../solar';
import { resolveDestinations, resolveStationSources, searchReach } from './reach';
import {
  DEFAULT_ALTERNATIVES,
  DEFAULT_BUDGET,
  DEFAULT_CAP_SEC,
  DEFAULT_MAX_CANOPIES,
  DEFAULT_MIN_CANOPY_M,
  MAX_BUDGET,
  MAX_CANOPY_M,
  MIN_BUDGET,
  PROGRESS_INTERVAL,
  type CanopyAlternative,
  type CanopyChoice,
  type OptimizeEvent,
  type OptimizeOptions,
  type OptimizeResult,
  type ReachResult,
} from './types';

/** Clamps a canopy budget to 1..5; non-finite or missing values use the fallback. */
export function clampBudget(value: number | undefined, fallback: number = DEFAULT_BUDGET): number {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  return Math.min(MAX_BUDGET, Math.max(MIN_BUDGET, Math.floor(value)));
}

/** Sorted, unique, non-negative integer edge indices. */
export function normalizeEdgeIndices(indices: Iterable<number> | undefined): number[] {
  const unique = new Set<number>();
  for (const index of indices ?? []) {
    if (Number.isInteger(index) && index >= 0) unique.add(index);
  }
  return [...unique].sort((a, b) => a - b);
}

/** Buildings reachable with the first `budget` canopies (all of them when fewer were chosen). */
export function reachableAtBudget(
  canopies: readonly CanopyChoice[],
  baselineCount: number,
  budget: number,
): number {
  const used = Math.min(clampBudget(budget), canopies.length);
  return used === 0 ? baselineCount : canopies[used - 1]!.totalReachable;
}

/** Signed change against the capped baseline at a budget. */
export function gainAtBudget(
  canopies: readonly CanopyChoice[],
  baselineCount: number,
  budget: number,
): number {
  return reachableAtBudget(canopies, baselineCount, budget) - baselineCount;
}

export interface BudgetComparison {
  readonly constrainedTotal: number;
  readonly unconstrainedTotal: number;
  /** constrained minus unconstrained. May be positive because the optimizer is greedy. */
  readonly delta: number;
}

/** Compares a constrained plan with a cached unconstrained plan of the same scenario. */
export function compareAtBudget(
  constrained: readonly CanopyChoice[],
  unconstrained: readonly CanopyChoice[],
  baselineCount: number,
  budget: number,
): BudgetComparison {
  const constrainedTotal = reachableAtBudget(constrained, baselineCount, budget);
  const unconstrainedTotal = reachableAtBudget(unconstrained, baselineCount, budget);
  return { constrainedTotal, unconstrainedTotal, delta: constrainedTotal - unconstrainedTotal };
}

function findRegressedIds(previous: ReachResult, next: ReachResult): string[] {
  const nextSet = new Set<string>(next.reachableIds);
  const regressed: string[] = [];
  for (let i = 0; i < previous.reachableIds.length; i++) {
    const id = previous.reachableIds[i]!;
    if (!nextSet.has(id)) regressed.push(id);
  }
  return regressed;
}

function findNewlyReconnectedIds(previous: ReachResult, next: ReachResult): string[] {
  const prevSet = new Set<string>(previous.reachableIds);
  const added: string[] = [];
  for (let i = 0; i < next.reachableIds.length; i++) {
    const id = next.reachableIds[i]!;
    if (!prevSet.has(id)) added.push(id);
  }
  return added;
}

function buildExposures(
  runtime: ZoneRuntime,
  season: OptimizeOptions['season'],
  minutes: number,
): EdgeExposure[] {
  const edgeCount = runtime.dataset.edges.length;
  const exposures = new Array<EdgeExposure>(edgeCount * 2);
  const sun = getSunState(season, minutes, runtime.dataset.meta.center);
  for (let edgeIndex = 0; edgeIndex < edgeCount; edgeIndex++) {
    exposures[edgeIndex * 2] = runtime.exposureCache.getExposure(edgeIndex, true, sun);
    exposures[edgeIndex * 2 + 1] = runtime.exposureCache.getExposure(edgeIndex, false, sun);
  }
  return exposures;
}

/**
 * Greedy whole-edge canopy placement generator.
 *
 * Limitations:
 * - Greedy, not globally optimal: choosing the best single edge per step does not guarantee
 *   the best subset of k edges.
 * - Whole edges only: only edges with cover 'open' and minCanopyM <= lengthM <= 60 m are
 *   considered, so a 40 m shade run split across several short edges is never evaluated.
 *
 * Excluded edges are never chosen or suggested, but remain walkable. After the last allowed
 * canopy, one more scoring round ranks the runner-ups (`topAlternatives`).
 *
 * Yields progress every `progressEvery` candidates (default 25) and after each chosen canopy,
 * with no timers inside src/engine so callers drive cancellation between yields.
 * If adding a chosen canopy ever makes a previously reachable building unreachable, the
 * generator stops immediately and reports the regressed building IDs.
 */
export function* optimizeCanopies(
  runtime: ZoneRuntime,
  options: OptimizeOptions,
): Generator<OptimizeEvent, OptimizeResult, void> {
  const capSec = options.capSec ?? DEFAULT_CAP_SEC;
  const minCanopyM = options.minCanopyM ?? DEFAULT_MIN_CANOPY_M;
  const maxCanopies = clampBudget(options.maxCanopies, DEFAULT_MAX_CANOPIES);
  const excluded = new Set<number>(normalizeEdgeIndices(options.excludedEdgeIndices));
  const excludedEdgeIndices = [...excluded];
  const alternativeCount = options.alternativeCount ?? DEFAULT_ALTERNATIVES;
  const allowRevisit = options.allowRevisit ?? false;
  const progressEvery = options.progressEvery ?? PROGRESS_INTERVAL;

  const adjacency = runtime.buildAdjacency(options.season, options.minutes, 'commuter');
  const sources = options.sources ?? resolveStationSources(runtime);
  const destinations = options.destinations ?? resolveDestinations(runtime);
  const exposures = buildExposures(runtime, options.season, options.minutes);

  const noCap =
    options.precomputedNoCap ??
    searchReach({
      adjacency,
      sources,
      destinations,
      capSec: Infinity,
      allowRevisit,
      exposures,
    });

  const baseline =
    options.precomputedBaseline ??
    searchReach({
      adjacency,
      sources,
      destinations,
      capSec,
      allowRevisit,
      exposures,
    });

  const chosen = new Set<number>();
  const canopies: CanopyChoice[] = [];
  let currentReach = baseline;
  let cumulativeMetres = 0;

  const edges = runtime.dataset.edges;
  const nodes = runtime.dataset.nodes;

  const listCandidates = (): number[] => {
    const candidates: number[] = [];
    for (let edgeIndex = 0; edgeIndex < edges.length; edgeIndex++) {
      const edge = edges[edgeIndex]!;
      if (edge.cover !== 'open') continue;
      if (edge.hours !== null && !isOpen(edge.hours, options.minutes)) continue;
      if (edge.lengthM < minCanopyM || edge.lengthM > MAX_CANOPY_M) continue;
      if (chosen.has(edgeIndex) || excluded.has(edgeIndex)) continue;
      if (
        currentReach.bestStreak[edge.a] === Infinity &&
        currentReach.bestStreak[edge.b] === Infinity
      ) {
        continue;
      }
      if (exposures[edgeIndex * 2]!.sunSec <= 0) continue;
      candidates.push(edgeIndex);
    }
    return candidates;
  };

  const trialSearch = (edgeIndex: number): ReachResult => {
    const trialSet = new Set<number>(chosen);
    trialSet.add(edgeIndex);
    return searchReach({
      adjacency,
      sources,
      destinations,
      capSec,
      allowRevisit,
      canopies: trialSet,
      exposures,
    });
  };

  let topAlternatives: CanopyAlternative[] = [];

  for (let round = 1; round <= maxCanopies; round++) {
    const candidates = listCandidates();

    let bestEdgeIndex: number | null = null;
    let bestGain = 0;
    let bestScore = 0;
    let bestReach: ReachResult | null = null;

    for (let i = 0; i < candidates.length; i++) {
      const edgeIndex = candidates[i]!;
      const edge = edges[edgeIndex]!;
      const trialReach = trialSearch(edgeIndex);

      const gain = trialReach.reachableCount - currentReach.reachableCount;
      if (gain > 0) {
        const score = gain / edge.lengthM;
        // Strictly greater preserves lowest edgeIndex on ties since candidates are sorted ascending.
        if (bestEdgeIndex === null || score > bestScore) {
          bestEdgeIndex = edgeIndex;
          bestGain = gain;
          bestScore = score;
          bestReach = trialReach;
        }
      }

      const checked = i + 1;
      if (progressEvery > 0 && checked % progressEvery === 0) {
        yield {
          kind: 'progress',
          progress: {
            round,
            checked,
            totalCandidates: candidates.length,
            bestEdgeIndex,
            bestGain,
            chosenCount: canopies.length,
          },
        };
      }
    }

    if (bestEdgeIndex === null || bestReach === null || bestGain <= 0) {
      const result: OptimizeResult = {
        baseline,
        noCap,
        canopies,
        finalReach: currentReach,
        stoppedReason: 'no-gain',
        regressedIds: [],
        regressionEdgeIndex: null,
        topAlternatives,
        excludedEdgeIndices,
      };
      yield { kind: 'done', result };
      return result;
    }

    const regressedIds = findRegressedIds(currentReach, bestReach);
    if (regressedIds.length > 0) {
      const result: OptimizeResult = {
        baseline,
        noCap,
        canopies,
        finalReach: currentReach,
        stoppedReason: 'regression',
        regressedIds,
        regressionEdgeIndex: bestEdgeIndex,
        topAlternatives,
        excludedEdgeIndices,
      };
      yield { kind: 'done', result };
      return result;
    }

    const edge = edges[bestEdgeIndex]!;
    chosen.add(bestEdgeIndex);
    cumulativeMetres += edge.lengthM;
    const newlyReconnectedIds = findNewlyReconnectedIds(currentReach, bestReach);
    const totalGain = bestReach.reachableCount - baseline.reachableCount;
    const choice: CanopyChoice = {
      edgeIndex: bestEdgeIndex,
      lengthM: edge.lengthM,
      coordinates: [nodes[edge.a]!, nodes[edge.b]!],
      gain: bestGain,
      totalReachable: bestReach.reachableCount,
      cumulativeMetres,
      cumulativeGainPer100m: (totalGain / cumulativeMetres) * 100,
      newlyReconnectedIds,
    };

    canopies.push(choice);
    currentReach = bestReach;
    yield { kind: 'canopy', canopy: choice, reach: currentReach };
  }

  if (alternativeCount > 0) {
    const candidates = listCandidates();
    const ranked: CanopyAlternative[] = [];
    for (let i = 0; i < candidates.length; i++) {
      const edgeIndex = candidates[i]!;
      const edge = edges[edgeIndex]!;
      const trialReach = trialSearch(edgeIndex);
      const potentialGain = trialReach.reachableCount - currentReach.reachableCount;
      if (potentialGain > 0 && findRegressedIds(currentReach, trialReach).length === 0) {
        ranked.push({
          edgeIndex,
          lengthM: edge.lengthM,
          coordinates: [nodes[edge.a]!, nodes[edge.b]!],
          potentialGain,
          per100m: (potentialGain / edge.lengthM) * 100,
        });
      }
      if (progressEvery > 0 && (i + 1) % progressEvery === 0) {
        yield {
          kind: 'progress',
          progress: {
            round: maxCanopies + 1,
            checked: i + 1,
            totalCandidates: candidates.length,
            bestEdgeIndex: null,
            bestGain: 0,
            chosenCount: canopies.length,
            ranking: true,
          },
        };
      }
    }
    ranked.sort(
      (a, b) =>
        b.potentialGain / b.lengthM - a.potentialGain / a.lengthM || a.edgeIndex - b.edgeIndex,
    );
    topAlternatives = ranked.slice(0, alternativeCount);
  }

  const result: OptimizeResult = {
    baseline,
    noCap,
    canopies,
    finalReach: currentReach,
    stoppedReason: 'max-canopies',
    regressedIds: [],
    regressionEdgeIndex: null,
    topAlternatives,
    excludedEdgeIndices,
  };
  yield { kind: 'done', result };
  return result;
}
