import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ZONES } from '../src/data/zones';
import { createRuntime, type ZoneRuntime } from '../src/engine/runtime';
import { sunAtInstant } from '../src/engine/solar';
import type { CoolingHub, ZoneDataset, ZoneId } from '../src/types/geo';

interface FieldObservation {
  readonly iso: string;
  readonly lat: number;
  readonly lng: number;
  readonly observed: 'sun' | 'shade';
  readonly place?: string;
  readonly sourceUrl?: string;
}

const FIXTURE_PATH = join(process.cwd(), 'tests', 'fixtures', 'field-observations.json');
const DATA_DIR = join(process.cwd(), 'public', 'data');

function pickZone(lng: number, lat: number): ZoneId {
  for (const id of ['marina', 'downtown'] as const) {
    const [w, s, e, n] = ZONES[id].bbox;
    if (lng >= w && lng <= e && lat >= s && lat <= n) return id;
  }
  const distSq = (id: ZoneId) => {
    const [cx, cy] = ZONES[id].center;
    return (lng - cx) ** 2 + (lat - cy) ** 2;
  };
  return distSq('marina') <= distSq('downtown') ? 'marina' : 'downtown';
}

describe('field check', () => {
  it('compares recorded observations against engine shadow predictions', () => {
    const observations = JSON.parse(readFileSync(FIXTURE_PATH, 'utf8')) as FieldObservation[];
    expect(Array.isArray(observations)).toBe(true);

    if (observations.length === 0) {
      console.log('fieldcheck: 0 observations recorded in tests/fixtures/field-observations.json');
      return;
    }

    const hubs = JSON.parse(readFileSync(join(DATA_DIR, 'hubs.json'), 'utf8')) as CoolingHub[];
    const runtimes: Partial<Record<ZoneId, ZoneRuntime>> = {};
    const getRuntime = (zone: ZoneId): ZoneRuntime => {
      if (!runtimes[zone]) {
        const dataset = JSON.parse(
          readFileSync(join(DATA_DIR, `${zone}.json`), 'utf8'),
        ) as ZoneDataset;
        runtimes[zone] = createRuntime(dataset, hubs);
      }
      return runtimes[zone]!;
    };

    const rows: string[] = [
      'iso | zone | place | lat,lng | azDeg | altDeg | observed | predicted | match | sourceUrl',
      '---|---|---|---|---|---|---|---|---|---',
    ];
    let hits = 0;

    for (const obs of observations) {
      const zone = pickZone(obs.lng, obs.lat);
      const rt = getRuntime(zone);
      const sun = sunAtInstant(new Date(obs.iso), rt.dataset.meta.center);
      const pt = rt.projection.toLocal([obs.lng, obs.lat]);
      const shaded = sun.altitudeDeg <= 0 || rt.buildingIndex.isShaded(pt, sun);
      const predicted: 'sun' | 'shade' = shaded ? 'shade' : 'sun';
      const match = predicted === obs.observed;
      if (match) hits += 1;
      rows.push(
        `${obs.iso} | ${zone} | ${obs.place ?? '-'} | ${obs.lat.toFixed(6)},${obs.lng.toFixed(6)} | ${sun.azimuthDeg.toFixed(1)} | ${sun.altitudeDeg.toFixed(1)} | ${obs.observed} | ${predicted} | ${match ? 'yes' : 'no'} | ${obs.sourceUrl ?? '-'}`,
      );
    }

    const pct = ((hits / observations.length) * 100).toFixed(1);
    console.log(`${rows.join('\n')}\nhit rate: ${hits}/${observations.length} (${pct}%)`);
    expect(observations.length).toBeGreaterThan(0);
  });
});
