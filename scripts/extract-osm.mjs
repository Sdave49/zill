// Build public/data/*.json from OpenStreetMap (Overpass API).
// Usage: node scripts/extract-osm.mjs [--zone marina|downtown] [--refresh]
// Uses Node built-ins only.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const CACHE_DIR = join(ROOT, 'scripts', '.cache');
const SOURCES_DIR = join(ROOT, 'scripts', 'sources');
const OUT_DIR = join(ROOT, 'public', 'data');

const BUILDING_BUFFER_DEG = 0.003;
const MAX_FILE_BYTES = 1_500_000;
const EXTRA_WAY_SNAP_M = 25;
const MAX_REMOVED_NODE_SHARE = 0.25;
const DEFAULT_HEIGHT_M = 14;
const METRES_PER_LEVEL = 3.5;
const FOOT_TO_M = 0.3048;
const EARTH_RADIUS_M = 6_371_000;
const RAD = Math.PI / 180;
const COORD_DECIMALS = 6;
const RING_MATCH_TOL = 1e-9;

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];
const RETRY_DELAYS_MS = [5_000, 15_000, 30_000];
const FETCH_TIMEOUT_MS = 120_000;

/** bbox order matches src/types/geo.ts: [west, south, east, north] */
const ZONES = {
  marina: {
    id: 'marina',
    label: 'Dubai Marina',
    bbox: [55.128, 25.067, 55.15, 25.085],
    center: [55.1392, 25.0765],
  },
  downtown: {
    id: 'downtown',
    label: 'Downtown',
    bbox: [55.266, 25.19, 55.283, 25.204],
    center: [55.2747, 25.1975],
  },
};

const COVER_RANK = { open: 0, covered: 1, 'indoor-ac': 2 };

const PRESETS = [
  { id: 'm1', zone: 'marina', fromName: 'DMCC Metro', from: [55.1386, 25.071], toName: 'Marina Mall', to: [55.1404, 25.07645] },
  { id: 'm2', zone: 'marina', fromName: 'DMCC Metro', from: [55.1386, 25.071], toName: 'The Walk, JBR', to: [55.134, 25.0785] },
  { id: 'm3', zone: 'marina', fromName: 'Sobha Realty', from: [55.14759, 25.07995], toName: 'Marina Walk', to: [55.1425, 25.0802] },
  { id: 'm4', zone: 'marina', fromName: 'Marina Mall', from: [55.1404, 25.07645], toName: 'JBR', to: [55.1325, 25.0778] },
  { id: 'd1', zone: 'downtown', fromName: 'Burj Khalifa Metro', from: [55.2696, 25.2014], toName: 'Metro Link entrance', to: [55.279, 25.1985] },
  { id: 'd2', zone: 'downtown', fromName: 'Burj Khalifa Metro', from: [55.2696, 25.2014], toName: 'Boulevard', to: [55.279, 25.1938] },
  { id: 'd3', zone: 'downtown', fromName: 'Mall waterfront', from: [55.278, 25.1962], toName: 'Souk Al Bahar', to: [55.2768, 25.1945] },
  { id: 'd4', zone: 'downtown', fromName: 'Dubai Opera', from: [55.2722, 25.1952], toName: 'Fashion Avenue', to: [55.2776, 25.1978] },
];

function parseArgs(argv) {
  let zoneArg = null;
  let refresh = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--refresh') {
      refresh = true;
    } else if (arg === '--zone') {
      zoneArg = argv[++i] ?? '';
    } else if (arg.startsWith('--zone=')) {
      zoneArg = arg.slice('--zone='.length);
    } else {
      throw new Error(`Unknown flag: ${arg}`);
    }
  }
  if (zoneArg === null) return { zones: ['marina', 'downtown'], refresh };
  if (!(zoneArg in ZONES)) {
    throw new Error(`Invalid --zone "${zoneArg}". Expected "marina" or "downtown".`);
  }
  return { zones: [zoneArg], refresh };
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function round(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function roundCoord(lon, lat, decimals = COORD_DECIMALS) {
  return [round(lon, decimals), round(lat, decimals)];
}

function formatOverpassBbox([west, south, east, north], buffer = 0) {
  return [
    (south - buffer).toFixed(4),
    (west - buffer).toFixed(4),
    (north + buffer).toFixed(4),
    (east + buffer).toFixed(4),
  ].join(',');
}

function buildOverpassQuery(bbox) {
  const buildingBbox = formatOverpassBbox(bbox, BUILDING_BUFFER_DEG);
  const wayBbox = formatOverpassBbox(bbox, 0);
  return `[out:json][timeout:90];
(
  way["building"](${buildingBbox});
  way["building:part"](${buildingBbox});
  relation["building"]["type"="multipolygon"](${buildingBbox});
)->.b;
(
  way["highway"~"^(footway|pedestrian|path|steps|living_street|residential|service|unclassified|corridor)$"](${wayBbox});
  way["highway"~"^(secondary|tertiary)$"]["sidewalk"~"^(both|left|right|yes)$"](${wayBbox});
  way["highway"="cycleway"]["foot"~"^(yes|designated)$"](${wayBbox});
)->.w;
.b out body geom;
.w out body geom;`;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchZoneRaw(zone, refresh) {
  mkdirSync(CACHE_DIR, { recursive: true });
  const cachePath = join(CACHE_DIR, `${zone.id}.json`);
  if (!refresh && existsSync(cachePath)) {
    console.log(`[${zone.id}] using cached response ${cachePath}`);
    return readJson(cachePath);
  }

  const query = buildOverpassQuery(zone.bbox);
  const body = `data=${encodeURIComponent(query)}`;
  const errors = [];

  for (const endpoint of OVERPASS_ENDPOINTS) {
    for (let attempt = 0; attempt < RETRY_DELAYS_MS.length; attempt++) {
      const attemptNum = attempt + 1;
      try {
        console.log(`[${zone.id}] POST ${endpoint} (attempt ${attemptNum}/3)`);
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'User-Agent': 'zill-hackathon/1.0',
          },
          body,
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        });
        if (res.status === 429 || res.status >= 500) {
          throw new Error(`HTTP ${res.status}`);
        }
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const text = await res.text();
        let data;
        try {
          data = JSON.parse(text);
        } catch {
          throw new Error('non-JSON response');
        }
        if (typeof data?.remark === 'string' && /error/i.test(data.remark)) {
          throw new Error(`Overpass remark error: ${data.remark}`);
        }
        if (!Array.isArray(data?.elements)) {
          throw new Error('JSON missing elements array');
        }
        writeFileSync(cachePath, JSON.stringify(data), 'utf8');
        console.log(`[${zone.id}] fetched ${data.elements.length} elements from ${endpoint}`);
        return data;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        errors.push(`${endpoint} #${attemptNum}: ${message}`);
        console.warn(`[${zone.id}] attempt failed (${endpoint} #${attemptNum}): ${message}`);
        if (attempt < RETRY_DELAYS_MS.length - 1) {
          const delayMs = RETRY_DELAYS_MS[attempt];
          console.warn(`[${zone.id}] waiting ${delayMs / 1000} s before retry`);
          await sleep(delayMs);
        }
      }
    }
    const nextWaitMs = RETRY_DELAYS_MS[RETRY_DELAYS_MS.length - 1];
    if (endpoint !== OVERPASS_ENDPOINTS[OVERPASS_ENDPOINTS.length - 1]) {
      console.warn(`[${zone.id}] switching endpoint after ${nextWaitMs / 1000} s wait`);
      await sleep(nextWaitMs);
    }
  }

  throw new Error(`All Overpass endpoints failed for ${zone.id}:\n${errors.join('\n')}`);
}

function haversineM([lng1, lat1], [lng2, lat2]) {
  const dLat = (lat2 - lat1) * RAD;
  const dLng = (lng2 - lng1) * RAD;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)));
}

function ringAreaM2(ring) {
  if (ring.length < 3) return 0;
  const [lng0, lat0] = ring[0];
  const xScale = 111_319.49 * Math.cos(lat0 * RAD);
  const yScale = 111_319.49;
  let twiceArea = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xj = (ring[j][0] - lng0) * xScale;
    const yj = (ring[j][1] - lat0) * yScale;
    const xi = (ring[i][0] - lng0) * xScale;
    const yi = (ring[i][1] - lat0) * yScale;
    twiceArea += xj * yi - xi * yj;
  }
  return Math.abs(twiceArea) / 2;
}

function pointsClose(a, b) {
  return Math.abs(a.lat - b.lat) <= RING_MATCH_TOL && Math.abs(a.lon - b.lon) <= RING_MATCH_TOL;
}

function cleanGeometryPoints(geom) {
  const pts = [];
  for (const p of geom) {
    if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue;
    const prev = pts[pts.length - 1];
    if (prev && pointsClose(prev, p)) continue;
    pts.push({ lat: p.lat, lon: p.lon });
  }
  return pts;
}

function stripClosingPoint(ring) {
  const out = [...ring];
  while (
    out.length >= 2 &&
    out[0][0] === out[out.length - 1][0] &&
    out[0][1] === out[out.length - 1][1]
  ) {
    out.pop();
  }
  return out;
}

function toRoundedRing(points, decimals = COORD_DECIMALS) {
  const raw = points.map((p) => roundCoord(p.lon, p.lat, decimals));
  return stripClosingPoint(raw);
}

function stitchOuterRings(members) {
  const closed = [];
  const open = [];
  for (const m of members) {
    if (m.role !== 'outer' || !Array.isArray(m.geometry) || m.geometry.length < 2) continue;
    const pts = cleanGeometryPoints(m.geometry);
    if (pts.length < 2) continue;
    if (pts.length >= 4 && pointsClose(pts[0], pts[pts.length - 1])) {
      closed.push(pts);
    } else {
      open.push(pts);
    }
  }

  let unclosedCount = 0;
  const used = new Array(open.length).fill(false);

  for (let startIdx = 0; startIdx < open.length; startIdx++) {
    if (used[startIdx]) continue;
    used[startIdx] = true;
    let chain = [...open[startIdx]];

    let progressed = true;
    while (progressed && !pointsClose(chain[0], chain[chain.length - 1])) {
      progressed = false;
      const tail = chain[chain.length - 1];
      const head = chain[0];
      for (let i = 0; i < open.length; i++) {
        if (used[i]) continue;
        const seg = open[i];
        const segStart = seg[0];
        const segEnd = seg[seg.length - 1];
        if (pointsClose(tail, segStart)) {
          chain.push(...seg.slice(1));
          used[i] = true;
          progressed = true;
          break;
        }
        if (pointsClose(tail, segEnd)) {
          chain.push(...[...seg].reverse().slice(1));
          used[i] = true;
          progressed = true;
          break;
        }
        if (pointsClose(head, segEnd)) {
          chain = [...seg.slice(0, -1), ...chain];
          used[i] = true;
          progressed = true;
          break;
        }
        if (pointsClose(head, segStart)) {
          chain = [...[...seg].reverse().slice(0, -1), ...chain];
          used[i] = true;
          progressed = true;
          break;
        }
      }
    }

    if (chain.length >= 4 && pointsClose(chain[0], chain[chain.length - 1])) {
      closed.push(chain);
    } else {
      unclosedCount++;
    }
  }

  return { closed, unclosedCount };
}

function parsePositiveNumber(raw) {
  const num = Number(String(raw).trim().replace(',', '.'));
  return Number.isFinite(num) && num > 0 ? num : null;
}

function parseHeightM(raw) {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null;
  const s = String(raw).trim().toLowerCase();
  if (!s) return null;

  const ftInMatch = s.match(/^(\d+(?:[.,]\d+)?)\s*(?:'|ft)\s*(\d+(?:[.,]\d+)?)\s*(?:"|in)?$/);
  if (ftInMatch) {
    const ft = Number(ftInMatch[1].replace(',', '.'));
    const inches = Number(ftInMatch[2].replace(',', '.'));
    const val = (ft + inches / 12) * FOOT_TO_M;
    return Number.isFinite(val) && val > 0 ? val : null;
  }

  const ftMatch = s.match(/^(\d+(?:[.,]\d+)?)\s*(?:ft|feet|foot|')$/);
  if (ftMatch) {
    const val = Number(ftMatch[1].replace(',', '.')) * FOOT_TO_M;
    return Number.isFinite(val) && val > 0 ? val : null;
  }

  const mMatch = s.match(/^(\d+(?:[.,]\d+)?)\s*(?:m|meter|meters|metre|metres)?$/);
  if (mMatch) {
    const val = Number(mMatch[1].replace(',', '.'));
    return Number.isFinite(val) && val > 0 ? val : null;
  }

  return null;
}

function resolveHeight(osmId, tags, heightOverrides) {
  const override = heightOverrides[osmId];
  if (override && typeof override.heightM === 'number' && Number.isFinite(override.heightM) && override.heightM > 0) {
    return { heightM: round(override.heightM, 2), heightSource: 'override' };
  }
  const parsed = parseHeightM(tags.height);
  if (parsed !== null) {
    return { heightM: round(parsed, 2), heightSource: 'height' };
  }
  const levels = tags['building:levels'] !== undefined ? parsePositiveNumber(tags['building:levels']) : null;
  if (levels !== null) {
    return { heightM: round(levels * METRES_PER_LEVEL, 2), heightSource: 'levels' };
  }
  return { heightM: DEFAULT_HEIGHT_M, heightSource: 'default' };
}

function extractBuildings(elements, heightOverrides, minAreaM2, decimals = COORD_DECIMALS) {
  const seen = new Set();
  const buildings = [];
  const metaById = new Map();
  let unclosedOuterRings = 0;

  for (const el of elements) {
    const tags = el.tags ?? {};
    const isBuildingWay = el.type === 'way' && (tags.building || tags['building:part']);
    const isBuildingRel = el.type === 'relation' && tags.building && tags.type === 'multipolygon';
    if (!isBuildingWay && !isBuildingRel) continue;

    const baseId = `${el.type}/${el.id}`;
    if (seen.has(baseId)) continue;
    seen.add(baseId);

    const { heightM, heightSource } = resolveHeight(baseId, tags, heightOverrides);

    if (isBuildingWay) {
      if (!Array.isArray(el.geometry) || el.geometry.length < 3) continue;
      const pts = cleanGeometryPoints(el.geometry);
      const ring = toRoundedRing(pts, decimals);
      if (ring.length < 3) continue;
      const areaM2 = ringAreaM2(ring);
      if (areaM2 < minAreaM2) continue;
      buildings.push({ id: baseId, ring, heightM, heightSource });
      metaById.set(baseId, { areaM2, name: tags['name:en'] ?? tags.name ?? null, building: tags.building ?? tags['building:part'] ?? null });
    } else if (isBuildingRel && Array.isArray(el.members)) {
      const { closed, unclosedCount } = stitchOuterRings(el.members);
      unclosedOuterRings += unclosedCount;
      let idx = 0;
      for (const pts of closed) {
        const ring = toRoundedRing(pts, decimals);
        if (ring.length < 3) continue;
        const areaM2 = ringAreaM2(ring);
        if (areaM2 < minAreaM2) continue;
        idx++;
        const id = closed.length === 1 ? baseId : `${baseId}-${idx}`;
        buildings.push({ id, ring, heightM, heightSource });
        metaById.set(id, { areaM2, name: tags['name:en'] ?? tags.name ?? null, building: tags.building ?? null });
      }
    }
  }

  return { buildings, metaById, unclosedOuterRings };
}

function isExcludedIndoorLevel(levelTag) {
  if (levelTag === undefined || levelTag === null) return false;
  const raw = String(levelTag).trim();
  if (!raw) return false;
  for (const part of raw.split(';')) {
    const token = part.trim().toUpperCase();
    if (!token) continue;
    let num = null;
    if (token === 'G') num = 0;
    else if (token === 'LG') num = -1;
    else if (/^-?\d+(?:\.\d+)?$/.test(token)) num = Number(token);
    if (num !== null && (num >= 3 || num <= -2)) return true;
  }
  return false;
}

function isExcludedIndoorWay(tags) {
  if (tags.indoor !== 'yes') return false;
  if (tags.highway === 'service') return true;
  return isExcludedIndoorLevel(tags.level);
}

function isWalkwayAllowed(tags) {
  const footAllowed = tags.foot === 'yes' || tags.foot === 'designated';
  const restricted =
    tags.foot === 'no' ||
    tags.foot === 'private' ||
    tags.access === 'no' ||
    tags.access === 'private';
  return !restricted || footAllowed;
}

function isWayInQuery(tags) {
  const hw = tags.highway;
  if (!hw) return false;
  if (/^(footway|pedestrian|path|steps|living_street|residential|service|unclassified|corridor)$/.test(hw)) {
    return true;
  }
  if (/^(secondary|tertiary)$/.test(hw) && /^(both|left|right|yes)$/.test(tags.sidewalk ?? '')) {
    return true;
  }
  if (hw === 'cycleway' && /^(yes|designated)$/.test(tags.foot ?? '')) {
    return true;
  }
  return false;
}

function defaultHoursForIndoor(tags) {
  const combinedName = [tags['name:en'], tags.name].filter(Boolean).join(' ');
  if (/metro ?link/i.test(combinedName)) {
    return { openMin: 600, closeMin: 1380 };
  }
  if (tags.bridge === 'yes' && /metro|station|footbridge/i.test(combinedName)) {
    return { openMin: 300, closeMin: 1440 };
  }
  return { openMin: 600, closeMin: 1380 };
}

function classifyCover(osmId, tags, coverOverrides) {
  const override = coverOverrides[osmId];
  if (override && (override.cover === 'open' || override.cover === 'covered' || override.cover === 'indoor-ac')) {
    const hours = Object.hasOwn(override, 'hours')
      ? override.hours
      : override.cover === 'indoor-ac'
        ? defaultHoursForIndoor(tags)
        : null;
    return { cover: override.cover, hours, rule: 'override' };
  }

  if (tags.highway === 'corridor' || tags.indoor === 'yes' || tags.indoor === 'corridor') {
    return { cover: 'indoor-ac', hours: defaultHoursForIndoor(tags), rule: 'indoor-tag' };
  }

  const nameEn = tags['name:en'] ?? '';
  const name = tags.name ?? '';
  if (tags.bridge === 'yes' && (/metro ?link/i.test(nameEn) || /metro ?link/i.test(name))) {
    return { cover: 'indoor-ac', hours: { openMin: 600, closeMin: 1380 }, rule: 'metro-link-bridge' };
  }

  if (
    tags.covered === 'yes' ||
    tags.covered === 'arcade' ||
    tags.tunnel === 'building_passage' ||
    tags.tunnel === 'yes' ||
    (tags.bridge === 'yes' && Boolean(tags['roof:shape']))
  ) {
    return { cover: 'covered', hours: null, rule: 'covered-tag' };
  }

  return { cover: 'open', hours: null, rule: 'default' };
}

function pointInBbox([lng, lat], [west, south, east, north]) {
  return lng >= west && lng <= east && lat >= south && lat <= north;
}

function buildGraph(elements, zone, coverOverrides, extraWays, { dropParkingAisles, decimals = COORD_DECIMALS }) {
  const seenWays = new Set();
  const nodesByKey = new Map();
  const edgeByPair = new Map();
  const indoorWays = [];
  let droppedIndoorWays = 0;
  let droppedIndoorService = 0;
  let droppedIndoorLevel = 0;

  const ensureNode = (key, lon, lat) => {
    const existing = nodesByKey.get(key);
    if (existing) return existing;
    const coord = roundCoord(lon, lat, decimals);
    nodesByKey.set(key, coord);
    return coord;
  };

  const addEdge = (keyA, keyB, attrs) => {
    if (keyA === keyB) return;
    const coordA = nodesByKey.get(keyA);
    const coordB = nodesByKey.get(keyB);
    if (!coordA || !coordB) return;
    const lengthM = round(haversineM(coordA, coordB), 1);
    if (!Number.isFinite(lengthM) || lengthM <= 0) return;
    const [aKey, bKey] = keyA < keyB ? [keyA, keyB] : [keyB, keyA];
    const pairKey = `${aKey}|${bKey}`;
    const prev = edgeByPair.get(pairKey);
    if (prev && COVER_RANK[prev.cover] >= COVER_RANK[attrs.cover]) return;
    edgeByPair.set(pairKey, {
      aKey,
      bKey,
      lengthM,
      cover: attrs.cover,
      stairs: attrs.stairs,
      hours: attrs.hours,
      name: attrs.name,
    });
  };

  for (const el of elements) {
    if (el.type !== 'way') continue;
    const tags = el.tags ?? {};
    if (!isWayInQuery(tags)) continue;
    const osmId = `way/${el.id}`;
    if (seenWays.has(osmId)) continue;
    seenWays.add(osmId);

    if (!isWalkwayAllowed(tags)) continue;
    if (isExcludedIndoorWay(tags)) {
      droppedIndoorWays++;
      if (tags.highway === 'service') droppedIndoorService++;
      else droppedIndoorLevel++;
      continue;
    }
    if (dropParkingAisles && tags.highway === 'service' && tags.service === 'parking_aisle') continue;
    if (!Array.isArray(el.geometry) || el.geometry.length < 2) continue;

    const { cover, hours, rule } = classifyCover(osmId, tags, coverOverrides);
    const stairs = tags.highway === 'steps';
    const name = tags['name:en'] ?? tags.name ?? null;

    const wayHasNodeIds = Array.isArray(el.nodes) && el.nodes.length === el.geometry.length;
    const keys = [];
    for (let i = 0; i < el.geometry.length; i++) {
      const pt = el.geometry[i];
      if (!pt || !Number.isFinite(pt.lat) || !Number.isFinite(pt.lon)) {
        keys.push(null);
        continue;
      }
      const key = wayHasNodeIds
        ? `n/${el.nodes[i]}`
        : `c/${round(pt.lon, decimals)},${round(pt.lat, decimals)}`;
      ensureNode(key, pt.lon, pt.lat);
      keys.push(key);
    }

    for (let i = 0; i < keys.length - 1; i++) {
      if (keys[i] && keys[i + 1]) {
        addEdge(keys[i], keys[i + 1], { cover, stairs, hours, name });
      }
    }

    if (cover === 'indoor-ac' || rule === 'override') {
      indoorWays.push({ id: osmId, cover, rule, hours, tags });
    }
  }

  // Merge owner-supplied extra-ways.json LineStrings, snapping each end within 25 m.
  const baseNodeEntries = [...nodesByKey.entries()];
  const findNearestBaseNode = (coord) => {
    let bestKey = null;
    let bestDist = EXTRA_WAY_SNAP_M;
    for (const [k, c] of baseNodeEntries) {
      const d = haversineM(coord, c);
      if (d <= bestDist) {
        bestDist = d;
        bestKey = k;
      }
    }
    return bestKey;
  };

  let extraWayCount = 0;
  for (let fi = 0; fi < (extraWays.features ?? []).length; fi++) {
    const feature = extraWays.features[fi];
    if (feature?.geometry?.type !== 'LineString') continue;
    const coords = feature.geometry.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) continue;
    const props = feature.properties ?? {};
    const targetZone = props.zone ?? null;
    if (targetZone && targetZone !== zone.id) continue;
    if (!targetZone && !coords.some((c) => pointInBbox(c, zone.bbox))) continue;

    const cover =
      props.cover === 'indoor-ac' || props.cover === 'covered' || props.cover === 'open'
        ? props.cover
        : 'open';
    const hours = props.hours ?? null;
    const stairs = Boolean(props.stairs);
    const name = typeof props.name === 'string' ? props.name : null;

    const keys = coords.map((c, ci) => {
      const [lon, lat] = c;
      const isEnd = ci === 0 || ci === coords.length - 1;
      if (isEnd) {
        const snapKey = findNearestBaseNode([lon, lat]);
        if (snapKey) return snapKey;
      }
      const key = `x/${fi}/${ci}`;
      ensureNode(key, lon, lat);
      return key;
    });

    for (let i = 0; i < keys.length - 1; i++) {
      addEdge(keys[i], keys[i + 1], { cover, stairs, hours, name });
    }
    extraWayCount++;
  }

  // Keep only nodes referenced by at least one edge.
  const allEdges = [...edgeByPair.values()];
  const adjacency = new Map();
  for (const e of allEdges) {
    if (!adjacency.has(e.aKey)) adjacency.set(e.aKey, []);
    if (!adjacency.has(e.bKey)) adjacency.set(e.bKey, []);
    adjacency.get(e.aKey).push(e.bKey);
    adjacency.get(e.bKey).push(e.aKey);
  }
  const nodesBefore = adjacency.size;
  const edgesBefore = allEdges.length;

  // Largest connected component (BFS).
  const visited = new Set();
  let bestComponent = [];
  for (const startKey of adjacency.keys()) {
    if (visited.has(startKey)) continue;
    const component = [];
    const queue = [startKey];
    visited.add(startKey);
    for (let qi = 0; qi < queue.length; qi++) {
      const cur = queue[qi];
      component.push(cur);
      for (const next of adjacency.get(cur) ?? []) {
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }
    if (component.length > bestComponent.length) {
      bestComponent = component;
    }
  }

  const keepSet = new Set(bestComponent);
  const keyToIndex = new Map();
  const nodes = bestComponent.map((k, idx) => {
    keyToIndex.set(k, idx);
    return nodesByKey.get(k);
  });

  const edges = [];
  for (const e of allEdges) {
    if (!keepSet.has(e.aKey) || !keepSet.has(e.bKey)) continue;
    edges.push({
      a: keyToIndex.get(e.aKey),
      b: keyToIndex.get(e.bKey),
      lengthM: e.lengthM,
      cover: e.cover,
      stairs: e.stairs,
      hours: e.hours,
      name: e.name,
    });
  }

  return {
    nodes,
    edges,
    nodesBefore,
    edgesBefore,
    nodesAfter: nodes.length,
    edgesAfter: edges.length,
    indoorWays,
    droppedIndoorWays,
    droppedIndoorService,
    droppedIndoorLevel,
    extraWayCount,
  };
}

function buildDataset(zone, elements, heightOverrides, coverOverrides, extraWays) {
  const attempts = [
    { minAreaM2: 30, dropParkingAisles: false, decimals: 6, label: 'minArea=30m2, all ways, 6dp' },
    { minAreaM2: 60, dropParkingAisles: false, decimals: 6, label: 'minArea=60m2, all ways, 6dp' },
    { minAreaM2: 60, dropParkingAisles: true, decimals: 6, label: 'minArea=60m2, no parking_aisle, 6dp' },
    { minAreaM2: 60, dropParkingAisles: true, decimals: 5, label: 'minArea=60m2, no parking_aisle, 5dp' },
  ];

  let chosen = null;
  for (const cfg of attempts) {
    const { buildings, metaById, unclosedOuterRings } = extractBuildings(
      elements,
      heightOverrides,
      cfg.minAreaM2,
      cfg.decimals,
    );
    const graph = buildGraph(elements, zone, coverOverrides, extraWays, {
      dropParkingAisles: cfg.dropParkingAisles,
      decimals: cfg.decimals,
    });
    const defaultCount = buildings.filter((b) => b.heightSource === 'default').length;
    const defaultHeightShare = buildings.length > 0 ? round(defaultCount / buildings.length, 4) : 0;

    const dataset = {
      version: 1,
      meta: {
        id: zone.id,
        label: zone.label,
        bbox: zone.bbox,
        center: zone.center,
        extractedAt: new Date().toISOString(),
        source: 'OpenStreetMap',
        buildingCount: buildings.length,
        nodeCount: graph.nodes.length,
        edgeCount: graph.edges.length,
        defaultHeightShare,
      },
      nodes: graph.nodes,
      edges: graph.edges,
      buildings,
    };
    const json = JSON.stringify(dataset);
    const bytes = Buffer.byteLength(json, 'utf8');
    chosen = { cfg, dataset, json, bytes, buildings, metaById, unclosedOuterRings, graph };
    if (bytes <= MAX_FILE_BYTES) break;
    console.warn(`[${zone.id}] ${bytes} bytes exceeds ${MAX_FILE_BYTES} (${cfg.label}); trying next reduction`);
  }

  return chosen;
}

function reportZone(zone, result) {
  const { cfg, dataset, bytes, metaById, unclosedOuterRings, graph } = result;
  const { meta, buildings, edges } = dataset;
  const removedNodes = graph.nodesBefore - graph.nodesAfter;
  const removedShare = graph.nodesBefore > 0 ? removedNodes / graph.nodesBefore : 0;
  const coverCounts = { open: 0, covered: 0, 'indoor-ac': 0 };
  for (const e of edges) coverCounts[e.cover]++;
  const heightSourceCounts = { override: 0, height: 0, levels: 0, default: 0 };
  for (const b of buildings) heightSourceCounts[b.heightSource]++;

  console.log(`\n=== ${zone.label} (${zone.id}) ===`);
  console.log(`profile: ${cfg.label}`);
  console.log(`size: ${bytes} bytes (limit ${MAX_FILE_BYTES})`);
  console.log(`buildings: ${meta.buildingCount} (unclosed outer rings skipped: ${unclosedOuterRings})`);
  console.log(`height sources: override=${heightSourceCounts.override}, height=${heightSourceCounts.height}, levels=${heightSourceCounts.levels}, default=${heightSourceCounts.default}`);
  console.log(`defaultHeightShare: ${(meta.defaultHeightShare * 100).toFixed(2)}% (${meta.defaultHeightShare})`);
  console.log(`graph before LCC: nodes=${graph.nodesBefore}, edges=${graph.edgesBefore}`);
  console.log(`graph after  LCC: nodes=${graph.nodesAfter}, edges=${graph.edgesAfter} (removed ${removedNodes} nodes, ${(removedShare * 100).toFixed(2)}%)`);
  console.log(`edge cover counts: open=${coverCounts.open}, covered=${coverCounts.covered}, indoor-ac=${coverCounts['indoor-ac']}`);
  console.log(`excluded indoor ways: total=${graph.droppedIndoorWays} (service=${graph.droppedIndoorService}, level>=3 or <=-2=${graph.droppedIndoorLevel})`);
  console.log(`extra ways merged: ${graph.extraWayCount}`);

  const largestDefault = buildings
    .filter((b) => b.heightSource === 'default')
    .map((b) => {
      const m = metaById.get(b.id);
      return { id: b.id, areaM2: m?.areaM2 ?? 0, name: m?.name ?? null, building: m?.building ?? null };
    })
    .sort((a, b) => b.areaM2 - a.areaM2)
    .slice(0, 15);

  console.log(`15 largest default-height footprints:`);
  largestDefault.forEach((b, idx) => {
    const label = b.name ? ` name="${b.name}"` : '';
    const kind = b.building ? ` building=${b.building}` : '';
    console.log(`  ${String(idx + 1).padStart(2, ' ')}. ${b.id.padEnd(20, ' ')} ${Math.round(b.areaM2).toString().padStart(6, ' ')} m2${kind}${label}`);
  });

  console.log(`preset snap distances:`);
  for (const p of PRESETS.filter((item) => item.zone === zone.id)) {
    const snapDist = (pt) => {
      let best = Infinity;
      for (const node of dataset.nodes) {
        const d = haversineM(pt, node);
        if (d < best) best = d;
      }
      return best;
    };
    const dFrom = snapDist(p.from);
    const dTo = snapDist(p.to);
    console.log(`  ${p.id}: ${p.fromName} -> ${dFrom.toFixed(1)} m | ${p.toName} -> ${dTo.toFixed(1)} m`);
  }

  const overrideWays = graph.indoorWays.filter((w) => w.rule === 'override' || w.rule === 'metro-link-bridge');
  const autoIndoorCount = graph.indoorWays.filter((w) => w.cover === 'indoor-ac' && w.rule === 'indoor-tag').length;
  console.log(`cover overrides & metro-link ways (${overrideWays.length}), auto indoor-tag ways (${autoIndoorCount}):`);
  for (const w of overrideWays) {
    console.log(`  ${w.id} cover=${w.cover} [${w.rule}] hours=${JSON.stringify(w.hours)} tags=${JSON.stringify(w.tags)}`);
  }
}

function writeHubs() {
  const hubsSourcePath = join(SOURCES_DIR, 'hubs.source.json');
  const rawHubs = readJson(hubsSourcePath);
  const hubs = rawHubs
    .filter((h) => h.verified === true && h.location !== null)
    .map(({ verified: _verified, note: _note, ...rest }) => rest);
  mkdirSync(OUT_DIR, { recursive: true });
  const hubsOut = join(OUT_DIR, 'hubs.json');
  const json = JSON.stringify(hubs);
  writeFileSync(hubsOut, json, 'utf8');
  console.log(`\nwrote ${hubsOut}: ${hubs.length}/${rawHubs.length} verified hubs (${Buffer.byteLength(json, 'utf8')} bytes)`);
}

async function main() {
  const { zones: zoneIds, refresh } = parseArgs(process.argv.slice(2));
  const heightOverrides = readJson(join(SOURCES_DIR, 'height-overrides.json'));
  const coverOverrides = readJson(join(SOURCES_DIR, 'cover-overrides.json'));
  const extraWays = readJson(join(SOURCES_DIR, 'extra-ways.json'));

  mkdirSync(OUT_DIR, { recursive: true });
  let failed = false;

  for (const zoneId of zoneIds) {
    const zone = ZONES[zoneId];
    let raw;
    try {
      raw = await fetchZoneRaw(zone, refresh);
    } catch (err) {
      console.error(err instanceof Error ? err.message : String(err));
      failed = true;
      continue;
    }

    const result = buildDataset(zone, raw.elements, heightOverrides, coverOverrides, extraWays);
    reportZone(zone, result);

    const removedNodes = result.graph.nodesBefore - result.graph.nodesAfter;
    const removedShare = result.graph.nodesBefore > 0 ? removedNodes / result.graph.nodesBefore : 0;
    if (removedShare > MAX_REMOVED_NODE_SHARE) {
      console.error(
        `[${zone.id}] ERROR: LCC removed ${(removedShare * 100).toFixed(2)}% of nodes (> 25%). A connector is probably missing. Existing output left untouched.`,
      );
      failed = true;
      continue;
    }

    if (result.bytes > MAX_FILE_BYTES) {
      console.error(
        `[${zone.id}] ERROR: output is ${result.bytes} bytes (limit ${MAX_FILE_BYTES}). Existing output left untouched.`,
      );
      failed = true;
      continue;
    }

    if (zone.id === 'downtown') {
      const indoorCount = result.dataset.edges.filter((e) => e.cover === 'indoor-ac').length;
      if (indoorCount === 0) {
        console.error(
          `[downtown] ERROR: graph has no indoor-ac edge. Add Metro Link way ids to scripts/sources/cover-overrides.json (or trace in extra-ways.json). Existing output left untouched.`,
        );
        failed = true;
        continue;
      }
    }

    const outPath = join(OUT_DIR, `${zone.id}.json`);
    writeFileSync(outPath, result.json, 'utf8');
    console.log(`[${zone.id}] wrote ${outPath} (${result.bytes} bytes)`);
  }

  writeHubs();

  if (failed) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
