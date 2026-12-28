import type { LocalPoint, SunPosition } from '../types/geo';
import { MIN_ALTITUDE_DEG, SHADOW_CAP_M } from './constants';

const RAD = Math.PI / 180;

export interface Footprint {
  readonly ring: readonly LocalPoint[];
  readonly heightM: number;
}

/** Ground displacement of a roof point. Points away from the sun. */
export function shadowOffset(
  heightM: number,
  sun: SunPosition,
  shadowCapM: number = SHADOW_CAP_M,
): LocalPoint {
  const length = Math.min(heightM / Math.tan(Math.max(sun.altitudeDeg, MIN_ALTITUDE_DEG) * RAD), shadowCapM);
  return [-Math.sin(sun.azimuthDeg * RAD) * length, -Math.cos(sun.azimuthDeg * RAD) * length];
}

function cross(o: LocalPoint, a: LocalPoint, b: LocalPoint): number {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

export function pointInRing(p: LocalPoint, ring: readonly LocalPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!;
    const [xj, yj] = ring[j]!;
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Half-open across the ray (on the line counts as one side), so a ray through a vertex still hits a wall. */
function rayCrossesWall(p: LocalPoint, q: LocalPoint, c: LocalPoint, d: LocalPoint): boolean {
  return cross(p, q, c) > 0 !== cross(p, q, d) > 0 && cross(c, d, p) * cross(c, d, q) < 0;
}

/** Exact for any flat-roofed footprint: walk from p toward the sun and see whether a wall is in the way. */
export function isShadedBy(
  p: LocalPoint,
  sun: SunPosition,
  b: Footprint,
  shadowCapM: number = SHADOW_CAP_M,
): boolean {
  if (pointInRing(p, b.ring)) return true;
  const [dx, dy] = shadowOffset(b.heightM, sun, shadowCapM);
  const q: LocalPoint = [p[0] - dx, p[1] - dy];
  return b.ring.some((c, i) => rayCrossesWall(p, q, c, b.ring[(i + 1) % b.ring.length]!));
}

/** Andrew's monotone chain, counter-clockwise. Used to DRAW shadows only, never to route. */
export function convexHull(points: readonly LocalPoint[]): LocalPoint[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (source: readonly LocalPoint[]): LocalPoint[] => {
    const out: LocalPoint[] = [];
    for (const p of source) {
      while (out.length > 1 && cross(out[out.length - 2]!, out[out.length - 1]!, p) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...half(sorted), ...half([...sorted].reverse())];
}
