---
name: osm-data-pipeline
description: Build public/data/*.json from OpenStreetMap. Use for any work on scripts/extract-osm.mjs, building heights, indoor/AC tagging, the walking graph, cooling hubs, data size or preset reachability.
---
# OSM data pipeline

`scripts/extract-osm.mjs` runs on the developer's machine only. Node built-ins only.
Flags: `--zone marina|downtown` (default both), `--refresh` (ignore cache).

## Zones
| id | south,west,north,east |
|---|---|
| marina | 25.0670,55.1280,25.0850,55.1500 |
| downtown | 25.1900,55.2660,25.2040,55.2830 |

Query buildings with the box widened by 0.003 degrees on every side, so towers just outside still
cast shadows. Query ways with the exact box.

## Overpass QL (exact)
```
[out:json][timeout:90];
(
  way["building"]({{BUILDING_BBOX}});
  way["building:part"]({{BUILDING_BBOX}});
  relation["building"]["type"="multipolygon"]({{BUILDING_BBOX}});
)->.b;
(
  way["highway"~"^(footway|pedestrian|path|steps|living_street|residential|service|unclassified|corridor)$"]({{BBOX}});
  way["highway"~"^(secondary|tertiary)$"]["sidewalk"~"^(both|left|right|yes)$"]({{BBOX}});
  way["highway"="cycleway"]["foot"~"^(yes|designated)$"]({{BBOX}});
)->.w;
.b out body geom;
.w out body geom;
```
Drop ways with `foot` or `access` equal to `no` or `private`, except when `foot=yes` or `designated`.

## Fetching
- Endpoints in order: `https://overpass-api.de/api/interpreter`,
  `https://overpass.kumi.systems/api/interpreter`, `https://overpass.private.coffee/api/interpreter`.
- POST, body `data=<urlencoded query>`, header `User-Agent: zill-hackathon/1.0`.
- Per endpoint: 3 attempts, waiting 5 s, 15 s, 30 s. Retry on 429, 5xx, timeout, non-JSON, or a JSON
  `remark` containing "error". Then try the next endpoint.
- Cache each raw response at `scripts/.cache/<zone>.json` (gitignored).
- All endpoints failing exits 1 and leaves existing `public/data` files untouched.

## Buildings
- Height, first match wins:
  1. `scripts/sources/height-overrides.json` (`{ "way/123": { "heightM": 300, "source": "url" } }`) → `override`
  2. `height`, parsed as metres (strip "m"; convert "ft" or `'` at 0.3048) → `height`
  3. `building:levels` × 3.5 → `levels`
  4. 14 → `default`
- Non-finite or ≤ 0 values fall through. Skip `min_height` logic.
- Relations: join `outer` members end to end into closed rings; skip rings that do not close and count them.
  Ignore inner rings.
- Ring is stored without the repeated last point. Drop footprints under 30 m². Round to 6 decimals.
- Print `defaultHeightShare` and the 15 largest default-height footprints with their OSM ids.
  Tall towers in that list are wrong shadows: the owner adds sourced overrides and reruns.

## Cover tagging (first match wins)
1. Way id listed in `scripts/sources/cover-overrides.json` → that entry's cover and hours.
2. `highway=corridor`, or `indoor` in `yes|corridor` → `indoor-ac`.
3. `bridge=yes` and name (or `name:en`) matches `/metro ?link/i` → `indoor-ac`.
4. `covered` in `yes|arcade`, or `tunnel=building_passage|yes`, or `bridge=yes` with `roof:shape` set → `covered`.
5. Otherwise `open`.

A roofed bridge is not proof of air-conditioning. Upgrade it only through the override file.

**Burj Khalifa Metro Link (required).** Run the script, find the way ids of the enclosed bridge between
Burj Khalifa/Dubai Mall station and Dubai Mall on openstreetmap.org, and list them in
`cover-overrides.json` as `indoor-ac` with `openMin 600, closeMin 1380` (10:00 to 23:00, the shorter
published weekday hours). If OSM has no connected way there, the owner traces one as a `LineString` in
`scripts/sources/extra-ways.json`; the script joins each end to the nearest graph node within 25 m.
The script must exit 1 if the downtown graph has no `indoor-ac` edge.

Default hours: indoor mall ways 600 to 1380. Metro station footbridges 300 to 1440. Outdoor and covered: null.

## Graph
- Node identity is the OSM node id. Each consecutive pair in a way is one edge; drop duplicates and zero length.
- `lengthM` = haversine, 1 decimal. `stairs` = `highway=steps`. `name` = `name:en` ?? `name` ?? null.
- Keep only the largest connected component (BFS). Print node and edge counts before and after.
  If more than 25% of nodes are removed, stop and report: a connector is probably missing.
- Reindex nodes 0..n-1.

## Output
`public/data/<zone>.json` is a `ZoneDataset`, minified. **Each file must be ≤ 1,500,000 bytes**; if larger,
first drop footprints under 60 m², then `service` ways tagged `service=parking_aisle`. Never reduce
coordinate precision below 5 decimals.

`public/data/hubs.json` = entries of `scripts/sources/hubs.source.json` with `verified: true` and a
non-null location, with the `verified` and `note` keys removed.

## Assertions (tests/data.test.ts)
- Both files parse, `version === 1`, indices in range, ring length ≥ 3, heights > 0.
- Each preset endpoint snaps to a node within 120 m (print the distance).
- Each preset has a path with all indoor edges closed OR its label is marked `needsIndoor`
  in `src/data/presets.ts`.
- Each preset has a path at 16:00 summer.
- Downtown has at least one `indoor-ac` edge.
Failing presets are fixed by moving the preset to a real entrance, never by inventing an edge.
