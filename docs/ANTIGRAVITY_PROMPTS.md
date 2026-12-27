# Antigravity prompts

Paste one at a time, each in a new conversation. Do not start the next until the Definition of Done holds.
Dates are targets: commit when the work really passes, with real timestamps.

Before Phase 1: copy this kit into an empty folder `zill`, then
```powershell
git init
git add -A
git commit -m "docs: add specification and agent rules"
```
Also today: in the hackathon Discord, confirm the deadline, the rubric, video length, the AI-disclosure
rule and that only work from 26 Dec counts. The public site still says the time is TBA.

---
## Phase 1: scaffold and shadow geometry (Sun 27 Dec) · Owner: Antigravity
```
Read AGENTS.md, docs/SPEC.md §4–6 and the skill spatial-shadow-engine (§1–5 and its reference file).
Create: package.json (scripts exactly as AGENTS.md), tsconfig.json, vite.config.ts, index.html,
.gitignore, .gitattributes, LICENSE (MIT), LICENSE-DATA.md, README.md (stub), HANDOVER.md, src/main.tsx,
src/App.tsx (only the text "Zill"), src/index.css (tokens from maplibre-cartographic-ui),
src/engine/{constants,time,solar,projection,shadow}.ts and their tests.
Install the pinned versions with npm install -E. Do not edit scripts/check-guardrails.mjs, docs/SPEC.md or
src/types/geo.ts. Include getDaylight(season, center) in solar.ts.
Run the solar worked checks against real suncalc output. If any disagrees by more than 3 m, stop and show
me the numbers; do not adjust the test to pass.
Finish with the verify and handover skills. Then stop.
```
**Done when:** `npm run verify` exits 0; `npm run dev` shows "Zill" with a clean console; solar, convex
and U-shape tests pass.
**Commits:** `chore: scaffold Vite, TypeScript and guardrails` then
`feat(engine): add Dubai sun position and building shadow geometry`

---
## Phase 2: real data (Mon 28 Dec) · Owner: Antigravity, plus your checks
```
Read AGENTS.md, the skill osm-data-pipeline, docs/SPEC.md §7–9.
Create scripts/extract-osm.mjs, src/data/{zones,presets,loadZone}.ts, src/engine/snap.ts,
tests/data.test.ts (graph, index and snapping assertions; path assertions come in Phase 3).
Run npm run data. Report, per zone: counts, file size, default-height share, the 15 largest default-height
footprints, and each preset's snap distance. List the candidate Metro Link way ids with their tags.
Do not guess heights, way ids, hub coordinates or hours: list what I must check. Then stop.
```
**Your checks (about 1 hour):** confirm Metro Link way ids into `cover-overrides.json`; add sourced
heights for tall towers; verify hub pins and set `verified` and `checkedOn`; fix preset entrances. Then
ask Antigravity to rerun `npm run data` and finish with verify and handover.
**Done when:** both files ≤ 1,500,000 bytes; downtown has an indoor-ac edge; every preset snaps within
120 m; `npm run verify` exits 0.
**Commit:** `data: add Marina and Downtown walking graphs and buildings`

---
## Phase 3: router (Tue 29 Dec) · Owner: Antigravity, then Claude checkpoint A
```
Read AGENTS.md, the skill spatial-shadow-engine (all), docs/SPEC.md §5 and §10.
Create src/engine/{spatialIndex,exposure,runtime,search,compare,hours,shadowLayer}.ts and tests,
tests/presetAudit.test.ts, and add the path assertions to tests/data.test.ts.
Port references/engine-core.ts without changing its logic. Implement every test in §9.
The audit prints, per preset, mode and time (summer 09:00, 12:25, 16:00; winter 16:00): length, sun
seconds, longest stretch, cap used, reduction, and computation ms.
Run npm run audit and paste the table. Do not change weights to improve it. Finish with verify, handover.
```
**Done when:** `npm run verify` and `npm run audit` exit 0; search tests pass; real timing recorded.
**Commits:** `feat(engine): add sampled exposure and capped A* router` then
`test(engine): audit presets on real data`

**Field check, same day (20 minutes, stay in shade, take water):** photograph the ground at 6 public spots,
note Dubai time and lat/lng. Save to `tests/fixtures/field-observations.json` as
`[{ "iso": "2026-12-29T15:30:00+04:00", "lat": 0, "lng": 0, "observed": "sun" }]`.

**Claude checkpoint A.** Send `src/engine/*`, the tests, the audit table and HANDOVER.md with:
```
Review this against docs/SPEC.md. Try to break the router, the shadow test and the hours logic.
List defects by severity with a failing test for each. Say which presets to replace.
```

---
## Phase 4: map and time (Wed 30 Dec) · Owner: Antigravity
```
Read AGENTS.md, the skill maplibre-cartographic-ui, docs/UI_BLUEPRINT.md §1–4.
Create src/map/{MapView.tsx,layers.ts,geojson.ts,style.ts}, src/state/appState.ts,
src/hooks/{useZoneData.ts,useRouting.ts}, src/ui/{copy,format}.ts,
src/ui/{TimeBar,SunSlider,SeasonToggle,ZoneSwitch,Banner}.tsx and wire App.tsx.
Show buildings, shadows, both routes for preset m1, the AC stripe and attribution. Handle loading, data
error with retry, tiles failure and night. Check in the browser at 1440×900: drag the slider and confirm
shadows point west in the July morning and east in the July afternoon. Verify, handover, stop.
```
**Done when:** `npm run verify` exits 0; no console errors; blocking the tile host still shows routes;
dragging does not stutter.
**Commit:** `feat(map): render 3D shadows and live routes with time slider`

---
## Phase 5: panels and mobile (Thu 31 Dec) · Owner: Antigravity
```
Read AGENTS.md, docs/UI_BLUEPRINT.md (all), docs/SPEC.md §10.
Create src/ui/{ControlPanel,PresetPills,ModeSelector,HubButton,MethodLink,ComparisonCard,ExposureBar,
RouteTable,Legend,MethodSheet,BottomSheet,TopBar}.tsx, hub pins and popups, preset selection, three modes, click-to-pick,
"Find a cooling hub" and the mobile layout. Use copy exactly. Add no control that is not in the blueprint.
Check every button in the browser at 1440×900 and 390×844 and attach screenshots. Add
tests/fieldCheck.test.ts, which prints predicted vs observed for the fixtures. Verify, handover, stop.
```
**Done when:** all 8 presets and every control work at both sizes; no horizontal scroll; keyboard reaches
everything; `npm run fieldcheck` prints a table.
**Commits:** `feat(ui): add comparison card, presets, modes and cooling hubs` then
`feat(ui): add mobile bottom sheet`

Deploy to Vercel today at the latest.

---
## Phase 6: harden and tell it (Fri 1 Jan) · Owner: Antigravity, then Claude checkpoint B
```
Read AGENTS.md, the skill hackathon-qa-gate, docs/SPEC.md §1–3 and §11.
Run the whole gate on the preview and then on the Vercel URL. Fix defects only; add no features.
Write README.md (problem with cited sources, what it does, screenshots, run steps in PowerShell, how it
works, limits, prior work from SPEC §1, data licences), docs/AI_USE.md (which tools did what, and what I
checked myself; ask me for that part), docs/FIELD_CHECK.md (from my observations, including misses) and
docs/DEMO.md (SPEC §11 filled with audit numbers). Invent nothing. Verify, handover.
```
**Done when:** the gate passes item by item; the Vercel URL works in a private window.
**Commits:** `fix: resolve QA gate findings` then `docs: add README, AI disclosure and field check`

**Claude checkpoint B.** Send the live URL, screenshots, README, HANDOVER.md and your video script:
```
Judge this out of 25 against the rubric, harshly. List what would cost each point and the cheapest fix.
Check every claim in the README and script against the code and sources.
```

---
## Sat 2 Jan: submit
Record the video in the morning. Submit by **21:00 Dubai time**, seven hours before the 04:00 Jan 3
deadline. Make sure you can explain the shade test, the streak cap and one bug you fixed, in your own words.
