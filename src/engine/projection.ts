import type { LngLat, LocalPoint } from '../types/geo';

const METRES_PER_DEG = 111319.49;
/** Edge lengths are haversine metres (R = 6,371,000), slightly shorter than projected metres. */
export const HAVERSINE_PER_PROJECTED_M = (6_371_000 * Math.PI) / 180 / METRES_PER_DEG;
const RAD = Math.PI / 180;

export interface Projection {
  readonly origin: LngLat;
  toLocal: (point: LngLat) => LocalPoint;
  toLngLat: (point: LocalPoint) => LngLat;
}

/**
 * Creates a local tangent-plane projection in metres (x = east, y = north) centred at origin.
 */
export function createProjection(origin: LngLat): Projection {
  const [lng0, lat0] = origin;
  const xScale = METRES_PER_DEG * Math.cos(lat0 * RAD);
  return {
    origin,
    toLocal([lng, lat]: LngLat): LocalPoint {
      return [(lng - lng0) * xScale, (lat - lat0) * METRES_PER_DEG];
    },
    toLngLat([x, y]: LocalPoint): LngLat {
      return [lng0 + x / xScale, lat0 + y / METRES_PER_DEG];
    },
  };
}
