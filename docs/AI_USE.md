# AI Use Disclosure

This repository was built by the project owner (Sneh Dave) with AI coding, research, and auditing
assistants. **AI coding assistants wrote the application code (`src/`), extraction pipeline
(`scripts/`), tests (`src/**/__tests__/` and `tests/`), and documentation (`README.md`,
`docs/SHADE_GAP_DIAGNOSTICS.md`, `docs/FIELD_CHECK.md`, `docs/AI_USE.md`, `docs/DEMO.md`,
`HANDOVER.md`).**

## Tool breakdown

| Tool | Role |
|---|---|
| **Antigravity** | Built Phases 1–6 (extraction pipeline `scripts/extract-osm.mjs`, pure shadow/routing engine, MapLibre UI, tests, submission docs, Playwright QA), selected the 8 Wikimedia Commons photos and proposed initial sun/shade labels from thumbnails during Phase 6, executed Shade Gap **Step 3** (verification, `docs/screenshots/step2/` re-capture, and doc rewrite), and executed **Step 4 Finish** (Phase 2a rough-edge fixes, budget/worker/sweep sync, blocked & runner-up map layers, 6-hour stress chart, share links, plan exports, `docs/screenshots/step4/` Playwright QA, and doc updates). |
| **Claude** | Authored the specification (`docs/SPEC.md`, `docs/UI_BLUEPRINT.md`) and guardrails; conducted **Checkpoint A** (engine audit: cap-ladder retry gap, snap-open handling, half-open ray/wall intersection, heuristic slack constant, preset ordering) and **Checkpoint B** (submission audit: regression checks, raw audit/fieldcheck cross-check, RTA and Wen et al. 2025 citation checks, screenshot inspection); caught the **Shade Gap double-back revisit bug** (`136/76/103` → `136/70/94` with `allowRevisit: false` in `src/engine/shadeGap/reach.ts`). |
| **AI coding assistant (Shade Gap Steps 1–2.5 & Step 4 Phase 1–2a)** | Implemented **Shade Gap Step 1** (engine reach, greedy whole-edge optimizer, Web Worker, `docs/SHADE_GAP_DIAGNOSTICS.md`), **Step 2** (Shade Gap UI ledger, witness view, Positron paint overrides, time-of-day theme, Play Day), **Step 2.5** (1-decimal canopy rounding reconciliation, occlusion-minimizing witness camera angle, smooth first-paint ground plane, procedural facade textures + solid roof caps, contact-AO collars, filmic lighting, louvered canopies, subtle grain/vignette, and `Orbit` toggle), **Step 4 Phase 1** (`7599232`: exclusions, 6-hour sweep, scenario URL, plan exports, 20 new tests), and **Step 4 Phase 2a** (`13c63c5`: `1–5` budget stepper and corridor block/reset). |
| **Gemini** | Looked up Dubai Marina Mall opening hours (`dubaimarinamall.com`) and sourced tower heights (Burj Khalifa, Address Residences Dubai Opera, The Lofts). |

## Field-photo labelling

For the 8 Wikimedia Commons photographs in [docs/FIELD_CHECK.md](FIELD_CHECK.md), **both** the AI
tool and the project owner were involved: Antigravity selected the 8 photos and proposed the initial
sun/shade labels from thumbnails during Phase 6, and the project owner (Sneh Dave) opened all 8
Wikimedia Commons photo links himself to review and confirm each label. No observation was dropped
or replaced after seeing the engine's prediction.

## What was checked and by whom

### Checked and directed by the project owner (Sneh Dave)

- Directed product scope, UX/visual iterations (anywhere click-to-route, draggable pins, collapsible
  panels, sky/lighting polish, `Satellite` toggle, Shade Gap Steps 1–3, and keeping Step 2.5 at
  `a32ce92`), and approved all spec departures.
- Opened and interactively tested the running app in the browser (including the live Vercel
  deployment) for visual quality, panel layout, route contrast, and responsiveness.
- Opened all 8 Wikimedia Commons photo links in `docs/FIELD_CHECK.md` to confirm the sun/shade
  labels.
- Executed local PowerShell commands, GitHub pushes, and Vercel production deployment
  (`npx vercel --prod --yes`), and reviewed the outputs of `npm run audit`, `npm run fieldcheck`,
  `npm run shadegap`, and `npm run verify`.
- Managed independent Claude review checkpoints (Checkpoint A, Checkpoint B, and the Shade Gap
  double-back revisit audit) and approved the resulting fixes.

### Checked automatically by AI tools (not manually verified by the owner)

- **Gemini:** looked up Dubai Marina Mall opening hours (`dubaimarinamall.com`) and sourced tower
  heights (Burj Khalifa, Address Residences Dubai Opera, The Lofts).
- **Antigravity:** resolved the two RTA Google Maps redirect URLs programmatically, checked OSM
  `building:part` overlaps against cached Overpass data, queried the Wikimedia Commons API and EXIF
  metadata, ran `npm run verify` / `audit` / `fieldcheck`, cross-checked exact engine metrics
  (`136/70/94`, `94.8 m`, budget `1` `82` / `5` `106`, Marina block-#1 `136/70/96` `+2`, `17:30`
  fixed `136/125/131`, Downtown `73/55/68`, `89.6 m`, `08:00` `13/13/13`), validated URL
  clamping/reload round-trip and exported GeoJSON/CSV/HTML files, and captured/inspected screenshots
  in Playwright Chromium at `1440×900` and `390×844` (`docs/screenshots/step4/`).
- **Claude (Checkpoint A, Checkpoint B, and Shade Gap audit):** ran attack/regression tests on the
  engine, caught the double-back revisit issue (`136/76/103` → `136/70/94`), cross-checked docs
  against raw test output, verified RTA rest-area counts and the Wen et al. (2025) study via
  search, and inspected screenshots.

## No runtime AI

Zill ships **zero AI or LLM calls** at runtime. Routing, Shade Gap reach, canopy placement, shadow
geometry, solar position, and cooling-hub lookups run deterministically in the user's browser using
`suncalc`, `rbush`, a dedicated Web Worker, and pre-built static JSON files derived from
OpenStreetMap.
