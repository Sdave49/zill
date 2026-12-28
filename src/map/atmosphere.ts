import type { LightSpecification, SkySpecification } from 'maplibre-gl';
import type { SunState } from '../types/geo';
import { computeMapTheme, computeRenderLook, type MapTheme, type RenderLook } from './theme';

export function computeSkySpec(
  sun: SunState,
  theme: MapTheme = computeMapTheme(sun),
  look: RenderLook = computeRenderLook(sun),
): SkySpecification {
  return {
    'sky-color': theme.sky,
    'horizon-color': theme.horizon,
    'fog-color': look.fog,
    'fog-ground-blend': look.fogGroundBlend,
    'horizon-fog-blend': look.horizonFogBlend,
    'sky-horizon-blend': look.skyHorizonBlend,
    'atmosphere-blend': look.atmosphereBlend,
  };
}

export function computeLightSpec(
  sun: SunState,
  look: RenderLook = computeRenderLook(sun),
): LightSpecification {
  const azimuth = ((sun.azimuthDeg % 360) + 360) % 360;
  const polar = Math.max(10, 90 - Math.max(sun.altitudeDeg, 0));
  return {
    anchor: 'map',
    position: [1.5, azimuth, polar],
    color: look.lightColor,
    intensity: look.lightIntensity,
  };
}
