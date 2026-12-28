import type { LightSpecification, SkySpecification } from 'maplibre-gl';
import type { SunState } from '../types/geo';
import { computeMapTheme, type MapTheme } from './theme';

export function computeSkySpec(sun: SunState, theme: MapTheme = computeMapTheme(sun)): SkySpecification {
  const alt = sun.altitudeDeg;
  return {
    'sky-color': theme.sky,
    'horizon-color': theme.horizon,
    'fog-color': theme.fog,
    'fog-ground-blend': alt < 0 ? 0.62 : 0.42,
    'horizon-fog-blend': alt < 0 ? 0.58 : 0.48,
    'sky-horizon-blend': alt < 0 ? 0.56 : alt < 20 ? 0.78 : 0.62,
    'atmosphere-blend': alt < 0 ? 0.36 : alt < 20 ? 0.64 : 0.50,
  };
}

export function computeLightSpec(sun: SunState, theme: MapTheme = computeMapTheme(sun)): LightSpecification {
  const azimuth = ((sun.azimuthDeg % 360) + 360) % 360;
  const polar = Math.max(10, 90 - Math.max(sun.altitudeDeg, 0));
  return {
    anchor: 'map',
    position: [1.5, azimuth, polar],
    color: theme.lightColor,
    intensity: theme.lightIntensity,
  };
}
