import type { LngLat, SeasonId } from '../../types/geo';

export type ShadeGapCapSec = 90 | 180 | 300;

export const SHADE_GAP_CAPS: readonly ShadeGapCapSec[] = [90, 180, 300];
export const DEFAULT_CAP_SEC: ShadeGapCapSec = 180;
export const MAX_WALK_DIST_M = 810;
export const DEST_SNAP_MAX_M = 60;
export const DEFAULT_MIN_CANOPY_M = 20;
export const MAX_CANOPY_M = 60;
export const DEFAULT_MAX_CANOPIES = 5;
export const PROGRESS_INTERVAL = 25;
export const MIN_BUDGET = 1;
export const MAX_BUDGET = DEFAULT_MAX_CANOPIES;
export const DEFAULT_BUDGET = 3;
export const DEFAULT_ALTERNATIVES = 5;

export interface ReachLabel {
  readonly node: number;
  readonly distM: number;
  readonly streakSec: number;
  readonly parent: ReachLabel | null;
}

export interface Destination {
  readonly buildingId: string;
  readonly nodeId: number | null;
  readonly snapDistM: number | null;
}

export type DestinationCategory =
  | 'reachable'
  | 'lostToSun'
  | 'reconnected'
  | 'tooFar'
  | 'notCounted';

export interface WitnessPath {
  readonly nodeIds: readonly number[];
  readonly coords: readonly LngLat[];
  readonly distM: number;
  readonly longestSunSec: number;
}

export interface ReachResult {
  readonly sources: readonly number[];
  readonly capSec: number;
  readonly allowRevisit: boolean;
  readonly bestStreak: Float64Array;
  readonly acceptedLabel: readonly (ReachLabel | null)[];
  readonly reachedNodeCount: number;
  readonly destinations: readonly Destination[];
  readonly reachableIds: readonly string[];
  readonly reachableCount: number;
  readonly notCountedCount: number;
  readonly tooFarCount: number;
  readonly totalDestinations: number;
}

export interface ReachOptions {
  readonly season: SeasonId;
  readonly minutes: number;
  readonly capSec?: number;
  readonly allowRevisit?: boolean;
  readonly canopies?: ReadonlySet<number>;
  /** Override source graph nodes (used by single-station diagnostics and unit tests). */
  readonly sources?: readonly number[];
  /** Override pre-snapped destinations (keeps destination set fixed in counterfactual runs). */
  readonly destinations?: readonly Destination[];
}

export interface CanopyChoice {
  readonly edgeIndex: number;
  readonly lengthM: number;
  readonly coordinates: readonly [LngLat, LngLat];
  readonly gain: number;
  readonly totalReachable: number;
  readonly cumulativeMetres: number;
  readonly cumulativeGainPer100m: number;
  readonly newlyReconnectedIds: readonly string[];
}

/** A runner-up corridor, scored on top of the final chosen set. */
export interface CanopyAlternative {
  readonly edgeIndex: number;
  readonly lengthM: number;
  readonly coordinates: readonly [LngLat, LngLat];
  readonly potentialGain: number;
  readonly per100m: number;
}

export type OptimizeStoppedReason = 'max-canopies' | 'no-gain' | 'regression';

export interface OptimizeProgress {
  readonly round: number;
  readonly checked: number;
  readonly totalCandidates: number;
  readonly bestEdgeIndex: number | null;
  readonly bestGain: number;
  readonly chosenCount: number;
  /** True during the extra runner-up ranking round that follows the last chosen canopy. */
  readonly ranking?: boolean;
}

export interface OptimizeResult {
  readonly baseline: ReachResult;
  readonly noCap: ReachResult;
  readonly canopies: readonly CanopyChoice[];
  readonly finalReach: ReachResult;
  readonly stoppedReason: OptimizeStoppedReason;
  readonly regressedIds: readonly string[];
  readonly regressionEdgeIndex: number | null;
  readonly topAlternatives: readonly CanopyAlternative[];
  readonly excludedEdgeIndices: readonly number[];
}

export type OptimizeEvent =
  | { readonly kind: 'progress'; readonly progress: OptimizeProgress }
  | { readonly kind: 'canopy'; readonly canopy: CanopyChoice; readonly reach: ReachResult }
  | { readonly kind: 'done'; readonly result: OptimizeResult };

export interface OptimizeOptions {
  readonly season: SeasonId;
  readonly minutes: number;
  readonly capSec?: ShadeGapCapSec;
  readonly minCanopyM?: number;
  readonly maxCanopies?: number;
  readonly allowRevisit?: boolean;
  readonly progressEvery?: number;
  readonly sources?: readonly number[];
  readonly destinations?: readonly Destination[];
  readonly precomputedBaseline?: ReachResult;
  readonly precomputedNoCap?: ReachResult;
  /** Edges where no canopy may be placed. They stay walkable. */
  readonly excludedEdgeIndices?: ReadonlySet<number> | readonly number[];
  /** Runner-ups to report (default 5). 0 skips the ranking round. */
  readonly alternativeCount?: number;
}
