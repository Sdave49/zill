import type { SeasonId, ZoneId } from '../../types/geo';
import { clampBudget, normalizeEdgeIndices } from './optimize';
import {
  DEFAULT_BUDGET,
  DEFAULT_CAP_SEC,
  MAX_BUDGET,
  MIN_BUDGET,
  SHADE_GAP_CAPS,
  type ShadeGapCapSec,
} from './types';

export interface ShadeGapScenario {
  readonly zone: ZoneId;
  readonly season: SeasonId;
  readonly minutes: number;
  readonly capSec: ShadeGapCapSec;
  readonly budget: number;
  readonly excludedEdgeIndices: readonly number[];
}

export const DEFAULT_SCENARIO: ShadeGapScenario = {
  zone: 'marina',
  season: 'summer',
  minutes: 780,
  capSec: DEFAULT_CAP_SEC,
  budget: DEFAULT_BUDGET,
  excludedEdgeIndices: [],
};

const MAX_EXCLUDED = 200;

/** `#sg=zone,season,minutes,capSec,budget[,edge.edge]` */
export function encodeScenario(scenario: ShadeGapScenario): string {
  const minutes = Math.min(1439, Math.max(0, Math.round(scenario.minutes)));
  const parts = [
    scenario.zone,
    scenario.season,
    String(minutes),
    String(scenario.capSec),
    String(clampBudget(scenario.budget)),
  ];
  const excluded = normalizeEdgeIndices(scenario.excludedEdgeIndices).slice(0, MAX_EXCLUDED);
  if (excluded.length > 0) parts.push(excluded.join('.'));
  return `#sg=${parts.join(',')}`;
}

function parseIntStrict(text: string): number | null {
  return /^\d{1,7}$/.test(text) ? Number(text) : null;
}

/** Reads `sg=` from a hash, query string or URL. Returns null when absent or malformed. */
export function parseScenario(text: string): ShadeGapScenario | null {
  const match = /(?:^|[#?&])sg=([^&#]*)/.exec(text);
  if (match === null) return null;
  let payload: string;
  try {
    payload = decodeURIComponent(match[1]!);
  } catch {
    return null;
  }
  const parts = payload.split(',');
  if (parts.length < 5 || parts.length > 6) return null;
  const [zone, season, minutesText, capText, budgetText, excludedText] = parts;
  if (zone !== 'marina' && zone !== 'downtown') return null;
  if (season !== 'summer' && season !== 'winter') return null;

  const minutes = parseIntStrict(minutesText!);
  const capSec = SHADE_GAP_CAPS.find((cap) => String(cap) === capText);
  const budget = parseIntStrict(budgetText!);
  if (minutes === null || minutes > 1439 || capSec === undefined) return null;
  if (budget === null || budget < MIN_BUDGET || budget > MAX_BUDGET) return null;

  const excluded: number[] = [];
  if (excludedText !== undefined) {
    const items = excludedText.split('.');
    if (items.length > MAX_EXCLUDED) return null;
    for (const item of items) {
      const index = parseIntStrict(item);
      if (index === null) return null;
      excluded.push(index);
    }
  }

  return {
    zone,
    season,
    minutes,
    capSec,
    budget,
    excludedEdgeIndices: normalizeEdgeIndices(excluded),
  };
}

/** Like parseScenario, but falls back to the default scenario. */
export function decodeScenario(text: string): ShadeGapScenario {
  return parseScenario(text) ?? DEFAULT_SCENARIO;
}
