import { describe, expect, it } from 'vitest';
import type { CoolingHub, LngLat, LocalPoint, SunPosition, WalkEdge, ZoneDataset } from '../../types/geo';
import { compareRoutes, routeToNearestHub } from '../compare';
import { createProjection } from '../projection';
import { createRuntime } from '../runtime';
import { isShadedBy, type Footprint } from '../shadow';

const CENTER: LngLat = [55.14, 25.076];
const proj = createProjection(CENTER);
const at = (x: number, y: number): LngLat => proj.toLngLat([x, y]);

function edge(a: number, b: number, lengthM: number, extra: Partial<WalkEdge> = {}): WalkEdge {
  return { a, b, lengthM, cover: 'open', stairs: false, hours: null, name: null, ...extra };
}

function dataset(nodes: readonly LocalPoint[], edges: readonly WalkEdge[]): ZoneDataset {
  return {
    version: 1,
    meta: {
      id: 'marina', label: 'Synthetic', bbox: [55.13, 25.07, 55.15, 25.08], center: CENTER,
      extractedAt: '2026-12-27T00:00:00Z', source: 'OpenStreetMap', buildingCount: 0,
      nodeCount: nodes.length, edgeCount: edges.length, defaultHeightShare: 0,
    },
    nodes: nodes.map((p) => proj.toLngLat(p)),
    edges,
    buildings: [],
  };
}

const INDOOR = { cover: 'indoor-ac', hours: { openMin: 600, closeMin: 1380 } } as const;

describe('audit: shadow', () => {
  it('shades a point whose sun ray enters and leaves a footprint through vertices', () => {
    const diamond: Footprint = { ring: [[0, 10], [5, 15], [0, 20], [-5, 15]], heightM: 30 };
    const north: SunPosition = { azimuthDeg: 0, altitudeDeg: 30 };
    expect(isShadedBy([0, 0], north, diamond)).toBe(true);
  });
});

describe('audit: cap ladder', () => {
  it('finds a within-budget capped route when the cheapest capped route is too long', () => {
    // Direct: 200 m in sun. Via node 2: 340 m covered (1.7x). Via node 3: 260 m (1.3x), 44 s of sun.
    const rt = createRuntime(
      dataset(
        [[0, 0], [200, 0], [100, 137], [30, -52]],
        [
          edge(0, 1, 200),
          edge(0, 2, 170, { cover: 'covered' }),
          edge(2, 1, 170, { cover: 'covered' }),
          edge(0, 3, 60),
          edge(3, 1, 200, { cover: 'covered' }),
        ],
      ),
      [],
    );
    const out = compareRoutes(rt, { season: 'summer', minutes: 960, mode: 'heat', from: at(0, 0), to: at(200, 0) });
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.value.cool.nodeIds).toEqual([0, 3, 1]);
    expect(out.value.streakCapSec).toBe(90);
  });
});

describe('audit: snapping', () => {
  const nodes: readonly LocalPoint[] = [[0, 0], [100, 0], [100, 8]];
  const edges = [edge(0, 1, 100), edge(1, 2, 8, INDOOR)];

  it('does not snap a pin onto a node whose every edge is closed', () => {
    const rt = createRuntime(dataset(nodes, edges), []);
    const out = compareRoutes(rt, { season: 'summer', minutes: 540, mode: 'commuter', from: at(0, 0), to: at(100, 7) });
    expect(out.ok).toBe(true);
    if (out.ok) expect(out.value.shortest.nodeIds).toEqual([0, 1]);
  });

  it('reaches an always-open hub whose nearest node is closed', () => {
    const hub: CoolingHub = {
      id: 'h', zone: 'marina', name: 'h', kind: 'mall', access: 'public', location: at(100, 7),
      amenities: ['ac'], seasonalMonths: null, hours: null, sourceUrl: 'https://example.com', checkedOn: '2026-12-27',
    };
    const rt = createRuntime(dataset(nodes, edges), [hub]);
    expect(routeToNearestHub(rt, { season: 'summer', minutes: 540, mode: 'commuter', from: at(0, 0) })).not.toBeNull();
  });
});

describe('audit: heuristic', () => {
  it('stays admissible for lengths measured the way the extractor measures them', () => {
    // Haversine, R = 6,371,000 m: 1,500 projected metres = 1,498.3 m.
    const leg = 1498.3;
    const rt = createRuntime(
      dataset([[0, 0], [1500, 0], [3000, 0]], [edge(0, 2, 2 * leg + 0.1), edge(0, 1, leg), edge(1, 2, leg)]),
      [],
    );
    const out = compareRoutes(rt, { season: 'summer', minutes: 960, mode: 'commuter', from: at(0, 0), to: at(3000, 0) });
    expect(out.ok).toBe(true);
    if (out.ok) expect(out.value.shortest.nodeIds).toEqual([0, 1, 2]);
  });
});
