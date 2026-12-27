import type { OpeningHours, SeasonId } from '../types/geo';
import { SEASONS } from './constants';

/**
 * Returns true when an opening schedule is open at the given minutes after midnight (Dubai time).
 */
export function isOpen(hours: OpeningHours | null, minutes: number): boolean {
  if (hours === null) return true;
  if (hours.openMin <= hours.closeMin) {
    return minutes >= hours.openMin && minutes < hours.closeMin;
  }
  return minutes >= hours.openMin || minutes < hours.closeMin;
}

/**
 * Returns true when a hub's seasonal month list includes the given season's month.
 */
export function isInSeason(seasonalMonths: readonly number[] | null, season: SeasonId): boolean {
  if (seasonalMonths === null) return true;
  return seasonalMonths.includes(SEASONS[season].month);
}
