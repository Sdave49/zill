import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PRESETS } from '../src/data/presets';
import { ZONES } from '../src/data/zones';
import { compareRoutes, routeToNearestHub } from '../src/engine/compare';
import { createProjection } from '../src/engine/projection';
import { createRuntime } from '../src/engine/runtime';
import { buildShadowPolygons } from '../src/engine/shadowLayer';
import { nearestNode } from '../src/engine/snap';
import { getSunState } from '../src/engine/solar';
import type { CoolingHub, RoutingMode, ZoneDataset, ZoneId } from '../src/types/geo';

const DATA_DIR = join(process.cwd(), 'public', 'data');
const ZONE_IDS: readonly ZoneId[] = ['marina', 'downtown'];
const MAX_BYTES = 1_500_000;
const PRESET_SNAP_LIMIT_M = 120;

function readDataset(zoneId: ZoneId): { dataset: ZoneDataset; bytes: number } {
  const path = join(DATA_DIR, `${zoneId}.json`);
  const bytes = statSync(path).size;
  const dataset = JSON.parse(readFileSync(path, 'utf8')) as ZoneDataset;
  return { dataset, bytes };
}

describe('public/data datasets', () => {
  for (const zoneId of ZONE_IDS) {
    describe(zoneId, () => {
      it('parses with version 1, valid size, indices, rings, and heights', () => {
        const { dataset, bytes } = readDataset(zoneId);
        expect(bytes).toBeLessThanOrEqual(MAX_BYTES);
        expect(dataset.version).toBe(1);
        expect(dataset.meta.id).toBe(zoneId);
        expect(dataset.meta.source).toBe('OpenStreetMap');
        expect(dataset.meta.nodeCount).toBe(dataset.nodes.length);
        expect(dataset.meta.edgeCount).toBe(dataset.edges.length);
        expect(dataset.meta.buildingCount).toBe(dataset.buildings.length);
        expect(dataset.meta.defaultHeightShare).toBeGreaterThanOrEqual(0);
        expect(dataset.meta.defaultHeightShare).toBeLessThanOrEqual(1);
        expect(dataset.nodes.length).toBeGreaterThan(0);
        expect(dataset.edges.length).toBeGreaterThan(0);
        expect(dataset.buildings.length).toBeGreaterThan(0);

        const edgeKeys = new Set<string>();
        for (const e of dataset.edges) {
          expect(Number.isInteger(e.a)).toBe(true);
          expect(Number.isInteger(e.b)).toBe(true);
          expect(e.a).toBeGreaterThanOrEqual(0);
          expect(e.a).toBeLessThan(dataset.nodes.length);
          expect(e.b).toBeGreaterThanOrEqual(0);
          expect(e.b).toBeLessThan(dataset.nodes.length);
          expect(e.a).not.toBe(e.b);
          expect(e.lengthM).toBeGreaterThan(0);
          const key = e.a < e.b ? `${e.a}|${e.b}` : `${e.b}|${e.a}`;
          expect(edgeKeys.has(key)).toBe(false);
          edgeKeys.add(key);
        }

        for (const b of dataset.buildings) {
          expect(b.ring.length).toBeGreaterThanOrEqual(3);
          expect(b.heightM).toBeGreaterThan(0);
          expect(Number.isFinite(b.heightM)).toBe(true);
          const first = b.ring[0]!;
          const last = b.ring[b.ring.length - 1]!;
          expect(first[0] === last[0] && first[1] === last[1]).toBe(false);
        }
      });

      it('snaps every preset endpoint within 120 m', () => {
        const { dataset } = readDataset(zoneId);
        const proj = createProjection(ZONES[zoneId].center);
        const localNodes = dataset.nodes.map((n) => proj.toLocal(n));
        for (const preset of PRESETS.filter((p) => p.zone === zoneId)) {
          const fromSnap = nearestNode(localNodes, proj.toLocal(preset.from));
          const toSnap = nearestNode(localNodes, proj.toLocal(preset.to));
          expect(fromSnap).not.toBeNull();
          expect(toSnap).not.toBeNull();
          console.log(
            `[${zoneId}] ${preset.id} ${preset.fromName}: ${fromSnap!.distM.toFixed(1)} m | ${preset.toName}: ${toSnap!.distM.toFixed(1)} m`,
          );
          expect(fromSnap!.distM).toBeLessThanOrEqual(PRESET_SNAP_LIMIT_M);
          expect(toSnap!.distM).toBeLessThanOrEqual(PRESET_SNAP_LIMIT_M);
        }
      });
    });
  }

  it('downtown has at least one indoor-ac edge', () => {
    const { dataset } = readDataset('downtown');
    const indoorCount = dataset.edges.filter((e) => e.cover === 'indoor-ac').length;
    expect(indoorCount).toBeGreaterThan(0);
  });

  it('hubs.json parses as an array without verified or note keys', () => {
    const path = join(DATA_DIR, 'hubs.json');
    const hubs = JSON.parse(readFileSync(path, 'utf8')) as CoolingHub[];
    expect(Array.isArray(hubs)).toBe(true);
    for (const hub of hubs) {
      expect(hub.location).not.toBeNull();
      expect('verified' in hub).toBe(false);
      expect('note' in hub).toBe(false);
    }
  });
});

describe('dataset path assertions', () => {
  const hubs = JSON.parse(readFileSync(join(DATA_DIR, 'hubs.json'), 'utf8')) as CoolingHub[];
  const runtimes: Record<ZoneId, ReturnType<typeof createRuntime>> = {
    marina: createRuntime(readDataset('marina').dataset, hubs),
    downtown: createRuntime(readDataset('downtown').dataset, hubs),
  };
  const modes: readonly RoutingMode[] = ['commuter', 'rider', 'heat'];

  it('snaps every hub within 150 m of its zone walking graph', () => {
    for (const hub of hubs) {
      const rt = runtimes[hub.zone];
      const snapped = nearestNode(rt.localNodes, rt.projection.toLocal(hub.location), 150);
      expect(snapped, `hub ${hub.id}`).not.toBeNull();
    }
  });

  it('finds valid routes for every preset across modes at summer 16:00 and winter 16:00', () => {
    const slots = [
      { season: 'summer', minutes: 16 * 60 },
      { season: 'winter', minutes: 16 * 60 },
    ] as const;

    for (const preset of PRESETS) {
      const rt = runtimes[preset.zone];
      for (const slot of slots) {
        for (const mode of modes) {
          const outcome = compareRoutes(rt, {
            season: slot.season,
            minutes: slot.minutes,
            mode,
            from: preset.from,
            to: preset.to,
          });
          expect(outcome.ok, `${preset.id} ${slot.season} ${slot.minutes} ${mode}`).toBe(true);
          if (!outcome.ok) continue;

          const { shortest, cool } = outcome.value;
          expect(cool.lengthM).toBeLessThanOrEqual(1.6 * shortest.lengthM + 1e-6);
          expect(shortest.sunSec + shortest.shadeSec + shortest.acSec).toBeCloseTo(
            shortest.durationSec,
            5,
          );
          expect(cool.sunSec + cool.shadeSec + cool.acSec).toBeCloseTo(cool.durationSec, 5);
          expect(new Set(shortest.nodeIds).size).toBe(shortest.nodeIds.length);
          expect(new Set(cool.nodeIds).size).toBe(cool.nodeIds.length);
          if (outcome.value.streakCapSec !== null) {
            expect(cool.longestSunSec).toBeLessThanOrEqual(outcome.value.streakCapSec + 1e-6);
          }
        }
      }
    }
  });

  it('excludes closed indoor-ac edges at 09:00 and opens them at 16:00 for downtown', () => {
    const rt = runtimes.downtown;
    const morning = rt.buildAdjacency('summer', 9 * 60, 'commuter');
    const afternoon = rt.buildAdjacency('summer', 16 * 60, 'commuter');
    const morningAcEdges = morning.reduce(
      (sum, list) => sum + list.filter((e) => e.ac).length,
      0,
    );
    const afternoonAcEdges = afternoon.reduce(
      (sum, list) => sum + list.filter((e) => e.ac).length,
      0,
    );
    expect(afternoonAcEdges).toBeGreaterThan(morningAcEdges);
    expect(morningAcEdges).toBe(14); // 7 bidirectional 05:00-24:00 indoor-ac edges
    expect(afternoonAcEdges).toBe(5444); // 2,722 bidirectional indoor-ac edges
  });

  it('routes to eligible cooling hubs respecting access and seasonality', () => {
    for (const preset of PRESETS) {
      const rt = runtimes[preset.zone];
      for (const mode of modes) {
        const res = routeToNearestHub(rt, {
          season: 'summer',
          minutes: 16 * 60,
          mode,
          from: preset.from,
        });
        expect(res, `${preset.id} ${mode}`).not.toBeNull();
        if (!res) continue;
        if (mode !== 'rider') expect(res.hub.access).toBe('public');
      }
      const winterRider = routeToNearestHub(rt, {
        season: 'winter',
        minutes: 16 * 60,
        mode: 'rider',
        from: preset.from,
      });
      expect(winterRider).not.toBeNull();
      expect(winterRider?.hub.id).not.toBe('dmcc-riders-summer');
    }
  });

  it('builds shadow polygons in daytime and none at night', () => {
    for (const zoneId of ZONE_IDS) {
      const rt = runtimes[zoneId];
      const day = buildShadowPolygons(rt, getSunState('summer', 16 * 60, rt.dataset.meta.center));
      const night = buildShadowPolygons(rt, getSunState('winter', 18 * 60, rt.dataset.meta.center));
      expect(day.length).toBeGreaterThan(0);
      expect(night).toEqual([]);
    }
  });
});

describe('nearestNode', () => {
  it('returns the closest node within maxDistM and rejects farther points', () => {
    const nodes = [
      [0, 0],
      [10, 0],
      [0, 20],
    ] as const;
    expect(nearestNode(nodes, [9, 1])).toEqual({ nodeId: 1, distM: Math.SQRT2 });
    expect(nearestNode(nodes, [500, 0], 150)).toBeNull();
    expect(nearestNode(nodes, [10, 0], 0)).toEqual({ nodeId: 1, distM: 0 });
    expect(nearestNode([], [0, 0])).toBeNull();
  });
});
