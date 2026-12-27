import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PRESETS } from '../src/data/presets';
import { compareRoutes } from '../src/engine/compare';
import { createRuntime } from '../src/engine/runtime';
import { buildShadowPolygons } from '../src/engine/shadowLayer';
import { getSunState } from '../src/engine/solar';
import { formatClock } from '../src/engine/time';
import type { CoolingHub, RoutingMode, SeasonId, ZoneDataset, ZoneId } from '../src/types/geo';

const DATA_DIR = join(process.cwd(), 'public', 'data');
const MODES: readonly RoutingMode[] = ['commuter', 'rider', 'heat'];
const SLOTS: readonly { readonly season: SeasonId; readonly minutes: number; readonly label: string }[] = [
  { season: 'summer', minutes: 9 * 60, label: 'summer 09:00' },
  { season: 'summer', minutes: 12 * 60 + 25, label: 'summer 12:25' },
  { season: 'summer', minutes: 16 * 60, label: 'summer 16:00' },
  { season: 'winter', minutes: 16 * 60, label: 'winter 16:00' },
];

function loadJson<T>(file: string): T {
  return JSON.parse(readFileSync(join(DATA_DIR, file), 'utf8')) as T;
}

describe('preset audit', () => {
  it('measures every preset across modes and reference times', () => {
    const hubs = loadJson<CoolingHub[]>('hubs.json');
    const runtimes: Record<ZoneId, ReturnType<typeof createRuntime>> = {
      marina: createRuntime(loadJson<ZoneDataset>('marina.json'), hubs),
      downtown: createRuntime(loadJson<ZoneDataset>('downtown.json'), hubs),
    };

    const shadowMsByZoneSlot = new Map<string, number>();
    for (const zoneId of ['marina', 'downtown'] as const) {
      const rt = runtimes[zoneId];
      for (const slot of SLOTS) {
        const sun = getSunState(slot.season, slot.minutes, rt.dataset.meta.center);
        const t0 = performance.now();
        buildShadowPolygons(rt, sun);
        shadowMsByZoneSlot.set(`${zoneId}|${slot.label}`, performance.now() - t0);
      }
    }

    const lines: string[] = [
      '| preset | zone | time | mode | short m | cool m | short sun s | cool sun s | short max s | cool max s | cap s | red % | cmp ms | shd ms |',
      '|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
    ];
    const noPathNotes: string[] = [];
    const unexpectedFailures: string[] = [];
    let rowCount = 0;

    for (const preset of PRESETS) {
      const rt = runtimes[preset.zone];
      for (const slot of SLOTS) {
        const shdMs = shadowMsByZoneSlot.get(`${preset.zone}|${slot.label}`) ?? 0;
        for (const mode of MODES) {
          const t0 = performance.now();
          const outcome = compareRoutes(rt, {
            season: slot.season,
            minutes: slot.minutes,
            mode,
            from: preset.from,
            to: preset.to,
          });
          const cmpMs = performance.now() - t0;
          rowCount++;

          const timeLabel = `${slot.season} ${formatClock(slot.minutes)}`;
          if (!outcome.ok) {
            noPathNotes.push(`${preset.id} ${timeLabel} ${mode}: ${outcome.reason}`);
            if (!((preset.id === 'd1' || preset.id === 'd2') && slot.minutes < 600)) {
              unexpectedFailures.push(`${preset.id} ${timeLabel} ${mode}: ${outcome.reason}`);
            }
            lines.push(
              `| ${preset.id} | ${preset.zone} | ${timeLabel} | ${mode} | ${outcome.reason} | - | - | - | - | - | - | - | ${cmpMs.toFixed(1)} | ${shdMs.toFixed(1)} |`,
            );
            continue;
          }

          const { shortest, cool, sunReductionPct, streakCapSec } = outcome.value;
          expect(cool.lengthM).toBeLessThanOrEqual(1.6 * shortest.lengthM + 1e-6);
          if (streakCapSec !== null) {
            expect(cool.longestSunSec).toBeLessThanOrEqual(streakCapSec + 1e-6);
          }
          const redLabel = sunReductionPct === null ? 'n/a' : `${sunReductionPct}%`;
          const capLabel = streakCapSec === null ? 'none' : `${streakCapSec}`;
          lines.push(
            `| ${preset.id} | ${preset.zone} | ${timeLabel} | ${mode} | ${shortest.lengthM.toFixed(0)} | ${cool.lengthM.toFixed(0)} | ${shortest.sunSec.toFixed(0)} | ${cool.sunSec.toFixed(0)} | ${shortest.longestSunSec.toFixed(0)} | ${cool.longestSunSec.toFixed(0)} | ${capLabel} | ${redLabel} | ${cmpMs.toFixed(1)} | ${shdMs.toFixed(1)} |`,
          );
        }
      }
    }

    const summary = noPathNotes.length
      ? `\nNo-path rows (${noPathNotes.length}): ${noPathNotes.join('; ')}\n`
      : '\nNo-path rows: 0\n';
    console.log('\n' + lines.join('\n') + summary);
    expect(rowCount).toBe(PRESETS.length * SLOTS.length * MODES.length);
    expect(unexpectedFailures).toEqual([]);
  }, 30_000);
});
