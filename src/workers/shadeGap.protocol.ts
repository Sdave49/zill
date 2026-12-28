import type { SeasonId, ZoneId } from '../types/geo';
import type {
  CanopyChoice,
  DestinationCategory,
  OptimizeStoppedReason,
  ShadeGapCapSec,
  WitnessPath,
} from '../engine/shadeGap/types';

export interface InitRequest {
  readonly type: 'init';
  readonly requestId?: number;
  readonly zone: ZoneId;
}

export interface RunRequest {
  readonly type: 'run';
  readonly requestId: number;
  readonly minutes: number;
  readonly season: SeasonId;
  readonly capSec: ShadeGapCapSec;
  readonly minCanopyM: number;
  readonly maxCanopies: number;
  readonly allowRevisit?: boolean;
}

export interface CancelRequest {
  readonly type: 'cancel';
  readonly requestId: number;
}

export interface WitnessRequest {
  readonly type: 'witness';
  readonly requestId: number;
  readonly buildingId: string;
}

export interface EvaluateRequest {
  readonly type: 'evaluate';
  readonly requestId: number;
  readonly minutes: number;
  readonly season: SeasonId;
  readonly capSec: ShadeGapCapSec;
  readonly edgeIndices: readonly number[];
  readonly allowRevisit?: boolean;
}

export type ShadeGapRequest = InitRequest | RunRequest | EvaluateRequest | CancelRequest | WitnessRequest;

export interface ReadyResponse {
  readonly type: 'ready';
  readonly requestId: number;
  readonly zone: ZoneId;
  readonly totalDestinations: number;
  readonly notCountedCount: number;
}

export interface BaselineResponse {
  readonly type: 'baseline';
  readonly requestId: number;
  readonly noCapCount: number;
  readonly cappedCount: number;
  readonly tooFarCount: number;
  readonly notCountedCount: number;
  readonly lostToSunCount: number;
  readonly totalDestinations: number;
  readonly categories: Readonly<Record<string, DestinationCategory>>;
}

export interface CanopyResponse {
  readonly type: 'canopy';
  readonly requestId: number;
  readonly canopy: CanopyChoice;
  readonly lostToSunCount: number;
  readonly reconnectedCount: number;
}

export interface DoneResponse {
  readonly type: 'done';
  readonly requestId: number;
  readonly canopies: readonly CanopyChoice[];
  readonly totalReachable: number;
  readonly noCapCount: number;
  readonly baselineCount: number;
  readonly tooFarCount: number;
  readonly notCountedCount: number;
  readonly lostToSunCount: number;
  readonly reconnectedCount: number;
  readonly stoppedReason: OptimizeStoppedReason;
  readonly regressedIds: readonly string[];
  readonly regressionEdgeIndex: number | null;
  readonly durationMs: number;
}

export interface EvaluateResponse {
  readonly type: 'evaluate';
  readonly requestId: number;
  readonly minutes: number;
  readonly season: SeasonId;
  readonly capSec: ShadeGapCapSec;
  readonly edgeIndices: readonly number[];
  readonly noCapCount: number;
  readonly baselineCount: number;
  readonly totalReachable: number;
  readonly tooFarCount: number;
  readonly notCountedCount: number;
  readonly lostToSunCount: number;
  readonly reconnectedCount: number;
  readonly categories: Readonly<Record<string, DestinationCategory>>;
}

export interface WitnessResponse {
  readonly type: 'witness';
  readonly requestId: number;
  readonly buildingId: string;
  readonly category: DestinationCategory;
  readonly before: WitnessPath | null;
  readonly after: WitnessPath | null;
}

export interface CancelledResponse {
  readonly type: 'cancelled';
  readonly requestId: number;
}

export interface ErrorResponse {
  readonly type: 'error';
  readonly requestId: number;
  readonly message: string;
}

export type ShadeGapResponse =
  | ReadyResponse
  | BaselineResponse
  | CanopyResponse
  | DoneResponse
  | EvaluateResponse
  | WitnessResponse
  | CancelledResponse
  | ErrorResponse;
