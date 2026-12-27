import type { LocalPoint } from '../types/geo';

export interface SnapResult {
  readonly nodeId: number;
  readonly distM: number;
}

/**
 * Finds the nearest node in local metres, or null if nodes is empty or beyond maxDistM.
 */
export function nearestNode(
  nodes: readonly LocalPoint[],
  target: LocalPoint,
  maxDistM = Infinity,
  accept?: (nodeId: number) => boolean,
): SnapResult | null {
  let bestId = -1;
  let bestDistSq = maxDistM === Infinity ? Infinity : maxDistM * maxDistM;
  const [tx, ty] = target;
  for (let i = 0; i < nodes.length; i++) {
    if (accept && !accept(i)) continue;
    const [nx, ny] = nodes[i]!;
    const dx = nx - tx;
    const dy = ny - ty;
    const dSq = dx * dx + dy * dy;
    if (dSq < bestDistSq || (dSq === bestDistSq && bestId === -1)) {
      bestDistSq = dSq;
      bestId = i;
    }
  }
  if (bestId === -1) return null;
  return { nodeId: bestId, distM: Math.sqrt(bestDistSq) };
}
