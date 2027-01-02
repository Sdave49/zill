# Zill

**Zill measures how much of a Dubai district stays walkable from the Metro when unbroken direct sun is capped—and which three short canopies win the most buildings back.**

Live app: **<https://zill-mocha.vercel.app>**  
Repository: **<https://github.com/Sdave49/zill>**

Browser-only walking analysis and routing app for **Dubai Marina** and **Downtown Dubai**. There is
**no backend, no runtime API keys**, and no accounts. Zill fetches **OpenFreeMap Positron** vector
tiles (plus optional **Esri World Imagery** when toggled to Satellite) and falls back cleanly to a
warm alabaster `#F7F5F0` offline canvas while all shadows, Shade Gap runs, and routes continue to
compute locally in the browser.

## Headline feature: Shade Gap

On **July 15 at 13:00** (sun altitude `81.3°`, azimuth `247.7°`), within an **810 m (10-minute)**
walk from Metro station centre points at `1.35 m/s` and a **180 s (3-minute)** cap on unbroken
direct sun (`allowRevisit: false`, `minCanopyM = 20 m`, `maxCanopyM = 60 m`):

| District | Within 10 min (by distance) | Under 3-min unbroken sun | After 3 canopies | Gain | Total canopy length | Buildings per 100 m (engine) |
|---|---:|---:|---:|---:|---:|---|
| **Dubai Marina** (`507` snapped / `544` not counted) | **136** | **70** | **94** | **+24** | **94.8 m** (`20.5 + 37.5 + 36.8 m`) | **25.3** cumulative (`24 / 94.8 × 100`); canopy #1 alone: **58.5** (shown rounded as `59` in ledger row 1) |
| **Downtown Dubai** (`492` snapped / `548` not counted) | **73** | **55** | **68** | **+13** | **89.6 m** (`21.4 + 30.1 + 38.1 m`) | **14.5** cumulative (`13 / 89.6 × 100`); canopy #1 alone: **37.4** |

- **Chosen Marina 13:00 edges:** `#5938` (`20.5 m`, `+12` → `82`), `#1877` (`37.5 m`, `+6` → `88`),
  `#6496` (`36.8 m`, `+6` → `94`). Further options (`#4` `#7281` `39.3 m` `+6`, `#5` `#1876`
  `33.9 m` `+6`) render at lower opacity.
- **Play Day fixed-canopy check (`17:30` golden hour):** Holding Marina's three `13:00` canopies
  fixed as sun angles shift to `17:30` still wins back **6** buildings (**136 / 125 / 131**).
- **Downtown `08:00` hours effect:** Reach drops to **13** (`13 / 13 / 13`, `+0`) because `2,715`
  Metro Link `indoor-ac` edges carry assumed **`10:00–23:00`** opening hours. Removing those hours
  in a counterfactual diagnostic restores `73 / 72 / 73` (`+1`, `24.8 m`); see
  [docs/SHADE_GAP_DIAGNOSTICS.md](docs/SHADE_GAP_DIAGNOSTICS.md).
- **Building witness view:** Click any extruded building to inspect its shortest `before` walk
  (dashed terracotta) against its canopy-enabled `after` walk (solid jade), computed on demand in
  the Web Worker.
- **Planner Workbench (Step 4):**
  - **Canopy budget (`1–5`):** Step between `1` and `5` canopies (`Marina` `13:00`: `82` at `1`,
    `94` at `3`, `106` at `5`) with marginal `buildings / 100 m` shown on every active row (`59 / 16
    / 16` for Marina `3`) and `Total` metres kept reconciled underneath.
  - **Block corridor (`×`) & Reset:** Exclude any chosen corridor (stays walkable, drawn as a
    dashed muted-slate line with a non-color legend cue) and re-solve against the open plan.
    Blocking Marina Canopy #1 (`#5938`) yields **`136 / 70 / 96`** (**`+2` buildings vs. open
    plan**, `101.9 m` total)—demonstrating directly that greedy per-metre placement is not globally
    optimal. Corridor blocking is disabled while Play Day's fixed-canopy lock is active.
  - **Runner-ups toggle (off by default):** Reveals dotted `topAlternatives` (plus `#4–#5` when
    budget `< 5`) with hover tooltips (`+X bldgs, Y/100 m`) and notes quietly if fewer than `5`
    are found.
  - **6-hour stress chart:** Slim clickable bar strip (`08:00`, `10:00`, `12:00`, `13:00`, `15:00`,
    `17:30`) inside the timeline (and expanded mobile sheet), queued strictly after the active run
    settles. Flags hours with assumed indoor opening hours (`08:00*` in Downtown closes `2,715`
    `indoor-ac` segments).
  - **Shareable URL & exports:** Syncs `#sg=<zone>,<season>,<minutes>,<capSec>,<budget>[,<excluded>]`
    via `history.replaceState` (minutes clamped to `390..1110`, exclusions sorted and deduped) with
    a `Copy link` button (`Copied` feedback), plus local Blob downloads for `GeoJSON`, `CSV`, and
    a self-contained printable `Brief` (`zill-<zone>-<hhmm>-<cap>s.{geojson,csv,html}`) carrying
    the assumptions list, sweep table, and delta vs. open plan when available.

## Route tab highlights

Switch to the **Route** tab to compare shortest-distance vs. shade- and AC-aware walks across
8 presets (4 per district), custom click-to-place and draggable **A / B** pins, three modes
(`Commuter`, `Rider on foot`, `Heat-sensitive`), indoor opening hours, cooling-hub lookup, and the
**Map / Satellite** toggle:

- **Downtown `d2` (Metro to the Boulevard, `July 15`, `16:00`):** `42 s` longer walk (`1,838 m` →
  `1,894 m`), **`71%` less estimated direct sun** (`2 min 57 s` → `52 s`), longest stretch
  `2 min 16 s` → `31 s`. Note that **`Commuter` also hits a `31 s` longest stretch** (`1,864 m`,
  `72 s` total sun), so `d2` demonstrates shade routing rather than a cap-only improvement.
- **Downtown `d4` (Opera to Dubai Mall, `July 15`, `12:25`):** `Commuter` and `Rider on foot` both
  leave a **`518 s`** (`8 min 38 s`) unbroken stretch in direct sun (`1,040 m`). **Heat-sensitive**
  cuts the longest stretch to **`283 s`** (`4 min 43 s`, cap `300 s`) by walking `1,410 m`, raising
  estimated total direct sun from `518 s` → `648 s` (**`+25%` more direct sun**).
- **Dubai Marina `m4` (`July 15`, `16:00`):** Longest unbroken stretch is **`185 s`** in shortest
  and `Commuter` (`1,240 m` / `1,285 m`), **`132 s`** in `Rider on foot` (`1,351 m`), and **`65 s`**
  in **Heat-sensitive** (`1,895 m`, cap `90 s`), raising estimated total direct sun from
  `437 s` → `467 s` (**`+7%` more direct sun**).
- **Rider mode:** Reveals delivery-rider-only RTA cooling rest areas (including the temporary DMCC
  Metro listing for summer 2026) alongside public cooling hubs.
- **Controls:** Live time slider (`06:30`–`18:30`, `5`-min steps), `July 15` / `December 29`
  evaluated strictly in Dubai time (`UTC+4`) via `dubaiDate()`, `Play day` playback, `Orbit`
  (`2.5°/s`, `o` hotkey in hidden-chrome view), `h` chrome toggle, and **Map** (OpenFreeMap
  Positron) / **Satellite** (Esri World Imagery) switch.

## Why Zill exists

- The UAE Ministry of Human Resources and Emiratisation (MoHRE) bans outdoor work in direct sun from
  **12:30 to 15:00** between **15 June and 15 September**.
- Separately, Dubai's RTA listed **23 temporary rider rest areas** at bus and metro stations for
  summer 2026 (including DMCC Metro):
  <https://www.rta.ae/wps/portal/rta/ae/home/news-and-media/all-news/NewsDetails/23-temporary-rest-areas-to-protect-delivery-riders-from-heat-stress>
- Dubai's RTA also maintains about **40 permanent air-conditioned rest areas** for delivery bike
  riders:
  <https://www.rta.ae/wps/portal/rta/ae/home/news-and-media/all-news/NewsDetails/the-readiness-of-40-air-conditioned-rest-areas-for-delivery-bike-riders>
- Prior academic research has studied shaded walking paths around Dubai Metro stations:
  <https://www.sciencedirect.com/science/article/pii/S0198971525000900>

Zill frames every metric as **estimated direct sun** only—never air temperature, heat-stress safety,
or emissions claims.

## Screenshots

### Shade Gap — Dubai Marina (`July 15`, `13:00`, 3 canopies)

![Shade Gap view in Dubai Marina at 13:00 on July 15 showing 136 by distance, 70 under 3-minute sun, 94 with 3 canopies](docs/screenshots/step4/01-default-marina.png)

### Corridor blocked — Canopy #1 excluded (`136 / 70 / 96`, `+2` vs. open plan)

![Shade Gap view with Canopy #1 blocked showing 136 / 70 / 96, +2 buildings vs. open plan, Reset, and dashed legend cue](docs/screenshots/step4/04-blocked-1.png)

### Downtown stress chart — `08:00` assumed hours (`13 / 13 / 13`)

![Downtown Dubai at 08:00 showing 13 / 13 / 13, 08* stress bar, and 2715 closed indoor-ac segments note](docs/screenshots/step4/06b-chart-downtown-0800.png)

### Play Day — Golden hour (`July 15`, `17:30`, fixed canopies `136 / 125 / 131`)

![Golden hour view in Dubai Marina at 17:30 with fixed 13:00 canopies yielding 136 / 125 / 131](docs/screenshots/step4/07-golden-1730.png)

### Route tab — Downtown `d2` (`July 15`, `16:00`, Heat-sensitive)

![Route tab showing Downtown Dubai d2 in Heat-sensitive mode at 16:00 on July 15](docs/screenshots/step4/08-route-d2.png)

### Mobile (`390×844`) — Shade Gap collapsed & expanded

![Mobile 390x844 view of Shade Gap with bottom sheet collapsed](docs/screenshots/step4/11-mobile-collapsed.png)

![Mobile 390x844 view of Shade Gap with bottom sheet expanded showing 44 px targets, stress chart, exports, and Copy link](docs/screenshots/step4/12b-mobile-expanded-bottom.png)

## Run locally (PowerShell)

Requires **Node 22.12+** (tested on Node 24.12.0). Run commands individually in PowerShell 5.1:

```powershell
npm ci
npm run dev
```

Verification, audit, and build commands:

```powershell
npm run verify
npm run audit
npm run fieldcheck
npm run shadegap
npm run preview
```

Latest verification on `feat/shade-gap`:

- **Tests:** **`98/98` passed** across **`17` test files** (`npm run verify`, `13.80 s` Vitest run;
  6,400-node grid search `77.44 ms`, limit `150 ms`).
- **Combined production JS:** **`1,457,929 B`** (limit `1,600,000 B`; `142,071 B` remaining):
  - `dist/assets/index-D4BlNOu_.js`: `1,428,930 B` (`390.66 kB` gzip)
  - `dist/assets/shadeGap.worker-BFqeM9CW.js`: `28,999 B`
- **Field check:** `4/8` (`50.0%`), matching `docs/FIELD_CHECK.md`.

## Architecture and data

| Layer | Path | Notes |
|---|---|---|
| Frozen contracts | `src/types/geo.ts` | Shared types and units (metres, seconds, degrees) |
| Pure engine | `src/engine/` | Sun, shadows, exposure cache, A* router, Shade Gap reach & optimizer; zero React/DOM/MapLibre/fetch |
| Web Worker | `src/workers/` | Offloads Shade Gap reach, streaming greedy canopy placement, fixed-canopy `evaluate`, and witness lookup |
| Static datasets | `public/data/` | Pre-built offline by `scripts/extract-osm.mjs` |
| Map & look | `src/map/` | MapLibre GL JS 5.24.1, Positron paint overrides, procedural facade textures + solid roof caps, contact-AO collars, louvered canopies, sky/grain/vignette, fallbacks |
| Presentational UI | `src/ui/` | React 19.2.9 + Tailwind CSS 4.3.5 (`@theme` tokens in `src/index.css`) |
| State & hooks | `src/state/`, `src/hooks/` | Reducer, dataset loader with retry, debounced worker client, Play Day loop, `33 ms` shadow / `150 ms` route throttles |

Core formulas (see [docs/SPEC.md](docs/SPEC.md) §5):

- **Sun position:** `suncalc` 2.1.4 (returns degrees, azimuth clockwise from north).
- **Local tangent plane:** `x = (lng - lng0) · 111319.49 · cos(lat0)`, `y = (lat - lat0) · 111319.49`.
- **Shadow projection:** `L = min(h / tan(max(alt, 5°)), 500)`, `dx = -sin(az) · L`, `dy = -cos(az) · L`.
- **Edge sampling:** `n = max(1, ceil(lengthM / 6))` midpoints; `covered` and `indoor-ac` edges are never sunny.
- **Walking speed & limits:** `1.35 m/s`, `150 m` snap limit, `810 m` (10-min) Shade Gap radius, `1.6×` max route detour.

Pre-built dataset sizes (`public/data/`, extracted `2026-12-27`):

| File | Size | Buildings | Default `14 m` height share | Nodes | Edges | Cover breakdown |
|---|---:|---:|---:|---:|---:|---|
| `public/data/marina.json` | `1,426,731 B` | `1,051` | `62.23%` (`654`) | `9,891` | `10,449` | `open` 10,414 · `covered` 35 |
| `public/data/downtown.json` | `1,497,615 B` | `1,040` | `53.46%` (`556`) | `9,144` | `9,798` | `open` 6,822 · `indoor-ac` 2,722 · `covered` 254 |
| `public/data/hubs.json` | `2,713 B` | — | — | — | — | `8` verified cooling hubs |

## Honest limits

- **Buildings, not people:** Reach counts OSM building footprints whose centroids snap within `60 m`
  of the walkway graph (`507` counted / `544` not counted in Marina; `492` counted / `548` not
  counted in Downtown). It does not weight by footfall, floors, or occupancy.
- **Station centre points, not surveyed entrances:** Metro origins snap from `hubs.json` centre
  points to the nearest graph node (`15.4 m` at DMCC Metro, `18.9 m` at Sobha Realty Metro).
- **Greedy whole-edge `20–60 m` optimizer:** Evaluates one open `20–60 m` edge at a time by
  `gain / lengthM` (prevents `1–5 m` micro-segment gaming). It performs no utility, setback, or land
  ownership checks, assumes the full edge is shaded at all hours, and renders schematic `4 m`
  louvered pavilions rather than modelling canopy shadows from 3D geometry.
- **Conservative no-revisit heuristic:** With `allowRevisit: false`, combining parent-chain loop
  prevention with single-scalar `bestStreak[node]` dominance can miss valid walks that double back
  to reset exposure. Reference `allowRevisit: true` runs yield **`136 / 76 / 103`** (`+27`,
  `84.9 m` total, `31.8` per 100 m) in Marina and **`73 / 56 / 69`** (`+13`, `89.6 m`) in Downtown.
- **Sensitivity sweep (`docs/SHADE_GAP_DIAGNOSTICS.md`):** Across tested building-height
  assumptions, three canopies add **`24 to 59`** buildings in Marina (`0.5×`–`1.5×` default heights
  kept **`+24`** with identical 3 edges; removing default-height buildings shifted baseline `70 → 29`
  and gain to **`+59`**). Downtown ranged from **`+13` to `+19`**. Changing time of day or sun limit
  (`90 s` / `300 s`) replaced all 3 chosen edges in both districts (`0/3` overlap). `SHADOW_CAP_M`
  `500` vs `2000` gave identical results across every height variant at `13:00`.
- **Field check (`4/8`, `50.0%`):** Evaluated against 8 EXIF-timestamped Wikimedia Commons photos
  (Downtown `3/4`, Marina `1/4`), documented with all 4 misses in
  [docs/FIELD_CHECK.md](docs/FIELD_CHECK.md). Because **6 of 8 photos show shade**, always guessing
  `"shade"` scores **`6/8`**, above Zill's **`4/8`**—treat this as a failure-mode diagnostic, not
  validation. A local `SHADOW_CAP_M = 2000` test flipped only the Marina Mall miss (`5/8`); the
  shipped cap stays **`500 m`**.
- **Direct sun only:** Zill omits trees, awnings, skybridges, clouds, air temperature, humidity,
  heatstroke risk, CO2 savings, and mode-shift claims. Indoor opening hours are partly assumed; the
  temporary DMCC Metro rider rest area listing covers summer 2026 only.

## Prior work

Shade-aware walking tools for Dubai already exist. Prior efforts reviewed in
[docs/SPEC.md](docs/SPEC.md) §1 include **AirPath**, **walkintheshade.com**, a public **CoolWalk**
repository covering Downtown Dubai and Dubai Marina, **Dill** (a UAE hackathon project), and a 2025
journal study on shaded paths around Dubai Metro stations
(<https://www.sciencedirect.com/science/article/pii/S0198971525000900>). Zill concentrates on
browser-only Shade Gap reach, the sun-streak cap, indoor opening hours, rider hub filtering, and
reproducible diagnostics.

## Project docs

- [docs/SPEC.md](docs/SPEC.md) — Frozen specification and data contracts
- [docs/SHADE_GAP_DIAGNOSTICS.md](docs/SHADE_GAP_DIAGNOSTICS.md) — Hours counterfactual, 90 s station inspection, and sensitivity sweep
- [docs/FIELD_CHECK.md](docs/FIELD_CHECK.md) — Open street-level imagery shadow check (`4/8`, misses diagnosed)
- [docs/AI_USE.md](docs/AI_USE.md) — AI tool and owner contribution disclosure
- [docs/DEMO.md](docs/DEMO.md) — 2:30 demo script with exact engine numbers
- [HANDOVER.md](HANDOVER.md) — Phase-by-phase build and verification log

## Licences and attribution

- Application source code: **MIT Licence** ([LICENSE](LICENSE))
- `public/data/*.json` walking graphs, building footprints, and OSM-derived hub entries:
  **© OpenStreetMap contributors**, **ODbL 1.0 / DbCL 1.0** ([LICENSE-DATA.md](LICENSE-DATA.md))
- Vector tiles: **OpenFreeMap Positron © OpenMapTiles**, data from **OpenStreetMap**
- Optional satellite basemap: **© Esri, Maxar, Earthstar Geographics**
