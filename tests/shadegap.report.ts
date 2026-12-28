import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import { createExposureCache } from '../src/engine/exposure';
import { isOpen } from '../src/engine/hours';
import { createProjection } from '../src/engine/projection';
import { buildAdjacency, createRuntime, type ZoneRuntime } from '../src/engine/runtime';
import { optimizeCanopies } from '../src/engine/shadeGap/optimize';
import {
  buildWitnessPath,
  resolveDestinations,
  resolveStationSources,
  searchReach,
} from '../src/engine/shadeGap/reach';
import type {
  Destination,
  OptimizeResult,
  ShadeGapCapSec,
} from '../src/engine/shadeGap/types';
import type { Footprint } from '../src/engine/shadow';
import { nearestNode } from '../src/engine/snap';
import { getSunState } from '../src/engine/solar';
import { createBuildingIndex } from '../src/engine/spatialIndex';
import { formatClock } from '../src/engine/time';
import type { CoolingHub, WalkEdge, ZoneDataset, ZoneId } from '../src/types/geo';

const DATA_DIR = join(process.cwd(), 'public', 'data');
const REPORT_PATH = join(process.cwd(), 'docs', 'SHADE_GAP_DIAGNOSTICS.md');

type HeightVariant = 'x0.5' | 'x1.0' | 'x1.5' | 'removed';

interface VariantConfig {
  readonly defaultHeights: HeightVariant;
  readonly shadowCapM: number;
  readonly stripHours?: boolean;
}

interface RunRecord {
  readonly zone: ZoneId;
  readonly label: string;
  readonly result: OptimizeResult;
  readonly durationMs: number;
  readonly matchCount: number;
}

function loadRaw(zoneId: ZoneId): { dataset: ZoneDataset; hubs: CoolingHub[] } {
  const dataset = JSON.parse(readFileSync(join(DATA_DIR, `${zoneId}.json`), 'utf8')) as ZoneDataset;
  const hubs = JSON.parse(readFileSync(join(DATA_DIR, 'hubs.json'), 'utf8')) as CoolingHub[];
  return { dataset, hubs };
}

function createVariantRuntime(
  baseDataset: ZoneDataset,
  hubs: readonly CoolingHub[],
  config: VariantConfig,
): ZoneRuntime {
  const projection = createProjection(baseDataset.meta.center);
  const edges: readonly WalkEdge[] = config.stripHours
    ? baseDataset.edges.map((e) => ({ ...e, hours: null }))
    : baseDataset.edges;
  const dataset: ZoneDataset = config.stripHours ? { ...baseDataset, edges } : baseDataset;
  const localNodes = dataset.nodes.map((coord) => projection.toLocal(coord));

  const footprints: Footprint[] = [];
  for (let i = 0; i < baseDataset.buildings.length; i++) {
    const b = baseDataset.buildings[i]!;
    if (b.heightSource === 'default' && config.defaultHeights === 'removed') {
      continue;
    }
    let heightM = b.heightM;
    if (b.heightSource === 'default') {
      if (config.defaultHeights === 'x0.5') heightM *= 0.5;
      else if (config.defaultHeights === 'x1.5') heightM *= 1.5;
    }
    footprints.push({
      ring: b.ring.map((coord) => projection.toLocal(coord)),
      heightM,
    });
  }

  const buildingIndex = createBuildingIndex(footprints, config.shadowCapM);
  const exposureCache = createExposureCache(localNodes, dataset.edges, buildingIndex);
  const zoneHubs = hubs.filter((hub) => hub.zone === dataset.meta.id);
  const localHubs = zoneHubs.map((hub) => projection.toLocal(hub.location));
  const hubNearSq = 40 * 40;
  const edgeNearHubs: number[][] = dataset.edges.map((edge) => {
    const [ax, ay] = localNodes[edge.a]!;
    const [bx, by] = localNodes[edge.b]!;
    const mx = (ax + bx) * 0.5;
    const my = (ay + by) * 0.5;
    const near: number[] = [];
    for (let h = 0; h < localHubs.length; h++) {
      const [hx, hy] = localHubs[h]!;
      const dx = mx - hx;
      const dy = my - hy;
      if (dx * dx + dy * dy <= hubNearSq) near.push(h);
    }
    return near;
  });

  const runtime: ZoneRuntime = {
    dataset,
    projection,
    localNodes,
    buildingIndex,
    exposureCache,
    hubs: zoneHubs,
    localHubs,
    edgeNearHubs,
    buildAdjacency(season, minutes, mode, sun) {
      return buildAdjacency(runtime, season, minutes, mode, sun);
    },
  };
  return runtime;
}

function runOptimize(
  runtime: ZoneRuntime,
  params: {
    minutes: number;
    capSec: ShadeGapCapSec;
    minCanopyM: number;
    maxCanopies: number;
    allowRevisit: boolean;
    sources: readonly number[];
    destinations: readonly Destination[];
  },
): { result: OptimizeResult; durationMs: number } {
  const start = performance.now();
  const gen = optimizeCanopies(runtime, {
    season: 'summer',
    minutes: params.minutes,
    capSec: params.capSec,
    minCanopyM: params.minCanopyM,
    maxCanopies: params.maxCanopies,
    allowRevisit: params.allowRevisit,
    sources: params.sources,
    destinations: params.destinations,
  });
  let step = gen.next();
  while (!step.done) {
    step = gen.next();
  }
  const durationMs = performance.now() - start;
  return { result: step.value, durationMs };
}

function overlapCount(a: readonly number[], b: readonly number[]): number {
  const setB = new Set<number>(b);
  let count = 0;
  for (const id of a) {
    if (setB.has(id)) count++;
  }
  return count;
}

function formatEdgeList(result: OptimizeResult): string {
  if (result.canopies.length === 0) return 'none';
  return result.canopies.map((c) => `#${c.edgeIndex}`).join(', ');
}

function formatMetres(result: OptimizeResult): string {
  if (result.canopies.length === 0) return '0.0';
  return result.canopies[result.canopies.length - 1]!.cumulativeMetres.toFixed(1);
}

function totalGain(result: OptimizeResult): number {
  return result.finalReach.reachableCount - result.baseline.reachableCount;
}

function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function formatHours(hours: WalkEdge['hours']): string {
  if (!hours) return 'always';
  return `${formatClock(hours.openMin)}-${formatClock(hours.closeMin)}`;
}

describe('shadeGap diagnostics report', () => {
  it('writes docs/SHADE_GAP_DIAGNOSTICS.md', () => {
    const marinaRaw = loadRaw('marina');
    const downtownRaw = loadRaw('downtown');
    const marinaBaseRt = createRuntime(marinaRaw.dataset, marinaRaw.hubs);
    const downtownBaseRt = createRuntime(downtownRaw.dataset, downtownRaw.hubs);

    const fixedDests: Record<ZoneId, readonly Destination[]> = {
      marina: resolveDestinations(marinaBaseRt),
      downtown: resolveDestinations(downtownBaseRt),
    };
    const fixedSources: Record<ZoneId, readonly number[]> = {
      marina: resolveStationSources(marinaBaseRt),
      downtown: resolveStationSources(downtownBaseRt),
    };

    const destStats = (dests: readonly Destination[]) => {
      const notCounted = dests.filter((d) => d.nodeId === null).length;
      return { total: dests.length, counted: dests.length - notCounted, notCounted };
    };

    const marinaDestStats = destStats(fixedDests.marina);
    const downtownDestStats = destStats(fixedDests.downtown);

    const lines: string[] = [];
    lines.push('# Shade Gap Diagnostics');
    lines.push('');
    lines.push(
      'Generated by `npm run shadegap` (`tests/shadegap.report.ts`). Data files in `public/data/` are unmodified.',
    );
    lines.push('');
    lines.push('## Model assumptions and known limits');
    lines.push('');
    lines.push(
      `- **Station points, not surveyed entrances:** Metro station sources snap from \`public/data/hubs.json\` station centre points to the nearest graph node, not surveyed pedestrian entrances.`,
    );
    lines.push(
      `- **Conservative dominance heuristic:** With \`allowRevisit: false\` (default), combining a parent-chain loop check with single-scalar \`bestStreak[node]\` dominance can miss a valid walk; it is a conservative heuristic, not an exact constrained shortest-path search.`,
    );
    lines.push(
      `- **Greedy, whole-edge optimizer:** Only open edges with \`minCanopyM <= lengthM <= 60\` m are evaluated one at a time by \`gain / lengthM\`. Split runs across shorter edges are not considered, and greedy selection is not guaranteed globally optimal.`,
    );
    lines.push(
      `- **Fixed destination sets:** Marina has ${marinaDestStats.total} buildings (${marinaDestStats.counted} snapped within 60 m, ${marinaDestStats.notCounted} not counted). Downtown has ${downtownDestStats.total} buildings (${downtownDestStats.counted} snapped within 60 m, ${downtownDestStats.notCounted} not counted). All runs below keep these exact destination sets fixed, including default-height removal counterfactuals.`,
    );
    lines.push(
      `- **Node.js timings only:** All millisecond figures in this report are measured in Node.js on the development machine, **not** phone or browser Web Worker performance.`,
    );
    lines.push(
      `- **Validation context:** Physical Dec 29 field photos are not being taken. Validation relies on these software diagnostics plus the existing 4/8 Wikimedia Commons check in \`docs/FIELD_CHECK.md\`.`,
    );
    lines.push('');

    // -------------------------------------------------------------------------
    // Section A: Downtown 08:00 vs 13:00 (real hours vs counterfactual no hours)
    // -------------------------------------------------------------------------
    lines.push('## A. Downtown 08:00 vs 13:00 (real hours vs hours-removed counterfactual)');
    lines.push('');
    lines.push(
      'Summer (`2027-07-15`), `capSec = 180`, `minCanopyM = 20`, `maxCanopies = 3`, `allowRevisit = false`, `SHADOW_CAP_M = 500`.',
    );
    lines.push(
      'The "hours removed" rows are **counterfactual** diagnostics that treat every edge as always open (`hours: null`); they do not represent real-world access.',
    );
    lines.push('');

    const dtNoHoursRt = createVariantRuntime(downtownRaw.dataset, downtownRaw.hubs, {
      defaultHeights: 'x1.0',
      shadowCapM: 500,
      stripHours: true,
    });

    const sectionARuns: { label: string; minutes: number; stripped: boolean; run: { result: OptimizeResult; durationMs: number } }[] = [];
    for (const minutes of [480, 780] as const) {
      const timeLabel = formatClock(minutes);
      sectionARuns.push({
        label: `${timeLabel} real hours`,
        minutes,
        stripped: false,
        run: runOptimize(downtownBaseRt, {
          minutes,
          capSec: 180,
          minCanopyM: 20,
          maxCanopies: 3,
          allowRevisit: false,
          sources: fixedSources.downtown,
          destinations: fixedDests.downtown,
        }),
      });
      sectionARuns.push({
        label: `${timeLabel} hours removed (counterfactual)`,
        minutes,
        stripped: true,
        run: runOptimize(dtNoHoursRt, {
          minutes,
          capSec: 180,
          minCanopyM: 20,
          maxCanopies: 3,
          allowRevisit: false,
          sources: fixedSources.downtown,
          destinations: fixedDests.downtown,
        }),
      });
    }

    lines.push('| Scenario | No-cap reach | Capped baseline | After 3 canopies | Gain | Metres | Chosen edges | Stopped | Runtime (Node, ms) |');
    lines.push('|---|---:|---:|---:|---:|---:|---|---|---:|');
    for (const row of sectionARuns) {
      const r = row.run.result;
      lines.push(
        `| ${row.label} | ${r.noCap.reachableCount} | ${r.baseline.reachableCount} | ${r.finalReach.reachableCount} | +${totalGain(r)} | ${formatMetres(r)} | ${formatEdgeList(r)} | ${r.stoppedReason} | ${row.run.durationMs.toFixed(1)} |`,
      );
    }
    lines.push('');

    // Summarize all edges in Downtown with hours !== null
    const hourEdges = downtownRaw.dataset.edges
      .map((edge, edgeIndex) => ({ edge, edgeIndex }))
      .filter(({ edge }) => edge.hours !== null);

    const scheduleGroups = new Map<string, { count: number; cover: string; hours: WalkEdge['hours']; names: Set<string> }>();
    for (const { edge } of hourEdges) {
      const key = `${edge.cover}|${formatHours(edge.hours)}`;
      const entry = scheduleGroups.get(key) ?? {
        count: 0,
        cover: edge.cover,
        hours: edge.hours,
        names: new Set<string>(),
      };
      entry.count++;
      if (edge.name) entry.names.add(edge.name);
      scheduleGroups.set(key, entry);
    }

    lines.push(`### Downtown edges with opening hours (${hourEdges.length} total)`);
    lines.push('');
    lines.push('| Cover | Hours | Edge count | Open at 08:00 | Open at 13:00 | Named edges |');
    lines.push('|---|---|---:|---|---|---|');
    for (const group of scheduleGroups.values()) {
      const open08 = isOpen(group.hours, 480) ? 'yes' : 'no';
      const open13 = isOpen(group.hours, 780) ? 'yes' : 'no';
      const names = group.names.size > 0 ? [...group.names].sort().join('; ') : '(unnamed)';
      lines.push(`| ${group.cover} | ${formatHours(group.hours)} | ${group.count} | ${open08} | ${open13} | ${names} |`);
    }
    lines.push('');

    // Identify exact closed edges that change the result at 08:00 and 13:00
    for (const minutes of [480, 780] as const) {
      const timeLabel = formatClock(minutes);
      const realRun = sectionARuns.find((x) => x.minutes === minutes && !x.stripped)!.run.result;
      const cfRun = sectionARuns.find((x) => x.minutes === minutes && x.stripped)!.run.result;

      const realNoCapSet = new Set(realRun.noCap.reachableIds);
      const realCapSet = new Set(realRun.baseline.reachableIds);
      const realFinalSet = new Set(realRun.finalReach.reachableIds);
      const gainedNoCap = cfRun.noCap.reachableIds.filter((id) => !realNoCapSet.has(id));
      const gainedCap = cfRun.baseline.reachableIds.filter((id) => !realCapSet.has(id));
      const gainedFinal = cfRun.finalReach.reachableIds.filter((id) => !realFinalSet.has(id));

      lines.push(`### Edges with hours affecting Downtown at ${timeLabel}`);
      lines.push('');
      lines.push(
        `Removing hours changes no-cap reach by **+${gainedNoCap.length}** (${realRun.noCap.reachableCount} -> ${cfRun.noCap.reachableCount}), ` +
          `capped baseline by **+${gainedCap.length}** (${realRun.baseline.reachableCount} -> ${cfRun.baseline.reachableCount}), ` +
          `and after-3-canopies total by **+${gainedFinal.length}** (${realRun.finalReach.reachableCount} -> ${cfRun.finalReach.reachableCount}).`,
      );
      lines.push('');

      const closedCount = hourEdges.filter(({ edge }) => !isOpen(edge.hours, minutes)).length;
      if (closedCount === 0) {
        lines.push(`All ${hourEdges.length} edges with opening hours are open at ${timeLabel}; none change the result.`);
        lines.push('');
        continue;
      }

      // Compute witness paths on the counterfactual graph for buildings gained by removing hours.
      const cfAdj = dtNoHoursRt.buildAdjacency('summer', minutes, 'commuter');
      const pairToEdge = new Map<string, { edgeIndex: number; edge: WalkEdge }>();
      for (let i = 0; i < downtownRaw.dataset.edges.length; i++) {
        const e = downtownRaw.dataset.edges[i]!;
        const key = e.a < e.b ? `${e.a}|${e.b}` : `${e.b}|${e.a}`;
        pairToEdge.set(key, { edgeIndex: i, edge: e });
      }

      const usageNoCap = new Map<number, number>();
      const usageCap = new Map<number, number>();
      const frontierEdges = new Map<number, { edge: WalkEdge; entryNode: number }>();

      const tallyClosedEdges = (reach: OptimizeResult['noCap'], ids: readonly string[], tally: Map<number, number>, recordFrontier: boolean) => {
        for (const id of ids) {
          const path = buildWitnessPath(reach, id, cfAdj, downtownRaw.dataset.nodes);
          if (!path) continue;
          let foundFrontier = false;
          for (let i = 1; i < path.nodeIds.length; i++) {
            const u = path.nodeIds[i - 1]!;
            const v = path.nodeIds[i]!;
            const key = u < v ? `${u}|${v}` : `${v}|${u}`;
            const found = pairToEdge.get(key);
            if (!found || found.edge.hours === null || isOpen(found.edge.hours, minutes)) continue;
            tally.set(found.edgeIndex, (tally.get(found.edgeIndex) ?? 0) + 1);
            if (recordFrontier && !foundFrontier) {
              frontierEdges.set(found.edgeIndex, { edge: found.edge, entryNode: u });
              foundFrontier = true;
            }
          }
        }
      };

      tallyClosedEdges(cfRun.noCap, gainedNoCap, usageNoCap, true);
      tallyClosedEdges(cfRun.baseline, gainedCap, usageCap, false);

      // Also check any closed edge directly touching a node reached in realRun.noCap.
      const gateEdges: number[] = [];
      for (const { edge, edgeIndex } of hourEdges) {
        if (isOpen(edge.hours, minutes)) continue;
        if (realRun.noCap.bestStreak[edge.a]! < Infinity || realRun.noCap.bestStreak[edge.b]! < Infinity) {
          gateEdges.push(edgeIndex);
        }
      }

      // Check whether opening ONLY the witness-used closed edges reproduces the counterfactual no-cap and baseline reach.
      const witnessClosedEdgeIndices = [...new Set([...usageNoCap.keys(), ...usageCap.keys()])].sort((a, b) => a - b);
      const witnessOnlyDataset: ZoneDataset = {
        ...downtownRaw.dataset,
        edges: downtownRaw.dataset.edges.map((e, idx) =>
          usageNoCap.has(idx) || usageCap.has(idx) ? { ...e, hours: null } : e,
        ),
      };
      const witnessOnlyRt = createRuntime(witnessOnlyDataset, downtownRaw.hubs);
      const witnessOnlyAdj = witnessOnlyRt.buildAdjacency('summer', minutes, 'commuter');
      const witnessOnlyNoCap = searchReach({
        adjacency: witnessOnlyAdj,
        sources: fixedSources.downtown,
        destinations: fixedDests.downtown,
        capSec: Infinity,
        allowRevisit: false,
      });
      const witnessOnlyCap = searchReach({
        adjacency: witnessOnlyAdj,
        sources: fixedSources.downtown,
        destinations: fixedDests.downtown,
        capSec: 180,
        allowRevisit: false,
      });

      lines.push(
        `Closed edges touching the real-hours no-cap reachable graph (gate edges): **${gateEdges.length}** (` +
          (gateEdges.length > 0 ? gateEdges.map((id) => `#${id}`).join(', ') : 'none') +
          `).`,
      );
      lines.push(
        `Closed edges used on shortest no-cap or cap-180 counterfactual witness paths for newly reachable buildings: **${witnessClosedEdgeIndices.length}**. ` +
          `Opening only those ${witnessClosedEdgeIndices.length} edges yields no-cap reach **${witnessOnlyNoCap.reachableCount}** (vs ${cfRun.noCap.reachableCount} with all hours removed) and cap-180 reach **${witnessOnlyCap.reachableCount}** (vs ${cfRun.baseline.reachableCount}).`,
      );
      lines.push('');

      // Check exact sensitivity of each gate edge individually.
      if (gateEdges.length > 0) {
        lines.push(`#### Gate edges (closed at ${timeLabel}, touching real-hours no-cap graph)`);
        lines.push('');
        lines.push('| Edge | Nodes (a-b) | Cover | Length (m) | Hours | Name | No-cap witness uses | Cap-180 witness uses | First gate on CF path |');
        lines.push('|---:|---|---|---:|---|---|---:|---:|---|');
        for (const edgeIndex of gateEdges) {
          const edge = downtownRaw.dataset.edges[edgeIndex]!;
          lines.push(
            `| #${edgeIndex} | ${edge.a}-${edge.b} | ${edge.cover} | ${edge.lengthM.toFixed(1)} | ${formatHours(edge.hours)} | ${edge.name ?? '(unnamed)'} | ${usageNoCap.get(edgeIndex) ?? 0} | ${usageCap.get(edgeIndex) ?? 0} | ${frontierEdges.has(edgeIndex) ? 'yes' : 'no'} |`,
          );
        }
        lines.push('');
      }

      if (witnessClosedEdgeIndices.length > 0) {
        const sortedByUse = [...witnessClosedEdgeIndices].sort(
          (a, b) =>
            (usageNoCap.get(b) ?? 0) + (usageCap.get(b) ?? 0) - ((usageNoCap.get(a) ?? 0) + (usageCap.get(a) ?? 0)) ||
            a - b,
        );
        lines.push(`#### All ${sortedByUse.length} closed edges used by counterfactual witness paths at ${timeLabel}`);
        lines.push('');
        lines.push('| Edge | Nodes (a-b) | Cover | Length (m) | Hours | Name | No-cap witness uses | Cap-180 witness uses |');
        lines.push('|---:|---|---|---:|---|---|---:|---:|');
        for (const edgeIndex of sortedByUse) {
          const edge = downtownRaw.dataset.edges[edgeIndex]!;
          lines.push(
            `| #${edgeIndex} | ${edge.a}-${edge.b} | ${edge.cover} | ${edge.lengthM.toFixed(1)} | ${formatHours(edge.hours)} | ${edge.name ?? '(unnamed)'} | ${usageNoCap.get(edgeIndex) ?? 0} | ${usageCap.get(edgeIndex) ?? 0} |`,
          );
        }
        lines.push('');
      }
    }

    // -------------------------------------------------------------------------
    // Section B: Marina 90 s per-station inspection
    // -------------------------------------------------------------------------
    lines.push('## B. Marina 90 s station-by-station inspection');
    lines.push('');
    lines.push(
      'Summer (`2027-07-15`), `13:00` (`minutes = 780`), `capSec = 90`, `allowRevisit = false`. ' +
        'Remember: `hubs.json` stores station centre points, not surveyed pedestrian entrances.',
    );
    lines.push('');

    const marinaAdj13 = marinaBaseRt.buildAdjacency('summer', 780, 'commuter');
    const marinaSun13 = getSunState('summer', 780, marinaRaw.dataset.meta.center);
    lines.push(
      `Sun at Marina 13:00 summer: azimuth \`${marinaSun13.azimuthDeg.toFixed(1)}°\`, altitude \`${marinaSun13.altitudeDeg.toFixed(1)}°\`.`,
    );
    lines.push('');

    const combined90 = searchReach({
      adjacency: marinaAdj13,
      sources: fixedSources.marina,
      destinations: fixedDests.marina,
      capSec: 90,
      allowRevisit: false,
    });
    const combinedNoCap = searchReach({
      adjacency: marinaAdj13,
      sources: fixedSources.marina,
      destinations: fixedDests.marina,
      capSec: Infinity,
      allowRevisit: false,
    });
    lines.push(
      `Combined Marina stations: **${combined90.reachableCount}** buildings reached at cap 90 s (**${combined90.reachedNodeCount}** graph nodes); **${combinedNoCap.reachableCount}** buildings reached with no cap (**${combinedNoCap.reachedNodeCount}** graph nodes).`,
    );
    lines.push('');

    let blockedAtStationCount = 0;
    const marinaMetroHubs = marinaBaseRt.hubs
      .map((hub, idx) => ({ hub, local: marinaBaseRt.localHubs[idx]! }))
      .filter(({ hub }) => hub.kind === 'metro-station');

    for (const { hub, local } of marinaMetroHubs) {
      const snap = nearestNode(marinaBaseRt.localNodes, local)!;
      const stationNoCap = searchReach({
        adjacency: marinaAdj13,
        sources: [snap.nodeId],
        destinations: fixedDests.marina,
        capSec: Infinity,
        allowRevisit: false,
      });
      const station90 = searchReach({
        adjacency: marinaAdj13,
        sources: [snap.nodeId],
        destinations: fixedDests.marina,
        capSec: 90,
        allowRevisit: false,
      });
      const incident = marinaAdj13[snap.nodeId]!;
      const allOpenLongSun =
        incident.length > 0 &&
        incident.every((e) => marinaRaw.dataset.edges[e.edgeIndex]!.cover === 'open' && e.exposure.maxSunRunSec > 90);
      if (allOpenLongSun) blockedAtStationCount++;

      lines.push(`### ${hub.name} (\`${hub.id}\`)`);
      lines.push('');
      lines.push(`- Hub point: \`${hub.location[0]}, ${hub.location[1]}\` (station centre point, not a surveyed entrance)`);
      lines.push(`- Source node: \`${snap.nodeId}\` (snap distance \`${snap.distM.toFixed(1)} m\`)`);
      lines.push(
        `- Reach from this station alone (13:00 summer): **${station90.reachableCount}** buildings at cap 90 s (${station90.reachedNodeCount} nodes) vs **${stationNoCap.reachableCount}** buildings with no cap (${stationNoCap.reachedNodeCount} nodes)`,
      );
      lines.push('');
      lines.push('| Edge | To node | Cover | Length (m) | sunSec | leadSunSec | maxSunRunSec | Blocked at 90 s? | Hours |');
      lines.push('|---:|---:|---|---:|---:|---:|---:|---|---|');
      for (const e of incident) {
        const raw = marinaRaw.dataset.edges[e.edgeIndex]!;
        const x = e.exposure;
        const blocked = Math.max(x.leadSunSec, x.maxSunRunSec) > 90 + 1e-9;
        lines.push(
          `| #${e.edgeIndex} | ${e.to} | ${raw.cover} | ${e.lengthM.toFixed(1)} | ${x.sunSec.toFixed(1)} | ${x.leadSunSec.toFixed(1)} | ${x.maxSunRunSec.toFixed(1)} | ${blocked ? 'yes' : 'no'} | ${formatHours(raw.hours)} |`,
        );
      }
      lines.push('');
    }

    lines.push('### Assessment: is unmapped station cover a plausible cause?');
    lines.push('');
    if (blockedAtStationCount > 0) {
      lines.push(
        `${blockedAtStationCount} of ${marinaMetroHubs.length} Marina metro station source node(s) have **every** incident edge tagged \`open\` with \`maxSunRunSec > 90 s\` at summer 13:00. ` +
          `Because Marina has zero \`indoor-ac\` edges in \`public/data/marina.json\` and station points snap to an open edge without any station-entrance roof/AC tagging, unmapped station cover (and snapping a station point rather than surveyed covered entrances) **is** a plausible cause for the sharp 90 s drop-off. No data was edited.`,
      );
    } else {
      lines.push(
        `Neither Marina metro station source node is immediately dead-ended on its first hop at 90 s: both have at least one incident edge passing the 90 s cap. Inspect the incident-edge table above for whether short shaded/covered first hops or subsequent open stretches drive the 90 s drop-off; unmapped station cover beyond the first node (or unmapped covered walkways connecting to the stations) may still contribute, and station points are not surveyed entrances. No data was edited.`,
      );
    }
    lines.push('');

    // -------------------------------------------------------------------------
    // Section C: Sensitivity analysis (one factor at a time + height x shadowCapM)
    // -------------------------------------------------------------------------
    lines.push('## C. Sensitivity analysis');
    lines.push('');
    lines.push(
      'Baseline for both zones: summer (`2027-07-15`), `13:00` (`minutes = 780`), default-height buildings `×1.0`, ' +
        '`SHADOW_CAP_M = 500`, `capSec = 180`, `minCanopyM = 20`, `maxCanopies = 3`, `allowRevisit = false`.',
    );
    lines.push(
      'Column **Match baseline** counts how many of the chosen edge indices (up to 3, order-independent set overlap) appear in the zone baseline\'s 3 chosen edges.',
    );
    lines.push('');

    const allRecords: RunRecord[] = [];
    const distinctTimings: Record<ZoneId, number[]> = { marina: [], downtown: [] };
    const seenRunObjects = new Set<OptimizeResult>();
    const recordTiming = (zoneId: ZoneId, result: OptimizeResult, durationMs: number): void => {
      if (seenRunObjects.has(result)) return;
      seenRunObjects.add(result);
      distinctTimings[zoneId].push(durationMs);
    };
    for (const row of sectionARuns) {
      recordTiming('downtown', row.run.result, row.run.durationMs);
    }
    const zoneSpecs: { id: ZoneId; label: string; dataset: ZoneDataset; hubs: CoolingHub[] }[] = [
      { id: 'marina', label: 'Dubai Marina', dataset: marinaRaw.dataset, hubs: marinaRaw.hubs },
      { id: 'downtown', label: 'Downtown', dataset: downtownRaw.dataset, hubs: downtownRaw.hubs },
    ];

    for (const zone of zoneSpecs) {
      const rtCache = new Map<string, ZoneRuntime>();
      const getRt = (defaultHeights: HeightVariant, shadowCapM: number): ZoneRuntime => {
        const key = `${defaultHeights}|${shadowCapM}`;
        const existing = rtCache.get(key);
        if (existing) return existing;
        const created = createVariantRuntime(zone.dataset, zone.hubs, { defaultHeights, shadowCapM });
        rtCache.set(key, created);
        return created;
      };

      const baselineRun = runOptimize(getRt('x1.0', 500), {
        minutes: 780,
        capSec: 180,
        minCanopyM: 20,
        maxCanopies: 3,
        allowRevisit: false,
        sources: fixedSources[zone.id],
        destinations: fixedDests[zone.id],
      });
      const baselineEdgeIds = baselineRun.result.canopies.map((c) => c.edgeIndex);

      const evaluate = (
        label: string,
        opts: {
          defaultHeights?: HeightVariant;
          shadowCapM?: number;
          capSec?: ShadeGapCapSec;
          minCanopyM?: number;
          minutes?: number;
          allowRevisit?: boolean;
        },
        precomputed?: { result: OptimizeResult; durationMs: number },
      ): RunRecord => {
        const run =
          precomputed ??
          runOptimize(getRt(opts.defaultHeights ?? 'x1.0', opts.shadowCapM ?? 500), {
            minutes: opts.minutes ?? 780,
            capSec: opts.capSec ?? 180,
            minCanopyM: opts.minCanopyM ?? 20,
            maxCanopies: 3,
            allowRevisit: opts.allowRevisit ?? false,
            sources: fixedSources[zone.id],
            destinations: fixedDests[zone.id],
          });
        const matchCount = overlapCount(
          run.result.canopies.map((c) => c.edgeIndex),
          baselineEdgeIds,
        );
        const rec: RunRecord = { zone: zone.id, label, result: run.result, durationMs: run.durationMs, matchCount };
        allRecords.push(rec);
        recordTiming(zone.id, run.result, run.durationMs);
        return rec;
      };

      const ofatRows: RunRecord[] = [
        evaluate('default heights ×0.5', { defaultHeights: 'x0.5' }),
        evaluate('default heights ×1.0 (baseline)', { defaultHeights: 'x1.0' }, baselineRun),
        evaluate('default heights ×1.5', { defaultHeights: 'x1.5' }),
        evaluate('default heights removed', { defaultHeights: 'removed' }),
        evaluate('cap 90 s', { capSec: 90 }),
        evaluate('cap 180 s (baseline)', { capSec: 180 }, baselineRun),
        evaluate('cap 300 s', { capSec: 300 }),
        evaluate('min canopy 20 m (baseline)', { minCanopyM: 20 }, baselineRun),
        evaluate('min canopy 30 m', { minCanopyM: 30 }),
        evaluate('min canopy 40 m', { minCanopyM: 40 }),
        evaluate('SHADOW_CAP_M 500 (baseline)', { shadowCapM: 500 }, baselineRun),
        evaluate('SHADOW_CAP_M 2000', { shadowCapM: 2000 }),
        evaluate('time 08:00', { minutes: 480 }),
        evaluate('time 13:00 (baseline)', { minutes: 780 }, baselineRun),
        evaluate('time 16:00', { minutes: 960 }),
        evaluate('allowRevisit false (baseline)', { allowRevisit: false }, baselineRun),
        evaluate('allowRevisit true', { allowRevisit: true }),
      ];

      const crossRows: RunRecord[] = [];
      for (const h of ['x0.5', 'x1.0', 'x1.5', 'removed'] as const) {
        for (const capM of [500, 2000] as const) {
          const isBase = h === 'x1.0' && capM === 500;
          crossRows.push(
            evaluate(
              `heights ${h} × SHADOW_CAP_M ${capM}${isBase ? ' (baseline)' : ''}`,
              { defaultHeights: h, shadowCapM: capM },
              isBase ? baselineRun : undefined,
            ),
          );
        }
      }

      const dStats = destStats(fixedDests[zone.id]);
      lines.push(`### ${zone.label} (fixed destinations: ${dStats.counted} snapped / ${dStats.notCounted} not counted)`);
      lines.push('');
      lines.push('#### One factor at a time');
      lines.push('');
      lines.push('| Variant | No-cap reach | Capped baseline | Total after 3 | Gain | Metres | Chosen edge indices | Match baseline | Stopped | Node (ms) |');
      lines.push('|---|---:|---:|---:|---:|---:|---|---:|---|---:|');
      for (const rec of ofatRows) {
        const r = rec.result;
        lines.push(
          `| ${rec.label} | ${r.noCap.reachableCount} | ${r.baseline.reachableCount} | ${r.finalReach.reachableCount} | +${totalGain(r)} | ${formatMetres(r)} | ${formatEdgeList(r)} | ${rec.matchCount}/3 | ${r.stoppedReason} | ${rec.durationMs.toFixed(1)} |`,
        );
      }
      lines.push('');

      lines.push('#### Default-height variants × SHADOW_CAP_M');
      lines.push('');
      lines.push('| Variant | No-cap reach | Capped baseline | Total after 3 | Gain | Metres | Chosen edge indices | Match baseline | Stopped | Node (ms) |');
      lines.push('|---|---:|---:|---:|---:|---:|---|---:|---|---:|');
      for (const rec of crossRows) {
        const r = rec.result;
        lines.push(
          `| ${rec.label} | ${r.noCap.reachableCount} | ${r.baseline.reachableCount} | ${r.finalReach.reachableCount} | +${totalGain(r)} | ${formatMetres(r)} | ${formatEdgeList(r)} | ${rec.matchCount}/3 | ${r.stoppedReason} | ${rec.durationMs.toFixed(1)} |`,
        );
      }
      lines.push('');
    }

    // -------------------------------------------------------------------------
    // Section D: Runtime per run in Node (NOT phone performance)
    // -------------------------------------------------------------------------
    lines.push('## D. Runtime per run in Node (not phone performance)');
    lines.push('');
    lines.push(
      `Measured with \`performance.now()\` inside Node.js \`${process.version}\` on \`${process.platform}/${process.arch}\`. ` +
        `These figures reflect server/desktop V8 speed with synchronous execution and **must not** be cited as phone or browser performance.`,
    );
    lines.push('');
    lines.push('| Zone | Runs | Min (ms) | Median (ms) | Max (ms) | Total (ms) |');
    lines.push('|---|---:|---:|---:|---:|---:|');

    for (const zoneId of ['marina', 'downtown'] as const) {
      const timings = distinctTimings[zoneId];
      const min = Math.min(...timings);
      const max = Math.max(...timings);
      const total = timings.reduce((a, b) => a + b, 0);
      lines.push(
        `| ${zoneId} | ${timings.length} | ${min.toFixed(1)} | ${median(timings).toFixed(1)} | ${max.toFixed(1)} | ${total.toFixed(1)} |`,
      );
    }
    lines.push('');

    // Verify no regressions across any reported run.
    const regressions = allRecords.filter((r) => r.result.stoppedReason === 'regression');
    const sectionARegressions = sectionARuns.filter((r) => r.run.result.stoppedReason === 'regression');
    if (regressions.length > 0 || sectionARegressions.length > 0) {
      lines.push('## Regression warnings');
      lines.push('');
      for (const r of regressions) {
        lines.push(
          `- ${r.zone} / ${r.label}: edge #${r.result.regressionEdgeIndex} regressed ${r.result.regressedIds.join(', ')}`,
        );
      }
      for (const r of sectionARegressions) {
        lines.push(
          `- downtown / ${r.label}: edge #${r.run.result.regressionEdgeIndex} regressed ${r.run.result.regressedIds.join(', ')}`,
        );
      }
      lines.push('');
    } else {
      lines.push('No reachability regressions occurred across any reported run.');
      lines.push('');
    }

    mkdirSync(dirname(REPORT_PATH), { recursive: true });
    writeFileSync(REPORT_PATH, `${lines.join('\n')}`, 'utf8');

    expect(lines.length).toBeGreaterThan(50);
  }, 300_000);
});
