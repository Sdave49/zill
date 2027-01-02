import { describe, expect, it } from 'vitest';
import type { Building, LngLat, LocalPoint, WalkEdge, ZoneDataset } from '../../../types/geo';
import { createProjection } from '../../projection';
import { createRuntime } from '../../runtime';
import { buildPlanCSV, buildPlanGeoJSON, buildPlanningBriefHTML } from '../exportPlan';
import type { PlanExportInput } from '../exportPlan';
import { clampBudget, compareAtBudget, gainAtBudget, optimizeCanopies } from '../optimize';
import {
  DEFAULT_SCENARIO,
  decodeScenario,
  encodeScenario,
  parseScenario,
} from '../scenarioUrl';
import type { OptimizeResult } from '../types';

const CENTER: LngLat = [55.14, 25.076];
const proj = createProjection(CENTER);

// 90 s sun to node 1, then branch A (20 m, 1 building) or branch B (60 m, 2 buildings).
const points: LocalPoint[] = [[0, 0], [121.5, 0], [141.5, 0], [263, 0], [121.5, 60], [243, 60]];
const edge = (a: number, b: number, lengthM: number): WalkEdge => ({
  a, b, lengthM, cover: 'open', stairs: false, hours: null, name: null,
});
const building = (id: string, [x, y]: LocalPoint): Building => ({
  id,
  ring: [
    proj.toLngLat([x - 1, y - 1]),
    proj.toLngLat([x + 1, y - 1]),
    proj.toLngLat([x + 1, y + 1]),
    proj.toLngLat([x - 1, y + 1]),
  ],
  heightM: 1,
  heightSource: 'default',
});
const edges = [
  edge(0, 1, 121.5), edge(1, 2, 20), edge(2, 3, 121.5), edge(1, 4, 60), edge(4, 5, 121.5),
];
const dataset: ZoneDataset = {
  version: 1,
  meta: {
    id: 'marina',
    label: 'Synthetic <"Marina">',
    bbox: [55.13, 25.07, 55.15, 25.08],
    center: CENTER,
    extractedAt: '2026-12-28T00:00:00Z',
    source: 'OpenStreetMap',
    buildingCount: 3,
    nodeCount: points.length,
    edgeCount: edges.length,
    defaultHeightShare: 1,
  },
  nodes: points.map((p) => proj.toLngLat(p)),
  edges,
  buildings: [
    building('a', points[3]!),
    building('b', points[5]!),
    building('c', points[5]!),
  ],
};

function run(excludedEdgeIndices: number[], maxCanopies: number): OptimizeResult {
  const gen = optimizeCanopies(createRuntime(dataset, []), {
    season: 'summer',
    minutes: 780,
    capSec: 90,
    sources: [0],
    excludedEdgeIndices,
    maxCanopies,
  });
  let step = gen.next();
  while (!step.done) step = gen.next();
  return step.value;
}

describe('constraints and budget helpers', () => {
  it('clamps the budget to 1..5', () => {
    expect([0, 9, 2.7, Number.NaN].map((v) => clampBudget(v))).toEqual([1, 5, 2, 3]);
    expect(run([], 0).canopies).toHaveLength(1);
  });

  it('reports positive and negative deltas, and runner-ups', () => {
    const free = run([], 1);
    expect(free.canopies[0]?.edgeIndex).toBe(1);
    expect(free.topAlternatives.map((a) => a.edgeIndex)).toEqual([3]);

    const better = run([1], 1);
    expect(compareAtBudget(better.canopies, free.canopies, 0, 1).delta).toBe(1);
    const worse = run([3], 2);
    expect(compareAtBudget(worse.canopies, run([], 2).canopies, 0, 2).delta).toBe(-2);
    expect(gainAtBudget(worse.canopies, 0, 5)).toBe(1);
    expect(gainAtBudget([], 7, 3)).toBe(0);
  });
});

describe('scenario URL', () => {
  it('round-trips and normalizes exclusions', () => {
    const scenario = { ...DEFAULT_SCENARIO, excludedEdgeIndices: [5938, 12, 5938] };
    const hash = encodeScenario(scenario);
    expect(hash).toBe('#sg=marina,summer,780,180,3,12.5938');
    expect(parseScenario(hash)?.excludedEdgeIndices).toEqual([12, 5938]);
    expect(parseScenario('https://x.test/?a=1&sg=downtown%2Cwinter%2C480%2C90%2C5')?.budget).toBe(5);
    expect(encodeScenario(decodeScenario(encodeScenario(DEFAULT_SCENARIO)))).toBe(
      '#sg=marina,summer,780,180,3',
    );
  });

  it.each([
    '', '#sg=', '#sg=mars,summer,780,180,3', '#sg=marina,summer,9999,180,3',
    '#sg=marina,summer,780,200,3', '#sg=marina,summer,780,180,9',
    '#sg=marina,summer,780,180,3,-1', '#sg=marina,summer,780,180,3,1,2', '#sg=%E0%A4%A',
  ])('falls back on %j', (text) => {
    expect(parseScenario(text)).toBeNull();
    expect(decodeScenario(text)).toEqual(DEFAULT_SCENARIO);
  });
});

describe('plan exports', () => {
  const free = run([], 1);
  const plan = run([1], 1);
  const input: PlanExportInput = {
    scenario: { ...DEFAULT_SCENARIO, capSec: 90, budget: 1, excludedEdgeIndices: [1] },
    dataset,
    noCapCount: 3,
    baselineCount: 0,
    notCountedCount: 0,
    totalDestinations: 3,
    canopies: plan.canopies,
    unconstrainedCanopies: free.canopies,
    alternatives: plan.topAlternatives,
    sweep: {
      season: 'summer',
      capSec: 90,
      edgeIndices: [3],
      hours: [
        {
          minutes: 480, noCap: 3, baseline: 0, withCanopies: 2, gained: 2,
          closedIndoorEdges: 1, assumedHoursNote: '=HYPERLINK("x"), <b>',
        },
      ],
    },
  };

  it('builds GeoJSON with assumptions on every feature', () => {
    const geo = JSON.parse(buildPlanGeoJSON(input)) as {
      type: string;
      metadata: { deltaVsUnconstrained: number };
      features: { geometry: { coordinates: number[][] }; properties: Record<string, unknown> }[];
    };
    expect(geo.type).toBe('FeatureCollection');
    expect(geo.metadata.deltaVsUnconstrained).toBe(1);
    expect(geo.features.map((f) => f.properties.role)).toEqual(['selected', 'excluded']);
    expect(geo.features[0]?.geometry.coordinates[0]?.[0]).toBeCloseTo(55.14, 1);
    for (const f of geo.features) expect(f.properties.assumptions).toContain('4/8');
  });

  it('escapes CSV and neutralises formulas', () => {
    const csv = buildPlanCSV(input);
    expect(csv).toContain(`"'=HYPERLINK(""x""), <b>"`);
    expect(csv).toContain('selected,,,1,3,60.0,2,2,60.0');
    expect(csv).toContain('sweep,,,,,,,,,,,,,08:00,3,0,2,2,1,');
    expect(csv).toContain('assumption,');
  });

  it('builds a self-contained, escaped brief', () => {
    const html = buildPlanningBriefHTML(input);
    expect(html).toContain('3 → 0 → 2');
    expect(html).toContain('Synthetic &lt;&quot;Marina&quot;&gt;');
    expect(html).not.toContain('<b>');
    expect(html).not.toMatch(/https?:\/\/|<script/);
    expect(html).toContain('<strong>+1</strong>');
    expect(html).toContain('6/8');
  });

  it('refuses a stale plan or mismatched sweep', () => {
    expect(() => buildPlanCSV({ ...input, canopies: free.canopies })).toThrow(/stale/);
    expect(() =>
      buildPlanCSV({ ...input, sweep: { ...input.sweep!, edgeIndices: [1] } }),
    ).toThrow(/Sweep/);
  });
});
