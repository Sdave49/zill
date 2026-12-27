import * as SunCalc from 'suncalc';
import type { LngLat, SeasonId, SunPosition, SunState } from '../types/geo';
import { SEASONS } from './constants';
import { DUBAI_OFFSET_MIN, dubaiDate } from './time';

export interface DaylightWindow {
  readonly sunriseMin: number;
  readonly sunsetMin: number;
}

/**
 * Returns the sun position (degrees, azimuth clockwise from north) at a UTC instant.
 */
export function sunAtInstant(date: Date, center: LngLat): SunPosition {
  const [lng, lat] = center;
  const { azimuth, altitude } = SunCalc.getPosition(date, lat, lng);
  return { azimuthDeg: azimuth, altitudeDeg: altitude };
}

/**
 * Returns the sun state for a fixed season date and minutes after midnight (Dubai time).
 */
export function getSunState(season: SeasonId, minutes: number, center: LngLat): SunState {
  const cfg = SEASONS[season];
  const date = dubaiDate(cfg.year, cfg.month, cfg.day, minutes);
  const { azimuthDeg, altitudeDeg } = sunAtInstant(date, center);
  return {
    season,
    minutes,
    azimuthDeg,
    altitudeDeg,
    isDay: altitudeDeg > 0,
  };
}

/**
 * Returns sunrise and sunset as minutes after midnight (Dubai time) for a season date.
 */
export function getDaylight(season: SeasonId, center: LngLat): DaylightWindow {
  const cfg = SEASONS[season];
  const [lng, lat] = center;
  const dayStartMs = dubaiDate(cfg.year, cfg.month, cfg.day, 0).getTime();
  const noon = dubaiDate(cfg.year, cfg.month, cfg.day, 720);
  const times = SunCalc.getTimes(noon, lat, lng, 0, DUBAI_OFFSET_MIN);
  if (!times.sunrise || !times.sunset) {
    throw new Error(`No sunrise/sunset available for ${season} at ${lat}, ${lng}`);
  }
  return {
    sunriseMin: (times.sunrise.getTime() - dayStartMs) / 60_000,
    sunsetMin: (times.sunset.getTime() - dayStartMs) / 60_000,
  };
}
