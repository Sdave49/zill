import RBush from 'rbush';
import type { LocalPoint, SunPosition } from '../types/geo';
import { SHADOW_CAP_M } from './constants';
import { isShadedBy, shadowOffset, type Footprint } from './shadow';

export interface IndexedBuilding {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
  readonly footprint: Footprint;
}

export interface BuildingIndex {
  readonly footprints: readonly Footprint[];
  readonly maxHeightM: number;
  candidatesForPoint: (p: LocalPoint, sun: SunPosition) => readonly Footprint[];
  isShaded: (p: LocalPoint, sun: SunPosition) => boolean;
}

/**
 * Builds a static RBush spatial index over projected building footprints.
 * Create once per zone load; never rebuild per time step.
 */
export function createBuildingIndex(
  footprints: readonly Footprint[],
  shadowCapM: number = SHADOW_CAP_M,
): BuildingIndex {
  const tree = new RBush<IndexedBuilding>();
  const items: IndexedBuilding[] = [];
  let maxHeightM = 0;

  for (const footprint of footprints) {
    if (footprint.ring.length < 3) continue;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [x, y] of footprint.ring) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
    if (footprint.heightM > maxHeightM) maxHeightM = footprint.heightM;
    items.push({ minX, minY, maxX, maxY, footprint });
  }

  tree.load(items);

  const searchBoxForPoint = (p: LocalPoint, sun: SunPosition) => {
    const [dx, dy] = shadowOffset(maxHeightM, sun, shadowCapM);
    const qx = p[0] - dx;
    const qy = p[1] - dy;
    return {
      minX: Math.min(p[0], qx),
      minY: Math.min(p[1], qy),
      maxX: Math.max(p[0], qx),
      maxY: Math.max(p[1], qy),
    };
  };

  return {
    footprints,
    maxHeightM,
    candidatesForPoint(p: LocalPoint, sun: SunPosition): readonly Footprint[] {
      if (sun.altitudeDeg <= 0 || maxHeightM <= 0) return [];
      return tree.search(searchBoxForPoint(p, sun)).map((item) => item.footprint);
    },
    isShaded(p: LocalPoint, sun: SunPosition): boolean {
      if (sun.altitudeDeg <= 0 || maxHeightM <= 0) return false;
      const hits = tree.search(searchBoxForPoint(p, sun));
      for (let i = 0; i < hits.length; i++) {
        if (isShadedBy(p, sun, hits[i]!.footprint, shadowCapM)) return true;
      }
      return false;
    },
  };
}
