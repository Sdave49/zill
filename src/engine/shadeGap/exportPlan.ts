import type { LngLat, ZoneDataset } from '../../types/geo';
import { formatClock } from '../time';
import { compareAtBudget, reachableAtBudget, type BudgetComparison } from './optimize';
import { encodeScenario, type ShadeGapScenario } from './scenarioUrl';
import type { SweepHour } from './sweepDay';
import type { CanopyAlternative, CanopyChoice } from './types';

export interface PlanSweep {
  readonly season: ShadeGapScenario['season'];
  readonly capSec: number;
  readonly edgeIndices: readonly number[];
  readonly hours: readonly SweepHour[];
}

export interface PlanExportInput {
  readonly scenario: ShadeGapScenario;
  readonly dataset: Pick<ZoneDataset, 'meta' | 'nodes' | 'edges'>;
  readonly noCapCount: number;
  readonly baselineCount: number;
  readonly notCountedCount: number;
  readonly totalDestinations: number;
  /** The computed plan. Only the first `scenario.budget` entries are exported as selected. */
  readonly canopies: readonly CanopyChoice[];
  /** Cached plan with no exclusions, same zone, season, time and cap. */
  readonly unconstrainedCanopies?: readonly CanopyChoice[];
  readonly alternatives?: readonly CanopyAlternative[];
  /** Must be for the selected edges. A SweepDayResponse fits directly. */
  readonly sweep?: PlanSweep;
  /** Caller-supplied timestamp; the engine reads no clock. */
  readonly generatedAt?: string;
}

interface PlanEdge {
  readonly edgeIndex: number;
  readonly lengthM: number;
  readonly coordinates: readonly [LngLat, LngLat];
}

interface Plan {
  readonly selected: readonly CanopyChoice[];
  readonly excluded: readonly PlanEdge[];
  readonly alternatives: readonly CanopyAlternative[];
  readonly withCanopies: number;
  readonly comparison: BudgetComparison | null;
  readonly sweep: readonly SweepHour[];
  readonly assumptions: readonly string[];
}

/** Honest limits attached to every export. */
export function planAssumptions(capSec: number): readonly string[] {
  return [
    'Direct sun only, from shadows of mapped buildings. No temperature, health or emissions effects are modelled.',
    `Counts are buildings, not people: buildings reachable within an 810 m walk of a metro station with no unbroken direct sun longer than ${capSec} s.`,
    'Metro sources are station centre points, not surveyed entrances. Buildings more than 60 m from the walking graph are not counted.',
    'Greedy optimizer over single open 20–60 m edges, ranked by buildings gained per metre. It is not globally optimal, and reach uses a conservative search heuristic.',
    'A canopy is assumed to shade its whole edge. Site ownership, structure, cost and feasibility are not assessed.',
    'Building heights are partly defaulted. Height sweep for the Marina reference case (summer 13:00, 180 s, 3 canopies): +24 buildings with default heights scaled 0.5× to 1.5×, +59 with them removed.',
    'Photo diagnostic: the shadow engine matched 4/8 public photos, while always guessing shade would score 6/8. This does not validate accuracy.',
    'Some indoor-ac opening hours are assumed, not verified.',
  ];
}

function sameIndices(a: readonly number[], b: readonly number[]): boolean {
  const left = [...a].sort((x, y) => x - y);
  const right = [...b].sort((x, y) => x - y);
  return left.length === right.length && left.every((value, i) => value === right[i]);
}

function buildPlan(input: PlanExportInput): Plan {
  const { scenario, dataset, canopies } = input;
  const selected = canopies.slice(0, scenario.budget);
  const blocked = new Set<number>(scenario.excludedEdgeIndices);
  if (canopies.some((c) => blocked.has(c.edgeIndex))) {
    throw new Error('Plan is stale: a chosen canopy is on an excluded edge.');
  }
  const { sweep } = input;
  if (
    sweep !== undefined &&
    (sweep.season !== scenario.season ||
      sweep.capSec !== scenario.capSec ||
      !sameIndices(sweep.edgeIndices, selected.map((c) => c.edgeIndex)))
  ) {
    throw new Error('Sweep does not match the exported season, sun limit and canopies.');
  }

  const excluded: PlanEdge[] = [];
  for (const edgeIndex of scenario.excludedEdgeIndices) {
    const edge = dataset.edges[edgeIndex];
    if (edge === undefined) continue;
    excluded.push({
      edgeIndex,
      lengthM: edge.lengthM,
      coordinates: [dataset.nodes[edge.a]!, dataset.nodes[edge.b]!],
    });
  }

  return {
    selected,
    excluded,
    alternatives: input.alternatives ?? [],
    withCanopies: reachableAtBudget(canopies, input.baselineCount, scenario.budget),
    comparison:
      excluded.length > 0 && input.unconstrainedCanopies !== undefined
        ? compareAtBudget(
            canopies,
            input.unconstrainedCanopies,
            input.baselineCount,
            scenario.budget,
          )
        : null,
    sweep: sweep?.hours ?? [],
    assumptions: planAssumptions(scenario.capSec),
  };
}

function metadata(input: PlanExportInput, plan: Plan) {
  const { scenario } = input;
  return {
    zone: input.dataset.meta.label,
    season: scenario.season,
    time: formatClock(scenario.minutes),
    sunLimitSec: scenario.capSec,
    budget: scenario.budget,
    scenario: encodeScenario(scenario),
    noCapReach: input.noCapCount,
    baselineReach: input.baselineCount,
    withCanopiesReach: plan.withCanopies,
    gained: plan.withCanopies - input.baselineCount,
    deltaVsUnconstrained: plan.comparison?.delta ?? null,
    countedBuildings: input.totalDestinations - input.notCountedCount,
    notCountedBuildings: input.notCountedCount,
    generatedAt: input.generatedAt ?? null,
    source: '© OpenStreetMap contributors',
  };
}

export function buildPlanGeoJSON(input: PlanExportInput): string {
  const plan = buildPlan(input);
  const meta = metadata(input, plan);
  // Repeated on each feature because many GIS tools drop top-level custom members.
  const shared = { ...meta, assumptions: plan.assumptions.join(' | ') };
  const feature = (edge: PlanEdge, props: Record<string, string | number>) => ({
    type: 'Feature',
    geometry: { type: 'LineString', coordinates: edge.coordinates },
    properties: { ...shared, edgeIndex: edge.edgeIndex, lengthM: edge.lengthM, ...props },
  });
  const features = [
    ...plan.selected.map((c, i) =>
      feature(c, {
        role: 'selected',
        rank: i + 1,
        marginalGain: c.gain,
        totalReachable: c.totalReachable,
        cumulativeMetres: c.cumulativeMetres,
      }),
    ),
    ...plan.excluded.map((e) => feature(e, { role: 'excluded' })),
    ...plan.alternatives.map((a) =>
      feature(a, {
        role: 'alternative',
        potentialGain: a.potentialGain,
        per100m: a.per100m,
        scoredOnTopOfCanopies: input.canopies.length,
      }),
    ),
  ];
  return JSON.stringify(
    {
      type: 'FeatureCollection',
      metadata: { ...meta, assumptions: plan.assumptions, sweep: plan.sweep },
      features,
    },
    null,
    2,
  );
}

const CSV_COLUMNS = [
  'section', 'key', 'value', 'rank', 'edge_index', 'length_m', 'gain', 'total_reachable',
  'cumulative_m', 'start_lng', 'start_lat', 'end_lng', 'end_lat', 'time', 'no_cap',
  'baseline', 'with_canopies', 'gained', 'closed_indoor_edges', 'note',
] as const;

type CsvRow = Partial<Record<(typeof CSV_COLUMNS)[number], string | number | null>>;

function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  // Neutralise spreadsheet formulas in text cells; numbers pass through.
  const text = typeof value === 'string' && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function edgeColumns(edge: PlanEdge): CsvRow {
  const [[startLng, startLat], [endLng, endLat]] = edge.coordinates;
  return {
    edge_index: edge.edgeIndex,
    length_m: edge.lengthM.toFixed(1),
    start_lng: startLng,
    start_lat: startLat,
    end_lng: endLng,
    end_lat: endLat,
  };
}

export function buildPlanCSV(input: PlanExportInput): string {
  const plan = buildPlan(input);
  const rows: CsvRow[] = [
    ...Object.entries(metadata(input, plan)).map(([key, value]) => ({
      section: 'scenario',
      key,
      value,
    })),
    ...plan.selected.map((c, i) => ({
      ...edgeColumns(c),
      section: 'selected',
      rank: i + 1,
      gain: c.gain,
      total_reachable: c.totalReachable,
      cumulative_m: c.cumulativeMetres.toFixed(1),
    })),
    ...plan.excluded.map((e) => ({ ...edgeColumns(e), section: 'excluded' })),
    ...plan.alternatives.map((a) => ({
      ...edgeColumns(a),
      section: 'alternative',
      gain: a.potentialGain,
      note: `Scored on top of ${input.canopies.length} chosen canopies`,
    })),
    ...plan.sweep.map((h) => ({
      section: 'sweep',
      time: formatClock(h.minutes),
      no_cap: h.noCap,
      baseline: h.baseline,
      with_canopies: h.withCanopies,
      gained: h.gained,
      closed_indoor_edges: h.closedIndoorEdges,
      note: h.assumedHoursNote,
    })),
    ...plan.assumptions.map((note) => ({ section: 'assumption', note })),
  ];
  const lines = rows.map((row) => CSV_COLUMNS.map((column) => csvCell(row[column])).join(','));
  return [CSV_COLUMNS.join(','), ...lines].join('\r\n') + '\r\n';
}

function escapeHtml(value: string | number): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function htmlTable(head: readonly string[], rows: readonly (readonly (string | number)[])[]): string {
  const cells = (tag: 'th' | 'td', row: readonly (string | number)[]) =>
    `<tr>${row.map((v) => `<${tag}>${escapeHtml(v)}</${tag}>`).join('')}</tr>`;
  return `<div class="scroll"><table><thead>${cells('th', head)}</thead><tbody>${rows
    .map((row) => cells('td', row))
    .join('')}</tbody></table></div>`;
}

const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
const point = ([lng, lat]: LngLat): string => `${lat.toFixed(6)}, ${lng.toFixed(6)}`;

const BRIEF_CSS = `
body{margin:0;padding:32px;background:#F6F1E6;color:#14302A;font:14px/1.5 Inter,system-ui,sans-serif}
main{max-width:820px;margin:0 auto}
h1{font-weight:300;font-size:30px;margin:0}
h2{font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#1F5C4A;border-top:1px solid rgb(20 48 42/.14);padding-top:16px;margin-top:28px}
.sub{color:#52635C}
.reach{font-size:40px;font-weight:300;margin:16px 0 0}
.scroll{overflow-x:auto}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
th,td{text-align:left;padding:6px 8px;border-bottom:1px solid rgb(20 48 42/.14)}
th{font-size:11px;color:#52635C}
@page{size:A4;margin:14mm}
@media print{body{padding:0;background:#fff}tr,li{break-inside:avoid}h2{break-after:avoid}}`;

export function buildPlanningBriefHTML(input: PlanExportInput): string {
  const plan = buildPlan(input);
  const meta = metadata(input, plan);
  const metres = plan.selected.at(-1)?.cumulativeMetres ?? 0;
  const subtitle = `${meta.zone} · ${meta.season} ${meta.time} · sun limit ${meta.sunLimitSec} s · budget ${meta.budget}`;

  let comparison = '';
  if (plan.excluded.length > 0) {
    comparison = plan.comparison
      ? `<p>Against the unconstrained plan at this budget (${plan.comparison.unconstrainedTotal} buildings): <strong>${signed(plan.comparison.delta)}</strong>. The optimizer is greedy, so blocking an edge can move the total either way.</p>`
      : '<p>No unconstrained plan was supplied for comparison.</p>';
  }

  const schedule =
    plan.selected.length === 0
      ? '<p>No eligible canopy adds reachable buildings in this scenario.</p>'
      : htmlTable(
          ['#', 'Edge', 'Length (m)', 'Gain', 'Reach', 'Start (lat, lng)', 'End (lat, lng)'],
          plan.selected.map((c, i) => [
            i + 1,
            c.edgeIndex,
            c.lengthM.toFixed(1),
            signed(c.gain),
            c.totalReachable,
            point(c.coordinates[0]),
            point(c.coordinates[1]),
          ]),
        );

  const excluded =
    plan.excluded.length === 0
      ? ''
      : `<h2>Excluded corridors</h2>${htmlTable(
          ['Edge', 'Length (m)', 'Start (lat, lng)', 'End (lat, lng)'],
          plan.excluded.map((e) => [
            e.edgeIndex,
            e.lengthM.toFixed(1),
            point(e.coordinates[0]),
            point(e.coordinates[1]),
          ]),
        )}`;

  const notes = plan.sweep.flatMap((h) => (h.assumedHoursNote ? [h.assumedHoursNote] : []));
  const sweep =
    plan.sweep.length === 0
      ? ''
      : `<h2>All-day stress test, same canopies</h2>${htmlTable(
          ['Time', 'No sun limit', 'Baseline', 'With canopies', 'Gain'],
          plan.sweep.map((h) => [
            h.assumedHoursNote ? `${formatClock(h.minutes)} *` : formatClock(h.minutes),
            h.noCap,
            h.baseline,
            h.withCanopies,
            signed(h.gained),
          ]),
        )}${notes.map((n) => `<p class="sub">* ${escapeHtml(n)}</p>`).join('')}`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(`Shade Gap brief, ${meta.zone}`)}</title>
<style>${BRIEF_CSS}</style>
</head>
<body><main>
<h1>Shade Gap planning brief</h1>
<p class="sub">${escapeHtml(subtitle)}</p>
<p class="reach">${meta.noCapReach} → ${meta.baselineReach} → ${meta.withCanopiesReach}</p>
<p class="sub">Buildings reached: no sun limit → with sun limit → with canopies (${plan.selected.length} placed, ${metres.toFixed(1)} m, ${signed(meta.gained)}).</p>
${comparison}
<h2>Canopy schedule</h2>
${schedule}
${excluded}
${sweep}
<h2>Honest limits</h2>
<ul>${plan.assumptions.map((a) => `<li>${escapeHtml(a)}</li>`).join('')}</ul>
<p class="sub">Scenario ${escapeHtml(meta.scenario)}${meta.generatedAt ? ` · generated ${escapeHtml(meta.generatedAt)}` : ''} · ${escapeHtml(meta.source)}</p>
</main></body>
</html>
`;
}
