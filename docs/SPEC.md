# Zill: locked specification

Version 1.0, 27 Dec 2026. Frozen: change only on the owner's explicit instruction.

## 1. Pressure test of the original concept

| # | Flaw found | Points at risk | Locked fix |
|---|---|---|---|
| 1 | Shade routing for Dubai already exists: AirPath (app), walkintheshade.com, a public CoolWalk repo covering Downtown and Marina, a UAE hackathon app (Dill) and a 2025 journal study around Dubai Metro stations | Originality | Lead with the sun-streak cap (§2). Name the prior work in the README. Never claim "first" |
| 2 | Near July noon the sun is about 86° high: a 30 m building casts about 2 m of shadow. Building shade almost disappears at the most dangerous hour | Credibility, demo | Say so in the product. Demo at 16:00, then drag to 12:25 to show why indoor links matter |
| 3 | In December the sun is down at 06:30 and by 18:00 | Bugs | Explicit night state |
| 4 | "Today" in December is mild, and "today" changes when judges open the app | Demo | Fixed dates: July 15 (default, 16:00) and December 29 |
| 5 | suncalc 2.x changed to degrees and north-based azimuth; south-based formulas mirror the shadows | Total failure | Pinned 2.1.4, formulas in §5, tests |
| 6 | "4:30 PM shadow points strictly east" is false: in December it points northeast | False test | Assert only the sign of the east component |
| 7 | `new Date(y, m, d, h)` uses the viewer's timezone, so a judge abroad sees wrong shadows | Quality | `dubaiDate()` only; guardrail |
| 8 | The Dubai Mall Metro Link opens at 10:00; a router that ignores hours sends people to a closed door | Impact | Opening hours on indoor edges |
| 9 | A* with an AC discount and a plain distance heuristic returns wrong routes | Quality | Multipliers inside the heuristic |
| 10 | "Thermal reduction %" is not something the model measures | Fake metric | "Less direct sun %", labelled an estimate |
| 11 | Delivery riders ride; this routes feet. Some rest areas are for riders only | Theme, Impact | Mode is "Rider on foot". Hubs carry an access flag |
| 12 | "Presets guaranteed to show dramatic rerouting" cannot be promised before seeing data | Fake demo | Audit script measures each preset; swap weak ones; never tune the baseline |
| 13 | Missing OSM heights default to 14 m, so a 300 m tower would cast a 14 m building's shadow | Quality | Sourced height overrides, default share reported |
| 14 | `noImplicitAny` does not ban a written `any` | Anti-slop bar | AST guardrail script |
| 15 | Antigravity deprecated workflow files and prefers `.agents/` | Workflow silently ignored | `.agents/` rules and skills |
| 16 | Trees, awnings, humidity and construction are not modelled | Honesty | "How this is calculated" panel |

### The two accepted upgrades
1. **Sun-streak cap.** Heat-sensitive mode does not only reduce total sun: it tries to keep every unbroken
   stretch in direct sun under 90 s, then 180 s, then 300 s, within 1.6× the shortest distance. The HUD shows
   "Longest stretch in sun". This is the headline and the demo's main number.
2. **Field check.** Photograph real shadows at recorded times and compare with the engine's prediction.
   Publish the hit rate, including misses, in `docs/FIELD_CHECK.md`. No app code beyond one test script.

## 2. Product
One sentence: **Zill finds the walk where you spend the least unbroken time in Dubai's sun.**

Users: (a) Metro riders walking the last stretch in Dubai Marina and Downtown, (b) delivery riders walking
from a parked bike to a door, (c) anyone who is heat-sensitive.

Features, complete list: two zones; season toggle; time slider 06:30–18:30 in 5-minute steps; 3D buildings
and ground shadows; four presets per zone; click-to-pick start and end; three modes; shortest vs cool
comparison with exposure bar; cooling-hub pins and "Find a cooling hub"; method panel.

### Non-goals (hard cuts)
Turn-by-turn or voice navigation; GPS tracking; address search; live weather or temperature; humidity or
heat-index; trees or canopy; crowd reports; accounts; backend; database; PWA or offline mode; Arabic UI;
dark mode; URL sharing; other cities; car, bike or transit routing; AI or LLM features; charts library;
settings page; onboarding tour.

## 3. Local evidence (cite in README and video)
- Outdoor work in direct sun is banned 12:30–15:00 from 15 June to 15 September, and RTA listed 23
  temporary rider rest areas at bus and metro stations for summer 2026, including DMCC Metro:
  <https://www.rta.ae/wps/portal/rta/ae/home/news-and-media/all-news/NewsDetails/23-temporary-rest-areas-to-protect-delivery-riders-from-heat-stress>
- About 40 permanent air-conditioned rider rest areas:
  <https://www.rta.ae/wps/portal/rta/ae/home/news-and-media/all-news/NewsDetails/the-readiness-of-40-air-conditioned-rest-areas-for-delivery-bike-riders>
- Prior research on shaded paths near Dubai Metro stations:
  <https://www.sciencedirect.com/science/article/pii/S0198971525000900>

Do not state a temperature in the UI. In the video, quote one only with its source.

## 4. File tree
```
AGENTS.md CLAUDE.md README.md HANDOVER.md LICENSE LICENSE-DATA.md .gitignore .gitattributes
package.json package-lock.json index.html vite.config.ts tsconfig.json
.agents/rules/zill-strict-guardrails.md
.agents/skills/{osm-data-pipeline,spatial-shadow-engine,maplibre-cartographic-ui,hackathon-qa-gate,verify,handover}/
docs/{SPEC,UI_BLUEPRINT,PLUGINS_AND_SETUP,ANTIGRAVITY_PROMPTS,AI_USE,FIELD_CHECK,DEMO}.md
public/data/{marina,downtown,hubs}.json
scripts/{extract-osm,check-guardrails}.mjs
scripts/sources/{hubs.source,height-overrides,cover-overrides}.json  scripts/sources/extra-ways.json
src/ ...  tests/ ...
```
`.gitignore`: `node_modules dist scripts/.cache`. `.gitattributes`: `* text=auto eol=lf`.
`LICENSE`: MIT. `LICENSE-DATA.md`: files in `public/data` derive from OpenStreetMap, ODbL 1.0.

| File | Responsibility | Exports |
|---|---|---|
| `src/main.tsx` | mount, font and CSS imports | none |
| `src/App.tsx` | layout, wiring | `App` (default) |
| `src/index.css` | Tailwind and tokens | none |
| `src/types/geo.ts` | contracts (§6) | types |
| `src/engine/constants.ts` | every tunable number | `WALK_SPEED, MIN_ALTITUDE_DEG, SHADOW_CAP_M, SAMPLE_STEP_M, SNAP_MAX_M, HUB_NEAR_M, MAX_DETOUR, MODE_WEIGHTS, SEASONS` |
| `src/engine/time.ts` | Dubai time | `dubaiDate, formatClock` |
| `src/engine/solar.ts` | sun | `getSunState(season, minutes, center), sunAtInstant(date, center), getDaylight(season, center)` |
| `src/engine/projection.ts` | local metres | `createProjection(origin)` → `toLocal, toLngLat` |
| `src/engine/shadow.ts` | geometry | `shadowOffset, pointInRing, isShadedBy, convexHull` |
| `src/engine/spatialIndex.ts` | RBush of footprints | `createBuildingIndex` |
| `src/engine/exposure.ts` | sampling, cache | `summariseSamples, createExposureCache` |
| `src/engine/runtime.ts` | dataset to graph | `createRuntime(dataset, hubs): ZoneRuntime, buildAdjacency` |
| `src/engine/search.ts` | heap, capped A* | `searchPath, edgeCost` |
| `src/engine/compare.ts` | two routes, hubs | `compareRoutes, routeToNearestHub` |
| `src/engine/snap.ts` | nearest node | `nearestNode` |
| `src/engine/hours.ts` | open or closed | `isOpen, isInSeason` |
| `src/engine/shadowLayer.ts` | drawing polygons | `buildShadowPolygons` |
| `src/engine/__tests__/*.test.ts` | solar, shadow, exposure, search, compare, performance | none |
| `src/data/zones.ts` | camera, labels, data URL | `ZONES` |
| `src/data/presets.ts` | §8 | `PRESETS` (`RoutePreset & { needsIndoor?: boolean }`) |
| `src/data/loadZone.ts` | fetch and check `version` | `loadZone, loadHubs` |
| `src/state/appState.ts` | reducer | `AppState, Action, initialState, reducer` |
| `src/hooks/useZoneData.ts` | loading, error, retry | `useZoneData` |
| `src/hooks/useRouting.ts` | rAF recompute | `useRouting` |
| `src/map/MapView.tsx` | map lifecycle | `MapView` |
| `src/map/layers.ts` | sources, layers | `addZillLayers` |
| `src/map/geojson.ts` | FeatureCollections | `buildingsFC, shadowsFC, routeFC, hubsFC` |
| `src/map/style.ts` | style URL and fallback | `STYLE_URL, FALLBACK_STYLE` |
| `src/ui/copy.ts`, `format.ts` | all strings, formatting | `COPY`, `formatDuration, formatMetres` |
| `src/ui/*.tsx` | every component in UI_BLUEPRINT §4 (same names) | one named component each |
| `tests/data.test.ts` | dataset assertions | none |
| `tests/presetAudit.test.ts` | prints per-preset table | none |
| `tests/fieldCheck.test.ts` | predicted vs observed | none |
| `tests/fixtures/field-observations.json` | owner's observations | none |

`ZoneRuntime` is internal to the engine: projected nodes, adjacency builder, building index, exposure cache,
hubs, projection.

`AppState`: `{ zone, season, minutes, mode, from: LngLat|null, to: LngLat|null, presetId: string|null,
hubTarget: boolean, sheetOpen: boolean, methodOpen: boolean }`. Initial: marina, summer, 960, commuter,
first marina preset selected.

## 5. Math (identical to the engine skill, which has the code)
- Time: UTC+4. `summer` 2027-07-15 heatScale 1.0; `winter` 2026-12-29 heatScale 0.4.
- Sun: suncalc 2.1.4, degrees, azimuth clockwise from north.
- Projection: `x=(lng-lng0)·111319.49·cos(lat0)`, `y=(lat-lat0)·111319.49`.
- Shadow: `L=min(h/tan(max(alt,5°)),500)`, `dx=-sin(az)·L`, `dy=-cos(az)·L`.
- Sampling: `n=max(1,ceil(len/6))`, midpoints; indoor and covered are never sunny.
- `irradiance = isDay ? heatScale·(0.35+0.65·sin alt) : 0`
- `cost = len·(1+sunPenalty·irradiance·sunFraction)·acMult?·hubMult?`
- `h = 0.999·straightLine·acMult·hubMult`
- Walk speed 1.35 m/s. Snap limit 150 m. Near-hub 40 m. Max detour 1.6×.
- `sunReductionPct = shortest.sunSec<10 ? null : round((1-cool.sunSec/shortest.sunSec)·100)`

| mode | sunPenalty | acMult | hubMult | streak caps (s) |
|---|---|---|---|---|
| commuter | 1.2 | 0.85 | 1 | none |
| rider | 1.8 | 0.80 | 0.85 | none |
| heat | 3.5 | 0.70 | 1 | 90, 180, 300, none |

## 6. Contracts: `src/types/geo.ts`
```ts
/**
 * Zill data contracts. Single source of truth; docs/SPEC.md embeds this file.
 * Do not edit without an explicit instruction from the project owner.
 *
 * Units: metres, seconds, degrees. "minutes" means minutes after midnight, Dubai time (UTC+4, no DST).
 */

export type LngLat = readonly [lng: number, lat: number];
/** Local tangent-plane point in metres: x = east, y = north. */
export type LocalPoint = readonly [x: number, y: number];
export type BBox = readonly [west: number, south: number, east: number, north: number];

export type ZoneId = 'marina' | 'downtown';
export type SeasonId = 'winter' | 'summer';
export type RoutingMode = 'commuter' | 'rider' | 'heat';
/** 'covered' is roofed but not air-conditioned. */
export type CoverType = 'open' | 'covered' | 'indoor-ac';
export type ExposureKind = 'sun' | 'shade' | 'ac';
export type HeightSource = 'override' | 'height' | 'levels' | 'default';

export interface OpeningHours {
  openMin: number;
  closeMin: number;
}

export interface Building {
  id: string;
  /** Outer ring, not repeated at the end. */
  ring: readonly LngLat[];
  heightM: number;
  heightSource: HeightSource;
}

export interface WalkEdge {
  /** Index into ZoneDataset.nodes. */
  a: number;
  b: number;
  lengthM: number;
  cover: CoverType;
  stairs: boolean;
  /** null means always open. */
  hours: OpeningHours | null;
  name: string | null;
}

export interface ZoneMeta {
  id: ZoneId;
  label: string;
  bbox: BBox;
  center: LngLat;
  extractedAt: string;
  source: 'OpenStreetMap';
  buildingCount: number;
  nodeCount: number;
  edgeCount: number;
  /** 0..1 share of buildings whose height is the 14 m default. */
  defaultHeightShare: number;
}

export interface ZoneDataset {
  version: 1;
  meta: ZoneMeta;
  nodes: readonly LngLat[];
  edges: readonly WalkEdge[];
  buildings: readonly Building[];
}

export type HubKind = 'rider-rest' | 'metro-station' | 'mall';
export type HubAccess = 'public' | 'riders';
export type HubAmenity = 'ac' | 'water' | 'charging' | 'bike-parking';

export interface CoolingHub {
  id: string;
  zone: ZoneId;
  name: string;
  kind: HubKind;
  access: HubAccess;
  location: LngLat;
  amenities: readonly HubAmenity[];
  /** 1..12, or null for year-round. */
  seasonalMonths: readonly number[] | null;
  hours: OpeningHours | null;
  sourceUrl: string;
  /** ISO date on which a human checked the entry. */
  checkedOn: string;
}

export interface RoutePreset {
  id: string;
  zone: ZoneId;
  label: string;
  fromName: string;
  toName: string;
  from: LngLat;
  to: LngLat;
}

export interface SunPosition {
  /** Clockwise from north: 0 = N, 90 = E (suncalc 2.x convention). */
  azimuthDeg: number;
  altitudeDeg: number;
}

export interface SunState extends SunPosition {
  season: SeasonId;
  minutes: number;
  isDay: boolean;
}

export interface ModeWeights {
  /** Extra cost per metre in full sun, before the irradiance factor. */
  sunPenalty: number;
  /** Cost multiplier on indoor-ac edges, <= 1. */
  acMultiplier: number;
  /** Cost multiplier on edges near a cooling hub, <= 1. */
  hubMultiplier: number;
  /** Caps on unbroken direct sun, tried in order. Infinity means no cap. */
  streakCapsSec: readonly number[];
}

/** Direct-sun summary of one edge in one direction of travel. */
export interface EdgeExposure {
  sunSec: number;
  /** Sun seconds before the first shaded sample. */
  leadSunSec: number;
  /** Sun seconds after the last shaded sample. */
  trailSunSec: number;
  maxSunRunSec: number;
  /** True when no sample is shaded. */
  allSun: boolean;
}

/** A contiguous stretch of one exposure kind, ready to draw. */
export interface PathRun {
  kind: ExposureKind;
  lengthM: number;
  coords: readonly LngLat[];
}

export interface RouteResult {
  nodeIds: readonly number[];
  coords: readonly LngLat[];
  runs: readonly PathRun[];
  lengthM: number;
  durationSec: number;
  sunSec: number;
  shadeSec: number;
  acSec: number;
  longestSunSec: number;
}

export interface RouteComparison {
  shortest: RouteResult;
  cool: RouteResult;
  extraSec: number;
  /** null when the shortest path has under 10 s of sun. Negative means more sun. */
  sunReductionPct: number | null;
  identical: boolean;
  /** The streak cap that was met, or null when none applied. */
  streakCapSec: number | null;
}

export type RouteFailure = 'no-path' | 'same-point';

export type ComparisonOutcome =
  | { ok: true; value: RouteComparison }
  | { ok: false; reason: RouteFailure };

export interface HubRoute {
  hub: CoolingHub;
  route: RouteResult;
}
```

## 7. Zones
| id | label | bbox (west, south, east, north) | center |
|---|---|---|---|
| marina | Dubai Marina | 55.128, 25.067, 55.150, 25.085 | 55.1392, 25.0765 |
| downtown | Downtown | 55.266, 25.190, 55.283, 25.204 | 55.2747, 25.1975 |

## 8. Presets
Coordinates are **approximate starting points (lng, lat)**. In Phase 2 the owner checks each on
openstreetmap.org, moves it to the real pedestrian entrance and records the change in HANDOVER.

| id | label | from | to |
|---|---|---|---|
| m1 | Metro to Marina Mall | DMCC Metro 55.1386, 25.0710 | Marina Mall 55.1404, 25.07645 |
| m2 | Metro to The Walk | DMCC Metro 55.1386, 25.0710 | The Walk, JBR 55.1340, 25.0785 |
| m3 | Sobha Metro to the water | Sobha Realty 55.14759, 25.07995 | Marina Walk 55.1425, 25.0802 |
| m4 | Mall to the beach side | Marina Mall 55.1404, 25.07645 | JBR 55.1325, 25.0778 |
| d1 | Metro to Dubai Mall | Burj Khalifa Metro 55.2696, 25.2014 | Metro Link entrance 55.2790, 25.1985 |
| d2 | Metro to the Boulevard | Burj Khalifa Metro 55.2696, 25.2014 | Boulevard 55.2790, 25.1938 |
| d3 | Fountain side to Souk | Mall waterfront 55.2780, 25.1962 | Souk Al Bahar 55.2768, 25.1945 |
| d4 | Opera to Dubai Mall | Dubai Opera 55.2722, 25.1952 | Fashion Avenue 55.2776, 25.1978 |

Acceptance: at summer 16:00 `npm run audit` should show at least two presets per zone with 20% or more
less sun or a shorter longest stretch. If a preset does not, try another real pair. A preset where the
shortest way already is the best may stay: it is a true result.

## 9. Cooling hubs
Source file `scripts/sources/hubs.source.json`. Only entries the owner has verified ship. Riders-only hubs
appear in Rider mode. Seasonal hubs appear only in their months. The DMCC temporary area is RTA's 2026
listing; its 2027 status is unknown, so its popup says "listed for summer 2026".

## 10. Behaviour rules
- Both routes use the same open edges. Nothing handicaps the shortest route.
- Night: hide shadows, show the night notice, draw the shortest route only.
- Identical routes: draw one solid line and say so.
- A negative reduction is shown as "more sun".
- Click: first sets A, second sets B, third starts over. Snap beyond 150 m shows a notice.

## 11. Demo video (2:30), record at 1080p
| Time | Shot | Line |
|---|---|---|
| 0:00–0:20 | Real footage: the walk from DMCC Metro | The problem in your own words |
| 0:20–0:40 | Zill, m2, summer 16:00 | "The dashed line is the shortest. The teal one is Zill's." |
| 0:40–1:05 | Heat-sensitive mode | Longest unbroken sun: before and after, as measured |
| 1:05–1:25 | Drag to 12:25 | "At noon the shadows vanish. Zill says so." |
| 1:25–1:45 | Downtown d1, 09:00 then 16:00 | Metro Link closed, then open |
| 1:45–2:05 | Field-check photos beside the app | Hit rate, including misses |
| 2:05–2:20 | Engine tests running | "Runs in your browser. No server, no keys." |
| 2:20–2:30 | Limits and AI disclosure | Honest close |

Use whichever preset the audit shows is strongest. Never quote a number not on screen.
Export under the platform's limit and confirm the maximum length in the hackathon rules.
