import type { ModeWeights, RoutingMode, SeasonId } from '../types/geo';

export const WALK_SPEED = 1.35;
export const MIN_ALTITUDE_DEG = 5;
export const SHADOW_CAP_M = 500;
export const SAMPLE_STEP_M = 6;
export const SNAP_MAX_M = 150;
export const HUB_NEAR_M = 40;
export const MAX_DETOUR = 1.6;

export const MODE_WEIGHTS: Readonly<Record<RoutingMode, ModeWeights>> = {
  commuter: {
    sunPenalty: 1.2,
    acMultiplier: 0.85,
    hubMultiplier: 1,
    streakCapsSec: [Infinity],
  },
  rider: {
    sunPenalty: 1.8,
    acMultiplier: 0.8,
    hubMultiplier: 0.85,
    streakCapsSec: [Infinity],
  },
  heat: {
    sunPenalty: 3.5,
    acMultiplier: 0.7,
    hubMultiplier: 1,
    streakCapsSec: [90, 180, 300, Infinity],
  },
};

export interface SeasonConfig {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly heatScale: number;
}

export const SEASONS: Readonly<Record<SeasonId, SeasonConfig>> = {
  summer: { year: 2027, month: 7, day: 15, heatScale: 1.0 },
  winter: { year: 2026, month: 12, day: 29, heatScale: 0.4 },
};
