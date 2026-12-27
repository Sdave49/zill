import type { LngLat, LocalPoint, SunState } from '../types/geo';
import type { ZoneRuntime } from './runtime';
import { convexHull, shadowOffset } from './shadow';

/**
 * Computes convex-hull ground shadow polygons in lng/lat for drawing only (never used for routing).
 * Returns an empty array at night.
 */
export function buildShadowPolygons(
  runtime: ZoneRuntime,
  sun: SunState,
): readonly (readonly LngLat[])[] {
  if (!sun.isDay) return [];
  const { footprints } = runtime.buildingIndex;
  const { projection } = runtime;
  const polygons: LngLat[][] = [];

  for (let i = 0; i < footprints.length; i++) {
    const footprint = footprints[i]!;
    if (footprint.ring.length < 3) continue;
    const [dx, dy] = shadowOffset(footprint.heightM, sun);
    const combined: LocalPoint[] = new Array<LocalPoint>(footprint.ring.length * 2);
    for (let j = 0; j < footprint.ring.length; j++) {
      const p = footprint.ring[j]!;
      combined[j] = p;
      combined[footprint.ring.length + j] = [p[0] + dx, p[1] + dy];
    }
    const hull = convexHull(combined);
    if (hull.length < 3) continue;
    polygons.push(hull.map((p) => projection.toLngLat(p)));
  }

  return polygons;
}
