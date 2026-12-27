# Zill

**Zill finds the walk where you spend the least unbroken time in Dubai's sun.**

Live app: **<https://zill-mocha.vercel.app>**

Browser-only walking router for **Dubai Marina** and **Downtown Dubai**. No backend, no API keys,
no accounts, and no runtime calls to routing or Overpass services.

## Why Zill exists

Summer walking in Dubai exposes Metro riders, pedestrians, and delivery riders walking the last
stretch from a parked bike to a doorway to intense direct sun. Public policy and infrastructure
reflect the scale of that risk:

- The UAE bans outdoor work in direct sun from **12:30 to 15:00** between **15 June and
  15 September**, and Dubai's RTA listed **23 temporary rider rest areas** at bus and metro
  stations for summer 2026 (including DMCC Metro):
  <https://www.rta.ae/wps/portal/rta/ae/home/news-and-media/all-news/NewsDetails/23-temporary-rest-areas-to-protect-delivery-riders-from-heat-stress>
- Dubai's RTA also maintains about **40 permanent air-conditioned rest areas** for delivery bike
  riders:
  <https://www.rta.ae/wps/portal/rta/ae/home/news-and-media/all-news/NewsDetails/the-readiness-of-40-air-conditioned-rest-areas-for-delivery-bike-riders>
- Prior academic research has studied shaded walking paths around Dubai Metro stations:
  <https://www.sciencedirect.com/science/article/pii/S0198971525000900>

Zill makes those trade-offs visible on real street geometry and building shadows—framing every
result as an **estimated direct sun** reduction, never a temperature reduction or safety guarantee.

## What Zill does

### Headline feature: the Sun-Streak Cap

Total shade time alone can still leave someone walking across a long, exposed plaza. In
**Heat-sensitive** mode, Zill tries to cap every **unbroken stretch in direct sun**—attempting
**90 s**, then **180 s**, then **300 s**, then uncapped—within **1.6×** the shortest walking
distance. The comparison card reports **Longest stretch in sun** alongside total walking time,
distance, and estimated direct sun:

- **Downtown `d4` (Opera to Dubai Mall, July 15, 12:25):** `Commuter` and `Rider on foot` both leave
  a **`518 s`** longest stretch in direct sun; **Heat-sensitive** reduces the longest stretch to
  **`283 s`** by walking **`1,040 m` → `1,410 m`**, raising estimated total direct sun from
  **`518 s` → `648 s`** (**`25% more`** direct sun).
- **Dubai Marina `m4` (July 15, 16:00):** Longest stretch is **`185 s`** on the shortest walk,
  **`185 s`** in `Commuter`, **`132 s`** in `Rider on foot`, and **`65 s`** in **Heat-sensitive**;
  distance grows **`1,240 m` → `1,895 m`** and estimated total direct sun rises from
  **`437 s` → `467 s`** (**`7% more`** direct sun).
- **Shade-routing example — Downtown `d2` (Metro to the Boulevard, July 15, 16:00):** `42 s longer
  walk`, `71% less direct sun` (`2 min 57 s` → `52 s`), longest unbroken stretch drops from
  `2 min 16 s` → **`31 s`**. `Commuter` also reaches a **`31 s`** longest stretch on `d2`, so `d2`
  demonstrates shade routing rather than a difference introduced by the cap.

### Key capabilities

- **Two districts:** Dubai Marina and Downtown Dubai (`public/data/marina.json`, `downtown.json`).
- **Fixed reference dates:** `July 15` (default, `16:00`) and `December 29`, evaluated strictly in
  Dubai time (`UTC+4`, no DST) via `dubaiDate()` so results stay identical from any viewer timezone.
- **Live time slider (`06:30`–`18:30`, 5-minute steps):** Real 3D extruded buildings, projected
  ground shadows, sun-synced directional lighting and sky, an explicit night state when the sun is
  down, and an overhead-sun notice in summer midday (`11:30`–`13:30`).
- **Three routing modes:** `Commuter`, `Rider on foot` (reveals riders-only RTA rest areas), and
  `Heat-sensitive` (applies the sun-streak cap).
- **Indoor opening hours:** Air-conditioned links (including Dubai Mall Metro Link, `10:00`–`23:00`)
  close outside opening hours.
- **Four presets per district + custom pins:** Click anywhere on the map to place A and B, or drag
  pins; `Find a cooling hub` routes to the nearest open eligible hub.
- **Collapsible full-canvas view + basemap toggle:** Collapse desktop panels via corner buttons or
  the **`h`** key; toggle between **Map** (OpenFreeMap Positron) and **Satellite** (Esri World
  Imagery).
- **Resilient fallbacks:** Blocked vector tiles fall back cleanly to a warm-paper style while
  routing and shadows keep working; blocked Esri tiles revert to `Map` without false errors; failed
  dataset fetches display a working **Try again** action.

## Screenshots

### Desktop — Downtown `d2` (`July 15`, `16:00`, Heat-sensitive)

![Desktop view of Zill showing Downtown Dubai d2 in Heat-sensitive mode at 16:00 on July 15](docs/screenshots/desktop-downtown-d2.png)

### Desktop — Collapsed golden-hour view (`July 15`, `17:30`, pressed `h`)

![Full-canvas collapsed view at golden hour 17:30 on July 15 showing long diagonal shadows](docs/screenshots/desktop-collapsed-golden-hour.png)

### Mobile (`390×844`) — Downtown `d2`

![Mobile 390x844 view of Zill with bottom sheet collapsed](docs/screenshots/mobile-downtown-d2.png)

## Run locally (PowerShell)

Requires **Node 22.12+** (tested on Node 24.12.0).

```powershell
npm ci
npm run dev
```

Verification and data/audit commands (run individually in PowerShell 5.1):

```powershell
npm run typecheck
npm run guardrails
npm test
npm run build
npm run audit
npm run fieldcheck
npm run preview
```

## Architecture and math

Everything executes deterministically inside the browser on pre-built OpenStreetMap extracts:

| Layer | Path | Notes |
|---|---|---|
| Frozen contracts | `src/types/geo.ts` | Shared interfaces and units (metres, seconds, degrees) |
| Pure shadow & routing engine | `src/engine/` | Zero React/DOM/MapLibre/fetch imports; `suncalc` 2.1.4 + `rbush` 4.0.1 |
| Static datasets | `public/data/` | Built offline by `scripts/extract-osm.mjs` |
| Map & sky rendering | `src/map/` | MapLibre GL JS 5.24.1, 3D extrusions, shadow fill, basemap & fallbacks |
| Presentational UI | `src/ui/` | React 19.2.9 + Tailwind CSS 4.3.5 (`@theme` tokens in `src/index.css`) |
| State & throttling | `src/state/`, `src/hooks/` | Reducer, dataset loader with retry, `33 ms` shadow / `150 ms` route throttles |

Core formulas (see [docs/SPEC.md](docs/SPEC.md) §5):

- **Sun position:** `suncalc` 2.1.4 (returns degrees; azimuth clockwise from north).
- **Local tangent plane:** `x = (lng - lng0) · 111319.49 · cos(lat0)`, `y = (lat - lat0) · 111319.49`.
- **Shadow projection:** `L = min(h / tan(max(alt, 5°)), 500)`, `dx = -sin(az) · L`, `dy = -cos(az) · L`.
- **Edge sampling:** `n = max(1, ceil(lengthM / 6))` midpoints; `covered` and `indoor-ac` edges are never sunny.
- **Cost and heuristic:** `irradiance = isDay ? heatScale · (0.35 + 0.65 · sin alt) : 0`, `cost = len · (1 + sunPenalty · irradiance · sunFraction) · acMult · hubMult`, admissible heuristic scaled by `acMult · hubMult` and `0.999` safety slack.
- **Walking speed:** `1.35 m/s`; snap limit `150 m`; near-hub bonus radius `40 m`; max detour `1.6×` shortest physical distance.

Pre-built dataset summary (extracted `2026-12-27`):

| File | Size | Buildings | Default `14 m` height share | Nodes | Edges | Cover breakdown |
|---|---:|---:|---:|---:|---:|---|
| `public/data/marina.json` | 1,426,731 B | 1,051 | 62.23% (654) | 9,891 | 10,449 | `open` 10,414 · `covered` 35 |
| `public/data/downtown.json` | 1,497,615 B | 1,040 | 53.46% (556) | 9,144 | 9,798 | `open` 6,822 · `indoor-ac` 2,722 · `covered` 254 |
| `public/data/hubs.json` | 2,713 B | — | — | — | — | 8 verified cooling hubs |

## Honest limits

- **Unmodelled obstructions:** Trees, shade sails, awnings, skybridges, scaffolding, clouds, and
  active construction are not represented.
- **Not a thermal comfort model:** Zill estimates direct solar exposure only—it does not model air
  temperature, humidity, radiant heat from pavement, wind, or medical heat risk.
- **Default building heights:** `62.23%` of Marina footprints and `53.46%` of Downtown footprints
  use a `14 m` fallback height because OpenStreetMap lacks a `height` or `building:levels` tag
  (three Downtown landmarks carry sourced overrides: Burj Khalifa `828 m` and two adjacent towers
  at `260 m` and `134 m`).
- **Fixed `500 m` shadow cap:** At very low winter sun angles, tall towers beyond `500 m` cast
  longer shadows than `SHADOW_CAP_M` allows (directly observed in the open-imagery check).
- **Indoor opening hours:** Partly assumed and subject to change. The temporary DMCC Metro rider
  rest area reflects RTA's summer 2026 listing; its 2027 status is unconfirmed.
- **Open street-level shadow check (`4/8`, `50.0%`):** Tested against 8 public EXIF-timestamped
  Wikimedia Commons photos (Downtown `3/4`, Marina `1/4`) with all misses kept and diagnosed in
  [docs/FIELD_CHECK.md](docs/FIELD_CHECK.md). **6 of 8 photos show shade**, so always guessing
  `"shade"` would score **`6/8`**, above Zill's **`4/8`** — this check does not validate accuracy.
  A local test with `SHADOW_CAP_M = 2000` flipped only the Marina Mall miss (`5/8`); the shipped cap
  remains `500` and the reported result remains `4/8`.

## Prior work

Shade-aware walking routing for Dubai is **not new**, and Zill does **not** claim to be the first.
Prior efforts identified during specification review ([docs/SPEC.md](docs/SPEC.md) §1) include:

- **AirPath** (app)
- **walkintheshade.com**
- A public **CoolWalk** repository covering Downtown Dubai and Dubai Marina
- **Dill**, a UAE hackathon project
- A 2025 journal study on shaded paths around Dubai Metro stations
  (<https://www.sciencedirect.com/science/article/pii/S0198971525000900>)

Zill focuses specifically on the **browser-only Sun-Streak Cap**, **indoor opening hours**,
**delivery-rider hub access filtering**, and **open, reproducible validation**.

## Project docs

- [docs/SPEC.md](docs/SPEC.md) — Frozen specification and data contracts
- [docs/FIELD_CHECK.md](docs/FIELD_CHECK.md) — Open street-level imagery shadow check (`4/8`, misses diagnosed)
- [docs/AI_USE.md](docs/AI_USE.md) — AI tool and owner contribution disclosure
- [docs/DEMO.md](docs/DEMO.md) — 2:30 demo script with measured numbers
- [HANDOVER.md](HANDOVER.md) — Phase-by-phase build and verification log

## Licences and attribution

- Application source code: **MIT Licence** ([LICENSE](LICENSE))
- `public/data/*.json` walking graphs, building footprints, and OSM-derived hub entries:
  **© OpenStreetMap contributors**, **ODbL 1.0 / DbCL 1.0** ([LICENSE-DATA.md](LICENSE-DATA.md))
- Vector tiles: **OpenFreeMap © OpenMapTiles**, data from **OpenStreetMap**
- Optional satellite basemap: **© Esri, Maxar, Earthstar Geographics**
