import type { SeasonId } from '../../types/geo';
import { isOpen } from '../hours';
import type { RuntimeGraphEdge, ZoneRuntime } from '../runtime';
import { formatClock } from '../time';
import { resolveDestinations, resolveStationSources, searchReach } from './reach';
import type { Destination, ReachResult, ShadeGapCapSec } from './types';

/** 08:00, 10:00, 12:00, 13:00, 15:00 and 17:30 Dubai time. */
export const SWEEP_MINUTES: readonly number[] = [480, 600, 720, 780, 900, 1050];

export interface CanopySetInput {
  readonly season: SeasonId;
  readonly capSec: ShadeGapCapSec;
  readonly edgeIndices: readonly number[];
  readonly allowRevisit?: boolean;
  readonly sources?: readonly number[];
  readonly destinations?: readonly Destination[];
}

export interface CanopySetEvaluation {
  readonly adjacency: readonly (readonly RuntimeGraphEdge[])[];
  readonly noCap: ReachResult;
  readonly baseline: ReachResult;
  readonly current: ReachResult;
  readonly canopies: ReadonlySet<number>;
}

export interface SweepHour {
  readonly minutes: number;
  readonly noCap: number;
  readonly baseline: number;
  readonly withCanopies: number;
  readonly gained: number;
  readonly closedIndoorEdges: number;
  readonly assumedHoursNote: string | null;
}

/** Evaluates a fixed canopy set at one instant. The worker's `evaluate` and the sweep share this. */
export function evaluateCanopySet(
  runtime: ZoneRuntime,
  input: CanopySetInput & { readonly minutes: number },
): CanopySetEvaluation {
  const adjacency = runtime.buildAdjacency(input.season, input.minutes, 'commuter');
  const shared = {
    adjacency,
    sources: input.sources ?? resolveStationSources(runtime),
    destinations: input.destinations ?? resolveDestinations(runtime),
    allowRevisit: input.allowRevisit ?? false,
  };
  const canopies = new Set<number>(input.edgeIndices);
  const noCap = searchReach({ ...shared, capSec: Infinity });
  const baseline = searchReach({ ...shared, capSec: input.capSec });
  const current =
    canopies.size > 0 ? searchReach({ ...shared, capSec: input.capSec, canopies }) : baseline;
  return { adjacency, noCap, baseline, current, canopies };
}

function countClosedIndoorEdges(runtime: ZoneRuntime, minutes: number): number {
  let closed = 0;
  for (const edge of runtime.dataset.edges) {
    if (edge.cover === 'indoor-ac' && edge.hours !== null && !isOpen(edge.hours, minutes)) closed++;
  }
  return closed;
}

/** Yields one row per sweep hour so the caller can cancel between hours. */
export function* sweepDayHours(
  runtime: ZoneRuntime,
  input: CanopySetInput,
): Generator<SweepHour, SweepHour[], void> {
  const sources = input.sources ?? resolveStationSources(runtime);
  const destinations = input.destinations ?? resolveDestinations(runtime);
  const rows: SweepHour[] = [];
  for (const minutes of SWEEP_MINUTES) {
    const { noCap, baseline, current } = evaluateCanopySet(runtime, {
      ...input,
      minutes,
      sources,
      destinations,
    });
    const closed = countClosedIndoorEdges(runtime, minutes);
    const row: SweepHour = {
      minutes,
      noCap: noCap.reachableCount,
      baseline: baseline.reachableCount,
      withCanopies: current.reachableCount,
      gained: current.reachableCount - baseline.reachableCount,
      closedIndoorEdges: closed,
      assumedHoursNote:
        closed > 0
          ? `Assumed opening hours close ${closed} indoor-ac segments at ${formatClock(minutes)}, which can restrict reach.`
          : null,
    };
    rows.push(row);
    yield row;
  }
  return rows;
}

export function sweepDay(runtime: ZoneRuntime, input: CanopySetInput): SweepHour[] {
  return [...sweepDayHours(runtime, input)];
}
