import { describe, expect, it } from 'vitest';
import { MODE_WEIGHTS } from '../constants';
import { summariseSamples } from '../exposure';
import { searchPath, type GraphEdge } from '../search';

describe('searchPath performance', () => {
  it('completes a single search on a 6,400-node grid under 150 ms', () => {
    const side = 80;
    const nodeCount = side * side;
    const spacing = 20;
    const shaded = summariseSamples(spacing, [false]);
    const sunny = summariseSamples(spacing, [true]);

    const adjacency: GraphEdge[][] = Array.from({ length: nodeCount }, () => []);
    for (let r = 0; r < side; r++) {
      for (let c = 0; c < side; c++) {
        const u = r * side + c;
        const isShaded = (r + c) % 3 === 0;
        const exposure = isShaded ? shaded : sunny;
        if (c + 1 < side) {
          const v = u + 1;
          adjacency[u]!.push({ to: v, lengthM: spacing, ac: false, nearHub: false, exposure });
          adjacency[v]!.push({ to: u, lengthM: spacing, ac: false, nearHub: false, exposure });
        }
        if (r + 1 < side) {
          const v = u + side;
          adjacency[u]!.push({ to: v, lengthM: spacing, ac: false, nearHub: false, exposure });
          adjacency[v]!.push({ to: u, lengthM: spacing, ac: false, nearHub: false, exposure });
        }
      }
    }

    const goal = nodeCount - 1;
    const goalR = side - 1;
    const goalC = side - 1;
    const weights = MODE_WEIGHTS.commuter;
    const hScale = 0.999 * weights.acMultiplier * weights.hubMultiplier;
    const heuristic = (node: number): number => {
      const r = Math.floor(node / side);
      const c = node % side;
      const dx = (goalC - c) * spacing;
      const dy = (goalR - r) * spacing;
      return hScale * Math.sqrt(dx * dx + dy * dy);
    };

    const start = performance.now();
    const result = searchPath({
      adjacency,
      from: 0,
      goals: new Set<number>([goal]),
      heuristic,
      weights,
      irradiance: 1,
      capSec: Infinity,
    });
    const elapsedMs = performance.now() - start;

    process.stdout.write(`6,400-node grid search: ${elapsedMs.toFixed(2)} ms\n`);
    expect(result).not.toBeNull();
    expect(result!.path[0]).toBe(0);
    expect(result!.path[result!.path.length - 1]).toBe(goal);
    expect(elapsedMs).toBeLessThan(150);
  });
});
