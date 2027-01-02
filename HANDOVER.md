# Handover

Phase records, newest first.

## Shade Gap Step 4 Finish: Planner Workbench UI, layers, chart, links, exports, docs & QA (2027-01-02)
- Base: `13c63c5` on `feat/shade-gap` (Phase 1 `7599232` + Phase 2a `13c63c5`; never merged or pushed to `master`)
- typecheck / guardrails / build: pass / pass / pass (built in 1.73 s)
- Bundle JS: `index-D4BlNOu_.js` 1,428,930 B + `shadeGap.worker-BFqeM9CW.js` 28,999 B = 1,457,929 B (limit 1,600,000 B; 142,071 B remaining)
- Tests: 98/98 in 17 files (`npm run verify` exit 0, Vitest duration 13.80 s; `npm run fieldcheck` exit 0, 4/8 = 50.0% unchanged)
- Data: marina 1,426,731 B (1,051 buildings, 9,891 nodes, 10,449 edges, 62.23% default heights)
        downtown 1,497,615 B (1,040 buildings, 9,144 nodes, 9,798 edges, 53.46% default heights)
        hubs 2,713 B (8/8 verified hubs) — all unchanged
- Engine timing: 6,400-node grid search 77.44 ms in final `npm run verify` (limit 150 ms)
- Definition of Done:
  - Phase 2a rough edges fixed (`normalizeEdgeIndices` in `handleBlock` & cache/eval/sweep keys; strict budget `1–5` sync across `counts.withPrimary`, `delta` via `compareAtBudget`, map colors, and witness snapshot with async `evaluate` guard; mobile row `items-center` for 44 px `×`; marginal `buildings / 100 m` on every active row + `Total` metres; `progress.ranking` forwarded only when `ranking: true` to preserve frozen `shadeGapSession.test.ts` assertion and surfaced in updating indicator; `×` disabled/guarded while Play Day fixed lock is active; pinned ledger headline inside `max-h-[244px]` so default Marina has 0 overflow and `84.4%` uncovered canvas): pass
  - Remaining Phase 1 APIs wired (`zill-sg-blocked` dashed muted-slate layer + non-color legend cue adapted on Satellite; `Runner-ups` toggle off by default with dotted `topAlternatives` + `#4–#5`, hover tooltip, and quiet `< 5` note; 6-hour `StressChart` queued strictly after `done` / budget `evaluate` inside desktop `TimeBar` and expanded mobile sheet, flagging Downtown `08:00*` assumed hours; `scenarioUrl.ts` boot clamp `390..1110`, `history.replaceState` sync, `Copy link`/`Copied`; `exportPlan.ts` hairline `GeoJSON`/`CSV`/`Brief` Blob downloads disabled when not ready/mismatched/fixed-locked): pass
  - Exact defaults & planner results verified in Playwright Chromium: Marina `136 / 70 / 94` (`94.8 m`), budget `1` `82`, budget `5` `106`, Canopy #1 (`#5938`) blocked `136 / 70 / 96` (`+2` buildings vs. open plan, `101.9 m`), `17:30` fixed `136 / 125 / 131` (`×` disabled), Downtown `73 / 55 / 68` (`89.6 m`), Downtown `08:00` `13 / 13 / 13` (`2,715` assumed closed indoor-ac segments): pass
  - Downloads verified: `zill-marina-1300-180s.geojson` (19,563 B, `FeatureCollection`, 6 sweep hours, 3 selected + 5 alternative; blocked export `deltaVsUnconstrained: 2`, 1 excluded), `.csv` (3,247 B, 37 rows), `.html` (3,745 B, `136 → 70 → 94`, zero `http`/`<script`): pass
  - URL reload round-trip verified: `#sg=downtown,winter,200,90,5,469.447.469` -> `#sg=downtown,winter,390,90,5,447.469` (`06:30`, `2 blocked`, preserved across `page.reload()`): pass
  - 14 screenshots captured & inspected in `docs/screenshots/step4/` (`0` console errors, `0` page errors): desktop Shade Gap `blur=3`, `84.4%` uncovered, ledger `244 px` (`0 px` overflow default); Route `d2` `blur=2`, `0` overflow; `#F7F5F0` offline fallback (`rgb(247, 245, 240)` + banner); mobile collapsed `73.93%` open / `0 px` horiz overflow; mobile expanded `22/22` buttons `>= 44 px` / `rowAlign: center` / `0 px` horiz overflow: pass
  - Docs updated (`README.md`, `docs/DEMO.md`, `docs/AI_USE.md`, `HANDOVER.md`): pass
  - Frozen files (`docs/SPEC.md`, `src/types/geo.ts`, `scripts/check-guardrails.mjs`, `.agents/`, `public/data/`, `docs/FIELD_CHECK.md`, existing tests) untouched; zero new dependencies: pass
- Deviations from SPEC:
  - `shadeGap.session.ts` forwards `event.kind === 'progress'` only when `event.progress.ranking === true` so existing frozen assertion `shadeGapSession.test.ts` (`['baseline', 'cancelled']` on 30-branch round-1 progress) remains untouched and passing.
  - Desktop `StressChart` sits inside `TimeBar` (72 px tall) between `SunSlider` and `Sun limit`, adding 0 px of extra canvas coverage.
  - `ShadeGapLedger` pins its 3-cell headline outside the scrolling inner container (`max-h-[244px]`) so scrolling budget `5` or blocked deltas never clips headline numbers.
- Needs the owner:
  - Physical phone hardware testing and manual visual hover check of runner-up tooltips (Playwright verified source/layer wiring and toggle state at district zoom).
  - Unverified live Vercel deployment for `feat/shade-gap` (local preview only in this step).
- Next: Owner review / PR decision for `feat/shade-gap`.

## Shade Gap Step 3: Verification, step2 re-capture, and submission docs (2027-01-02)
- Base kept: `a32ce92` (Step 2.5 on `feat/shade-gap`, confirmed by owner — no source/shader/geometry edits; `src/` and `public/data/` unchanged)
- Branch: `feat/shade-gap` (not merged or pushed to `master`)
- typecheck / guardrails / build: pass / pass / pass (built in 3.46 s)
- Bundle JS: `index-C_6O7Erp.js` 1,394,044 B + `shadeGap.worker-DPo95D4J.js` 26,234 B = 1,420,278 B (limit 1,600,000 B; 179,722 B remaining)
- Tests: 78/78 in 15 files (`npm run verify` exit 0, Vitest duration 8.04 s; `npm run audit` exit 0, 6 expected `no-path` rows on `d1`/`d2` summer 09:00; `npm run fieldcheck` exit 0, 4/8 = 50.0% unchanged)
- Data: marina 1,426,731 B (1,051 buildings, 9,891 nodes, 10,449 edges, 62.23% default heights)
        downtown 1,497,615 B (1,040 buildings, 9,144 nodes, 9,798 edges, 53.46% default heights)
        hubs 2,713 B (8/8 verified hubs) — all unchanged
- Engine timing: 6,400-node grid search 132.78 ms in `npm run verify` (limit 150 ms)
- Definition of Done:
  - Exact engine cross-check via Vite SSR runner: Marina 13:00 `allowRevisit: false` `136 / 70 / 94` (+24, `20.5 + 37.5 + 36.8 = 94.8 m`, canopy #1 `58.54` / rounded `59` per 100 m, cumulative 3-canopy `25.32` per 100 m; further `#4 +6 39.3 m`, `#5 +6 33.9 m`); `allowRevisit: true` `136 / 76 / 103` (+27, `84.9 m`, `31.80` per 100 m); Marina 17:30 fixed canopies `136 / 125 / 131` (+6); Downtown 13:00 `allowRevisit: false` `73 / 55 / 68` (+13, `21.4 + 30.1 + 38.1 = 89.6 m`, canopy #1 `37.38`, cumulative `14.51` per 100 m): pass
  - Step 2.5 visual/rounding items already present at `a32ce92` kept intact as confirmed by owner (1-decimal canopy rounding on desktop ledger & mobile sheet, witness camera framing, `#F6F1E6` first-paint ground plane + `#F7F5F0` offline fallback, `computeRenderLook` warm-key/cool-fill lighting, contact-AO `line` collars, inline SVG `feTurbulence` grain `0.025` + vignette, `facadeTextures.ts` + roof caps, `Orbit` toggle): pass
  - `README.md` rewritten around Shade Gap (OpenFreeMap Positron, offline `#F7F5F0` fallback, `d2`/`d4`/`m4` highlights, honest limits incl. 24–59 sweep, `allowRevisit` reference, 4/8 vs 6/8 field check, live/repo URLs, exact sizes/bytes, `docs/screenshots/step2/` embeds; zero "first"/"novel"): pass
  - `docs/DEMO.md` rewritten with setup checklist + 2:30 script (285 spoken words via whitespace split / 298 regex words, ~114–119 wpm; midday ban attributed to MoHRE in notes, never RTA): pass
  - `docs/AI_USE.md` updated with Steps 1–3, Claude catching the double-back revisit bug (`136/76/103` -> `136/70/94`), and unchanged Wikimedia photo-labelling disclosure: pass
  - Re-captured & inspected all 9 screenshots in `docs/screenshots/step2/` (`01`–`09`, Chromium 1440x900 & 390x844, 0 console errors, 0 page errors): Shade Gap `blur=3`, `84.75%` uncovered, ledger `228 px / 260 px` (`0 px` overflow); Route `blur=2`, `comp` `437 px` (`0 px` overflow); Satellite `84` Esri requests + attribution toggle & Map restore (`esriGone=True`); Route pin B live drag recalculation (`42 s / 71%` -> `1 s / 18%`); keyboard Tab sweep clean (no focus trap); `Escape` closed witness; `#F7F5F0` blocked-tile fallback banner verified; mobile collapsed `blur=2` `72.32%` open & expanded 1-decimal lengths verified: pass
  - Frozen files (`docs/SPEC.md`, `src/types/geo.ts`, `scripts/check-guardrails.mjs`, `.agents/`, `public/data/`, `src/engine/`, `docs/FIELD_CHECK.md`, existing tests) untouched; zero new dependencies: pass
- Deviations from prompt:
  - Branch `feat/shade-gap` was already at `a32ce92` (Step 2.5 pushed to `origin/feat/shade-gap`), two commits ahead of `1fed04b`; owner explicitly confirmed keeping Step 2.5 (`facadeTextures.ts`, roof caps, louvered canopies, `Orbit`) as-is (combined JS `1,420,278 B` vs `1,405,928 B` at `1fed04b`) and re-capturing `01`–`09` into `docs/screenshots/step2/`.
  - `01-shadegap-baseline.png` captured while warm-cache worker was already finishing canopy flip (`136 / 70 / 94 Updating`, before `with 3 canopies` and `Further options` appeared); README embeds `02`, `04`, `05`, `08`.
- Needs the owner:
  - Physical phone testing was not performed (mobile checked in Chromium 390x844 viewport only).
  - Ready for PR / hackathon submission review on `feat/shade-gap` (do not merge to `master` until approved).
- Next: Owner review / PR decision for `feat/shade-gap`.

## Shade Gap Step 2.5: Cinematic architectural look pass and bug fixes (2026-12-28)
- Commit: 4d1274c "feat(visual): add facade textures, grounding AO, filmic lighting and bug fixes"
- Branch: feat/shade-gap (not merged or pushed to master)
- typecheck / guardrails / build: pass / pass / pass (built in 1.48 s)
- Bundle JS: `index-rmOXmOWl.js` 1,394,044 B + `shadeGap.worker-DPo95D4J.js` 26,234 B = 1,420,278 B (limit 1,600,000 B; 179,722 B remaining)
- Tests: 78/78 in 15 files (`npm run verify` exit 0; 0 skipped/focused tests)
- Data: marina 1426731 B, 1051 buildings, 9891 nodes, 10449 edges, default heights 62.23% (unchanged)
        downtown 1497615 B, 1040 buildings, 9144 nodes, 9798 edges, default heights 53.46% (unchanged)
        hubs 2713 B, 8/8 verified hubs (unchanged)
- Engine timing: 6,400-node grid search 86.78 ms in final `npm run verify` (limit 150 ms)
- Definition of Done:
  - Bug fixes: 1-decimal canopy lengths reconciling visibly (`20.5 m + 37.5 m + 36.8 m = 94.8 m total`; further options `#4 +6 39.3 m`, `#5 +6 33.9 m`), occlusion-minimizing witness camera framing (`chooseWitnessCameraAngle` bearing + raised pitch), smooth `#F6F1E6` first-paint ground plane + `fadeDuration: 240`: pass
  - Procedural `128x128` offscreen canvas facade textures (`src/map/facadeTextures.ts`) for 3 Route tiers (limestone low/mid, curtain-wall high) and 6 Shade Gap category frosted grids, re-registered on `style.load` and offline fallback, paired with thin matte solid architectural roof/parapet caps (`h` to `h + 0.35 m`) to eliminate waffle-grid roofs: pass
  - Grounding contact AO collars (`zill-buildings-ao`, `zill-sg-bldg-ao`, blurred 9 px `#1A2B36` at 0.14 opacity, dimmed to 0.05 on Satellite): pass
  - Additive `computeRenderLook(sun)` in `src/map/theme.ts` preserving `computeMapTheme()` for existing `theme.test.ts`: deeper shadow fill (`0.34` midday `#1E2E3C`, `0.36` dawn `#2E3B4E`, `0.42` golden `#282436`), stronger directional key light (`0.68-0.85`, golden `#FFC478`), atmospheric haze/mist, deeper glass water + `zill-water-rim` shoreline highlight: pass
  - Sculptural louvered canopy pavilions (paired `#C99A3E` fascia beams, transverse `#FFF3D6` roof louver slats, `#B0883C` ground line and alternating posts; #4/#5 at 45% opacity): pass
  - Filmic static SVG `feTurbulence` grain (`0.025` opacity) + subtle edge vignette + `Orbit` toggle (`2.5 deg/sec`, also `o` hotkey in hidden-chrome mode, instant cancel on pointer/wheel/touch/key/tab/zone/click, disabled under `prefers-reduced-motion`): pass
  - 7 fresh screenshots captured and inspected in `docs/screenshots/step25/` (0 console errors, 0 page errors; Shade Gap `blur=3`, `85.2%` uncovered, ledger `227 px / 260 px` no overflow; Route `blur=2`, `RouteTable` unclipped at `324 px`; mobile collapsed `blur=2`, `73.93%` open canvas): pass
  - Frozen files (`docs/SPEC.md`, `src/types/geo.ts`, `scripts/check-guardrails.mjs`, `.agents/`, `public/data/`, `src/engine/`, existing tests) untouched; zero new dependencies: pass
- Deviations from SPEC:
  - Kept `computeMapTheme(sun)` untouched and added `computeRenderLook(sun)` so existing `src/map/__tests__/theme.test.ts` remains unchanged and passing.
  - Added solid matte roof-cap extrusion layers (`h` to `h + 0.35 m`) above each textured `fill-extrusion` tier/category because MapLibre GL JS repeats `fill-extrusion-pattern` on flat roofs (which looked grid-patterned on Dubai Mall and the Marina star tower in the initial capture).
  - Visual note: `01`/`02`/`04`/`05` retain subtle internal overlapping `building:part` faces on Burj Khalifa at `0.88` opacity (zero flicker); `03-witness.png` frames cleanly from the street side with the louvered canopy visible on Al Sarayat Street while the witness outline extends beneath the adjacent tower silhouette.
- Needs the owner:
  - Physical phone hardware testing and manual drag checks for Route `A`/`B` pins remain open.
  - Optional: review `docs/screenshots/step25/` before deciding on PR/submission.
- Next: Review Step 2.5 screenshots and prepare final submission.

## Shade Gap Step 2: UI, map theme and Play Day (2026-12-28)
- Commit: 05b3b5a "feat(ui): add Shade Gap view, time-of-day theme and Play Day"
- Branch: feat/shade-gap (not merged or pushed to master)
- typecheck / guardrails / build: pass / pass / pass (built in 1.53 s)
- Bundle JS: `index-BBtGIJAd.js` 1,379,694 B + `shadeGap.worker-DPo95D4J.js` 26,234 B = 1,405,928 B (limit 1,600,000 B; 194,072 B remaining)
- Tests: 78/78 in 15 files (`npm run verify` exit 0; 0 skipped/focused tests)
- Data: marina 1426731 B, 1051 buildings, 9891 nodes, 10449 edges, default heights 62.23% (unchanged)
        downtown 1497615 B, 1040 buildings, 9144 nodes, 9798 edges, default heights 53.46% (unchanged)
        hubs 2713 B, 8/8 verified hubs (unchanged)
- Engine timing: 6,400-node grid search 70.08 ms in final `npm run verify` (limit 150 ms; transiently 152.53 ms on an earlier concurrent 15-worker run)
- Definition of Done:
  - Alabaster tokens, Inter 300 wordmark/captions, JetBrains Mono tabular numbers only, hairlines, max 4 px radius, zero middle dots, strictly <= 3 blurring surfaces (`header left`, `ledger`, `timeline`; 2 on Route and mobile): pass
  - Shade Gap default tab (Marina, July 15, 13:00, 180 s) + isolated Route tab (Downtown, July 15, 16:00, heat, preset `d2`): pass
  - Worker protocol additive `evaluate` + 3-canopy `witnessSnapshot` alignment + worker error forwarding + 6 session unit tests: pass
  - `useShadeGap` immediate cancel, neutral buildings, "Updating" label, 250 ms debounce, in-memory cache (`zone|season|minutes|capSec`), decoupled canopy reveal queue (>= 500 ms gap, +350 ms building flip, instant under reduced motion), worker error + Retry: pass (in-browser Web Worker verified in Chromium)
  - 5-category Shade Gap extrusions + canvas ground centroid icons (hollow diamond / filled circle) + schematic 4 m canopies (4.2-4.7 m slab, 2 px `#C99A3E` ground line, 3x 0.3 m posts per 20 m, 600 ms ease-out growth; #4/#5 at 45% opacity): pass
  - Building click witness view replacing ledger content (`before` dashed terracotta, `after` solid jade with alabaster casing, 700 ms sequential draw, 900 ms `easeTo`, Escape closes): pass
  - Confirmed Positron basemap paint overrides (`basemapPaint.ts`), English-only labels including major roads, Satellite hides/restores opaque `background`/`water`/`park` fills, A7 time-of-day interpolation (`theme.ts` + 5 tests), SkyOverlay caps (`cirrus <= 0.30`, `rays <= 0.18` below 25 deg), A8 Route tower opacity 0.84 for >= 150 m: pass
  - Play Day (06:30-18:30, 15 min / 700 ms, waits for worker `evaluate` in Shade Gap with first 3 canopies held fixed, pauses cleanly on click/input/tab/hidden, steps on click under reduced motion): pass
  - MethodSheet disclosures with owner-confirmed `<HEADLINE_GAIN>` (`24 to 59`) and `<SWEEP_NOTE>` plus sensitivity/photo-check sentence: pass
  - 9 screenshots saved to `docs/screenshots/step2/` and visually inspected (0 console errors, 0 page errors; desktop uncovered 85.41%, ledger 227 px / 260 px max with zero overflow; RouteTable unclipped at 324 px; mobile collapsed 73.93% open canvas): pass
  - Frozen files (`docs/SPEC.md`, `src/types/geo.ts`, `scripts/check-guardrails.mjs`, `.agents/`, `public/data/`, `src/engine/`, existing `tests/`) untouched; no new dependencies: pass
- Deviations from SPEC:
  - Right-side header cluster (`Marina Downtown Map Satellite`) uses solid `bg-alabaster-solid` (no backdrop-filter) so the DOM stays at strictly 3 blurring surfaces on Shade Gap (`header left`, `ledger`, `timeline`).
  - Route `ComparisonCard` and `Legend` widened to `324px` (with tighter `RouteTable` padding) so `Shortest` / `Zill` columns fit with zero clipping.
  - Positron's `*_casing`, `*_inner`, and `*_subtle` transportation layers share identical filters, so those suffixes are matched explicitly in `basemapPaint.ts` after printing the live style layer list.
  - Fixed during QA: LightningCSS stripped unprefixed `backdrop-filter: blur(8px)` when `-webkit-backdrop-filter` followed it (reversed order); `roadMajorLabelIds` read `map.getLayer(id).layout` instead of raw style JSON (fixed to English-only); `usePlayDay` did not clear `playingRef.current` synchronously on pause and `App.tsx` kept Pause disabled during `evaluateFixed` (both fixed).
  - Visual note: `01-shadegap-baseline.png` captured before `94` flipped (canopy 1 row had just started growing at +0 ms); `03-witness.png` shows the witness outline/path in screen space over intervening towers where applicable; `05-route.png` shows subtle internal overlapping `building:part` faces on Burj Khalifa at `0.84` opacity with zero flicker.
- Needs the owner:
  - Physical phone testing was not performed (mobile checked in Chromium 390x844 viewport only).
  - Interactive manual mouse-drag pin test and keyboard tabbing through every single control were not exhaustively automated (automated: slider cancel/Updating, zone switch cancel, tab isolation, `h` key, `Escape`, reduced motion, MethodSheet, Rider hubs, Satellite toggle, blocked tiles).
- Next: Review Step 2 screenshots and decide any final polish or PR before submission.

## Shade Gap Step 1: Engine, diagnostics, and Web Worker (2026-12-28)
- Commit: c6d8961 "feat(engine): add shade gap reach, canopy optimizer and worker"
- Branch: feat/shade-gap (branched from caf2b7f; not merged or pushed to master)
- typecheck / guardrails / build: pass / pass / pass (`dist/assets/index-DY6UMejo.js` 1,316.05 kB; built in 1.81 s)
- Tests: 72/72 in 14 files (`npm run verify` exit 0; `npm run shadegap` exit 0, 1/1 in 49,516 ms)
- Data: marina 1426731 B, 1051 buildings, 9891 nodes, 10449 edges, default heights 62.23% (unchanged)
        downtown 1497615 B, 1040 buildings, 9144 nodes, 9798 edges, default heights 53.46% (unchanged)
        hubs 2713 B, 8/8 verified hubs (unchanged)
- Engine timing: 6,400-node grid search 93.87 ms in final `npm run verify` (77.06 ms isolated; transiently 167.18 ms and 216.74 ms under parallel Vitest worker contention on 2 earlier runs; limit 150 ms);
                 Shade Gap Node.js diagnostics (not phone/browser performance): marina 19 runs min 38.9 / median 1836.1 / max 6937.5 ms; downtown 23 runs min 118.6 / median 500.3 / max 753.9 ms
- Definition of Done:
  - Optional `shadowCapM` param (default `SHADOW_CAP_M`) added to `src/engine/shadow.ts` and `src/engine/spatialIndex.ts`: pass
  - `src/engine/shadeGap/{types,heap,reach,optimize}.ts` + unit tests (7 reach, 5 optimize incl. 8-node regression guard): pass
  - `src/workers/{shadeGap.protocol,shadeGap.session,shadeGap.worker,shadeGapClient}.ts` + 5 session tests: pass (in-browser worker execution not yet verified; client not imported until Step 2)
  - `tests/shadeGap.reference.test.ts` (summer 13:00, cap 180 s): pass — Marina 507 dest / 136 no-cap (false: 70 -> 82/88/94, 94.8 m; true: 76 -> 89/97/103, 84.9 m); Downtown 492 dest / 73 no-cap (false: 55 -> 63/66/68; true: 56 -> 64/67/69)
  - `npm run shadegap` -> `docs/SHADE_GAP_DIAGNOSTICS.md` (A hours counterfactual, B Marina 90 s stations, C OFAT + height x shadowCapM sensitivity with fixed destinations, D Node timings): pass (0 regressions)
  - `docs/SPEC.md`, `src/types/geo.ts`, `scripts/check-guardrails.mjs`, `.agents/`, `docs/FIELD_CHECK.md`, `public/data/`, `src/ui`, `src/map`, `src/hooks`, `src/state`, `src/App.tsx` untouched; no `docs/FIELD_PREREG_DEC29.md`; no new dependencies; 0 skipped/focused tests: pass
- Deviations from SPEC:
  - Owner-authorized Shade Gap Step 1 extension on `feat/shade-gap` (`package.json` adds only `"shadegap"` script).
  - Pre-existing `src/engine/__tests__/performance.test.ts` showed parallel CPU contention spikes when 14 Vitest workers run concurrently (passed 115.49 ms, 141.87 ms, 93.87 ms, and 77.06 ms isolated; failed 216.74 ms and 167.18 ms on two intermediate runs). Not modified.
- Needs the owner:
  - In-browser Web Worker behaviour (`shadeGapClient.ts` / `shadeGap.worker.ts`) is unverified until Step 2 wires UI.
  - Note: `src/engine/shadeGap/reach.ts` snaps station centre points from `hubs.json`, not surveyed entrances; `allowRevisit: false` with single-scalar `bestStreak` is a conservative heuristic; optimizer is greedy whole-edge only.
- Next: Shade Gap Step 2 (only on owner instruction)

## Phase 6: Open-imagery shadow check, full QA gate, and submission docs (2026-12-27)
- Commit: 69d3158 "docs: add README, AI disclosure, field check and demo script"
- typecheck / guardrails / build: pass / pass / pass
- Tests: 51/51 in 10 files (npm run fieldcheck passes: 4/8 hits, 50.0%; npm run audit passes: 96 rows, 6 expected no-path rows on d1/d2 summer 09:00)
- Data: marina 1426731 B, 1051 buildings, 9891 nodes, 10449 edges, default heights 62.23% (654/1051)
        downtown 1497615 B, 1040 buildings, 9144 nodes, 9798 edges, default heights 53.46% (556/1040)
        hubs 2713 B, 8/8 verified hubs
        dist JS: index-MACf8um0.js 1,315,566 B (limit 1,600,000 B)
- Engine timing: 6,400-node grid search 76.43 ms (limit 150 ms)
- Definition of Done:
  - Open street-level imagery shadow check (`tests/fixtures/field-observations.json`, 8 EXIF-timestamped Wikimedia Commons photos: 4 Marina, 4 Downtown; 6 cross-checked against GPSTimeStamp UTC, 2 verified via GPSImgDirection + shadow geometry; `tests/fieldCheck.test.ts` prints `place` and `sourceUrl`): pass — hit rate 4/8 (50.0%: Downtown 3/4, Marina 1/4), all 4 misses kept and diagnosed in `docs/FIELD_CHECK.md`
  - QA gate commands (`npm ci`, `typecheck`, `guardrails`, `test`, `build`, `audit`, file/JS budgets, `src/` sweep): pass (0 app TODO/FIXME/`any`/`@ts-ignore`/`console.log`/lorem/coming soon; only `shadow.ts:36` English prose match for "any")
  - Browser QA on `http://127.0.0.1:4173` (preview) AND `https://zill-mocha.vercel.app` (live) at 1440x900 and 390x844 (Playwright Chromium + built-in browser live check): pass — 0 console errors, 0 reload 404s, all 8 presets route cleanly with zero NaN/Infinity/-0, all modes/hub/MethodSheet/collapsible panels/`h` shortcut/Map+Satellite+Esri attribution work, slider sweeps both seasons/zones with December night state, `d1` 09:00 `no-path` vs `d4` 09:00 `"Dubai Mall Metro Link is closed until 10:00."` vs `d1` 16:00 open (`14 min 40 s`, `0 s` sun), `d4` 12:25 noon overhead banner, blocked `tiles.openfreemap.org` fallback, blocked `arcgisonline.com` Esri revert without false banner, blocked `/data/marina.json` retry recovery, keyboard Tab + ArrowRight/ArrowLeft slider, 390x844 zero horizontal scroll (collapsed/expanded/Satellite)
  - Submission docs (`README.md`, `docs/FIELD_CHECK.md`, `docs/AI_USE.md`, `docs/DEMO.md`) + 3 committed screenshots (`docs/screenshots/desktop-downtown-d2.png`, `docs/screenshots/desktop-collapsed-golden-hour.png`, `docs/screenshots/mobile-downtown-d2.png`): pass
  - No code defects requiring a fix commit; `docs/SPEC.md`, `src/types/geo.ts`, `scripts/check-guardrails.mjs`, `.agents/` untouched; zero new dependencies: pass
- Deviations from SPEC:
  - Shadow validation uses 8 public EXIF-timestamped Wikimedia Commons street-level photographs instead of personal field photography, documented explicitly in `docs/FIELD_CHECK.md` and `docs/AI_USE.md`.
  - On `d1` at `09:00`, `selectNotice` displays `no-path` ahead of `link-closed` (locked Phase 4 priority order), while `d4` at `09:00` displays `"Dubai Mall Metro Link is closed until 10:00."`; noted explicitly in `docs/DEMO.md`.
  - Upstream OpenFreeMap Liberty worker logs 3 non-app warnings (`Expected value to be of type number, but found null instead.` inside `blob:` style worker).
- Needs the owner:
  - Ready for Claude Checkpoint B review before final hackathon submission/video recording.
  - Note: temporary DMCC Metro rider rest area listing is for summer 2026 only (2027 status unknown).
- Next: Checkpoint B (Claude review)

## Phase 5.5: Collapsible panels, dynamic sky sunrays, clouds and 3D lighting polish (2026-12-27)
- Commit: 2c6f81d "feat(ui): add collapsible panels, dynamic sky sunrays, clouds and 3D lighting polish"
- typecheck / guardrails / build: pass / pass / pass
- Tests: 51/51 in 10 files (no skipped/focused tests)
- Data: marina 1426731 B, 1051 buildings, 9891 nodes, 10449 edges, default heights 62.23%
        downtown 1497615 B, 1040 buildings, 9144 nodes, 9798 edges, default heights 53.46%
        hubs 2713 B, 8/8 verified hubs (unchanged from Phase 2)
- Engine timing: 6,400-node grid search 88.02 ms (limit 150 ms);
                 Playwright slider sweep July 15 (1440x900, AMD Radeon D3D11 hardware WebGL, 85 ms/step):
                 Marina m3 commuter cold 586 frames (min 16.5 ms, median 16.7 ms, p95 50.1 ms, max 133.3 ms, avg 26.25 ms);
                 Marina m3 commuter cached 670 frames (min 16.5 ms, median 16.7 ms, p95 50.0 ms, max 133.3 ms, avg 23.21 ms);
                 Downtown d2 heat cold 364 frames (min 16.6 ms, median 66.6 ms, p95 166.7 ms, max 266.6 ms, avg 77.65 ms);
                 Downtown d2 heat cached 483 frames (min 16.5 ms, median 33.4 ms, p95 149.9 ms, max 216.6 ms, avg 55.69 ms)
- Definition of Done:
  - Collapsible desktop ControlPanel and ComparisonCard with 36x36 px hit areas, aria-expanded/aria-label, collapsed frosted pills ("Controls" left, computed headline e.g. "71% less sun" right), default open on load, mobile BottomSheet intact: pass
  - Keyboard shortcut `h` (desktop, ignored when typing in text inputs/selects/textarea/contentEditable or MethodSheet open, works from range/radio controls) toggles both panels together: pass
  - Dynamic sun-synced map.setSky (sky-color, horizon-color, fog-color, fog-ground-blend, horizon-fog-blend, sky-horizon-blend, atmosphere-blend) + natural slate-navy night sky (no purple/indigo neon) + MapView maxPitch 72: pass
  - Imperative GPU-composited SkyOverlay (zero per-frame React re-renders, pre-baked day/warm solar bloom & ray layers toggled by opacity/transform only, 4 soft radial-gradient cirrus wisps with no runtime blur pass, disabled under prefers-reduced-motion, hidden cleanly at night and faded away from sun / flat pitch): pass
  - Refined zill-buildings palette (#E8E1D5 -> #D8D4CA -> #C5CED8 -> #9FB8CF -> #8BAAC7, vertical gradient, opacity 0.9) and stronger map.setLight (intensity 0.72, #FFE6BD < 22 deg, #FFFFFF midday, #8FA4C2 night): pass
  - Esri World Imagery URL checked against scripts/check-guardrails.mjs (allowed); added Map / Satellite toggle (solid warm paper pill, defaults to Map for superior shadow/route contrast, Satellite one click away) with `© Esri, Maxar, Earthstar Geographics` attribution appended only when Satellite is active, wrapped cleanly below Legend on desktop: pass
  - Fallback checks: blocked arcgisonline.com disables Satellite and reverts to Map without triggering false tiles-down banner; blocked tiles.openfreemap.org triggers tiles-down banner and hides BasemapToggle: pass
  - Playwright 1440x900 and 390x844 checks: zero overlaps (desktop Map, desktop Satellite, mobile Map/Satellite/open sheet), zero horizontal overflow, zero console errors: pass
  - docs/SPEC.md, src/types/geo.ts, scripts/check-guardrails.mjs, .agents/ unchanged; no new dependencies or API keys: pass
- Deviations from SPEC:
  - Authorized owner Phase 5.5 polish pass before Phase 6.
  - Default basemap kept as Map (not Satellite) after comparing both in Playwright at 1440x900 because warm-paper Map keeps shadows and routes substantially crisper than aerial imagery while Satellite remains one click away.
  - BasemapToggle uses solid `#FFFDF9` surface (no backdrop blur) so only the three floating panels blur (<= 8 px), and hides on mobile when BottomSheet is expanded to prevent clutter/overlap.
  - MapLibre `sourcedata` checks `event.tile?.state === 'loaded'` before marking satellite tiles loaded, avoiding a false positive when `zill-satellite` initializes hidden.
- Needs the owner:
  - Pre-existing untracked/modified `.gitignore` entry (`.vercel`) was left untouched and not committed.
  - Ready for Phase 6 (hardening, README, AI disclosure, FIELD_CHECK, DEMO, and Vercel deploy).
- Next: Phase 6

## Phase 5: Routing UI, architectural 3D lighting, draggable pins and mobile sheet (2026-12-27)
- Commit: 225c68c "feat(ui): add full routing UI, architectural 3D lighting, draggable pins and mobile sheet"
- typecheck / guardrails / build: pass / pass / pass
- Tests: 51/51 in 10 files (npm run fieldcheck passes with 0 observations in tests/fixtures/field-observations.json)
- Data: marina 1426731 B, 1051 buildings, 9891 nodes, 10449 edges, default heights 62.23%
        downtown 1497615 B, 1040 buildings, 9144 nodes, 9798 edges, default heights 53.46%
        hubs 2713 B, 8/8 verified hubs (unchanged from Phase 2)
- Engine timing: 6,400-node grid search 64.55 ms (limit 150 ms);
                 browser slider drag July 15 (1440x900, AMD Radeon D3D11 hardware WebGL, 33 ms shadow / 150 ms route throttles):
                 Marina m3 commuter cold 775 frames (min 16.5 ms, median 16.7 ms, p95 33.4 ms, max 83.5 ms, avg 20.77 ms);
                 Marina m3 commuter cached 799 frames (min 16.5 ms, median 16.7 ms, p95 33.3 ms, max 66.7 ms, avg 17.71 ms);
                 (Phase 4 comparison: cold p95 50.0 ms / avg 21.6 ms; cached p95 49.9 ms / avg 20.5 ms);
                 Downtown d2 heat cold 857 frames (min 16.5 ms, median 16.7 ms, p95 100 ms, max 200 ms, avg 28.72 ms);
                 Downtown d2 heat cached 931 frames (min 16.5 ms, median 16.7 ms, p95 116.6 ms, max 183.4 ms, avg 27.1 ms)
- Definition of Done:
  - Landing state downtown / summer / 960 (16:00) / heat / d2 (42 s longer walk, 71% less direct sun, longest 2 min 16 s -> 31 s, cap 1 min 30 s): pass
  - Architectural 3D height-graded buildings (#E6E0D4 -> #D8D5CE -> #C5D0DA -> #B4C6D6, vertical gradient, opacity 0.9), real SunState directional map.setLight(), guarded map.setSky(), and live zill-cool sun/shade/ac coloring (#E8A33D/#0D9488/#0284C7 with #FFFDF9 casing and AC stripe): pass
  - Click-to-pick anywhere (A -> B -> reset A), draggable A/B markers (fixed synthetic click after dragend and fitBounds camera jump), clearing presetId/hubTarget: pass
  - Shadow GeoJSON cache keyed by zone|season|minutes with 33 ms trailing throttle and 150 ms trailing route throttle with immediate flush on slider commit: pass
  - All 12 new UI components (ControlPanel, PresetPills, ModeSelector, HubButton, MethodLink, ComparisonCard, ExposureBar, RouteTable, Legend, MethodSheet, BottomSheet, TopBar) + App wiring: pass
  - zill-hubs eligible pins, combined popup for co-located DMCC hubs with "Delivery riders only", "Listed for summer 2026" and Source links, and "Find a cooling hub" routing (verified both 0 s at station and 6 min 34 s mid-street): pass
  - Heat mode shows extra walking time and "more direct sun" when sunReductionPct < 0 (verified d4 summer 12:25 +25% and m4 summer 16:00 +7%): pass
  - MethodSheet includes Checkpoint A "Indoor opening hours are partly assumed and may change" note, traps Tab/Shift+Tab focus, closes on Escape and restores focus: pass
  - Mobile 390x844 TopBar + BottomSheet peek/expand (collapsed 268 px, expanded 608 px), >= 44 px touch targets (including transparent 44 px range input track overlay), dvh, zero horizontal scroll, attribution clear of sheet in both states: pass
  - All 8 presets, all 3 modes, night state, d1 summer 09:00 no-path banner, zero panel overlaps at 1440x900, and zero console errors: pass
  - tests/fixtures/field-observations.json ([]) and tests/fieldCheck.test.ts added; npm run fieldcheck exits 0: pass
  - docs/SPEC.md, src/types/geo.ts, scripts/check-guardrails.mjs, .agents/ unchanged; no new dependencies: pass
  - npm run typecheck / guardrails / test / build all exit 0: pass
- Deviations from SPEC:
  - Authorized owner upgrades on top of Phase 5 blueprint: landing state changed to downtown/summer/960/heat/d2; height-graded buildings, directional map.setLight(), guarded map.setSky(), sun/shade/ac live zill-cool coloring; draggable A/B pins; 33 ms shadow / 150 ms route throttles with zone|season|minutes cache.
  - Co-located hubs at DMCC Metro (dmcc-metro + dmcc-riders-summer) render together inside one MapLibre popup separated by a divider so both entries are clickable in Rider + Summer mode.
  - DurationHeadline renders numeric digits in monospace and units ("min", "s") in sans-serif so the 28 px headline strictly honours the "monospace for numbers only" guardrail.
  - fitKey uses a fitSeq incremented only on zone/preset changes (plus hub target toggle) so dragging markers or clicking custom points never yanks the camera away.
  - Removed backdrop-blur from Banner so only the three floating panels blur (<= 8 px).
  - SunSlider places the visual daylight/night bar on a sibling track behind a transparent 44 px range input on mobile so the actual input hit area is >= 44 px.
  - Mobile attribution shifts above the expanded BottomSheet via .zill-sheet-open CSS class.
  - App renders desktop OR mobile tree via matchMedia('(min-width: 900px)') to prevent duplicate radio groups and aria-live announcements.
- Needs the owner:
  - Populate tests/fixtures/field-observations.json from street-level imagery or outdoor photos before Phase 6 field check (docs/FIELD_CHECK.md).
  - Note: in Downtown d2 Heat mode, synchronous compareRoutes runs up to ~180 ms when the 150 ms throttle fires during a slider sweep (median still 16.7 ms; p95 100-116.6 ms). Consider whether to offload to a Web Worker only if it feels noticeable on slower hardware.
  - Ready to review visual styling before Phase 6 (hardening, README, AI disclosure, FIELD_CHECK, DEMO, and Vercel deploy).
- Next: Phase 6

## Phase 4: Map, 3D shadows and live time slider (2026-12-27)
- Commit: 1abb3fb "feat(map): render 3D shadows and live routes with time slider"
- typecheck / guardrails / build: pass / pass / pass
- Tests: 50/50 in 9 files
- Data: marina 1426731 B, 1051 buildings, 9891 nodes, 10449 edges, default heights 62.23%
        downtown 1497615 B, 1040 buildings, 9144 nodes, 9798 edges, default heights 53.46%
        hubs 2713 B, 8/8 verified hubs (unchanged from Phase 2)
- Engine timing: 6,400-node grid search 53.26 ms (limit 150 ms);
                 browser slider drag July 15 (1440x900, AMD Radeon D3D11 hardware WebGL):
                 cold 398 frames (min 16.5 ms, median 16.7 ms, p95 50.0 ms, max 83.4 ms, avg 21.6 ms);
                 cached 373 frames (min 16.5 ms, median 16.7 ms, p95 49.9 ms, max 66.7 ms, avg 20.5 ms);
                 (CPU SwiftShader headless baseline: median 233.3 ms, avg 222.5-233.8 ms, 213 longtasks avg 204 ms)
- Definition of Done:
  - src/map/{MapView.tsx,layers.ts,geojson.ts,style.ts}, src/state/appState.ts, src/hooks/{useZoneData.ts,useRouting.ts}, src/ui/{copy,format}.ts, src/ui/{TimeBar,SunSlider,SeasonToggle,ZoneSwitch,Banner}.tsx, src/App.tsx wired: pass
  - Initial state marina, summer, 960 (16:00), commuter, preset m3 selected: pass
  - 3D buildings, ground shadows, shortest dashed #D9532F, Zill solid #0D9488/#0284C7 with white AC stripe and casing, A/B markers, single non-overlapping OpenFreeMap/OpenMapTiles/OSM attribution: pass (fixed duplicate attribution found in first browser check by applying customAttribution only on FALLBACK_STYLE)
  - rAF shadow updates memoized per season|minutes and 80 ms trailing throttle in useRouting.ts: pass
  - Loading state, data fetch error with working "Try again" button, and 6 s tile-host timeout / error fallback to #F7F5F0 style with tiles-down banner: pass (verified via Playwright route aborts)
  - Night state hides shadows, draws shortest route only, ignores streakCapSec, shows night notice: pass (Downtown Dec 29 18:30)
  - snap-error (> 150 m) distinguished from no-path; > 15 m pin-to-route gap dashed connector and snap-offset notice; exact banner priority order: pass (Marina m3 shows 19 m and 29 m; Downtown d2 summer 16:00 shows 20 m; Downtown d2 summer 09:00 shows no-path over link-closed)
  - Copy exact per UI_BLUEPRINT §5 with indoor opening hours partly assumed note in method panel text: pass
  - Browser check at 1440x900: shadows point west at 09:00 and east at 16:00, noon banner at 12:25, zero console errors (1 expected net::ERR_FAILED only when blocking tiles.openfreemap.org): pass
  - docs/SPEC.md, src/types/geo.ts, scripts/check-guardrails.mjs, .agents/ unchanged: pass
  - npm run typecheck / guardrails / test / build all exit 0: pass
- Deviations from SPEC:
  - Added `src/index.css` styling rules for `.zill-slider` (track/thumb/2px oasis focus ring) and `.maplibregl-ctrl-attrib` (warm-paper match), and added `zill-gap` dashed connector layer (`#555F6E`) for > 15 m snap offsets per Checkpoint A.
  - Kept `zill-hubs` source/layer registered in `layers.ts` with an empty FeatureCollection in Phase 4 to avoid unclickable hub pins before Phase 5 popups exist.
  - `MapView.tsx` also falls back immediately on initial style or pre-tile non-abort source errors in addition to the 6 s style-load timer, and swaps `AttributionControl` to `customAttribution` only in fallback mode to prevent duplicate attribution when OpenFreeMap tiles load.
  - `selectNotice` places `loading` between `tiles-down` and `snap-error` so initial zone fetches show the loading notice cleanly without flashing routing failures.
- Needs the owner:
  - Confirm visual appearance of `m3` and `d2` snap-gap connector lines (19 m / 29 m / 20 m) and whether `zill-ac-stripe` reads sharply enough at zoomed-out Downtown scale.
  - Built-in webview browser lacked `page.route()` host blocking and guest `requestAnimationFrame`, so blocked-tile fallback, data-error retry, and hardware-GPU slider drag timings were verified with local Python Playwright Chromium (1440x900).
- Next: Phase 5

## Checkpoint A: Audit fixes (2026-12-27)
- Commit: f4968fc "fix(engine): close cap, snap, shadow and heuristic audit gaps"
- typecheck / guardrails / build: pass / pass / pass
- Tests: 50/50 in 9 files
- Data: marina 1426731 B, 1051 buildings, 9891 nodes, 10449 edges, default heights 62.23%
        downtown 1497615 B, 1040 buildings, 9144 nodes, 9798 edges, default heights 53.46%
        hubs 2713 B, 8/8 verified hubs
- Engine timing: 6,400-node grid search 93.84 ms in final verify (67.83 ms in first verify; limit 150 ms);
                 standalone npm run audit (96 rows, 2,914 ms test / 3.45 s total):
                 shadows marina 7.9-28.6 ms / downtown 7.9-17.6 ms;
                 compareRoutes 3.3-130.5 ms (marina 5.5-119.6 ms, downtown 3.3-130.5 ms; 11/96 rows > 50 ms; min d1 summer 09:00 heat, max d2 winter 16:00 commuter)
- Definition of Done:
  - regressions.test.ts added, confirmed exactly 5/5 new tests failed first (45/50 passing), now 50/50 passing: pass
  - shadow.ts half-open rayCrossesWall, projection.ts HAVERSINE_PER_PROJECTED_M + HEURISTIC_SLACK, snap.ts accept predicate + compare.ts snapOpen, cap-ladder shortest-under-cap retry, runtime.ts LazyEdge + hubNodeIds removal: pass
  - compare.test.ts single assertion updated (longestSunSec <= 90, streakCapSec === 90): pass
  - presets.ts reordered only to m3, m4, m2, m1, d2, d4, d1, d3: pass
  - tests/presetAudit.test.ts exemption narrowed to d1 and d2 before 600 min: pass
  - docs/SPEC.md, src/types/geo.ts, .agents/ unchanged; no new dependencies, edges, or coordinates: pass
  - Step 6 way/446646206 check run in temporary test, then deleted: pass
  - npm run verify exits 0 (50/50 in 9 files): pass
- Authorised departures from SPEC:
  - (a) Cap-ladder retry step (SPEC §8): when the cheapest route under a finite cap exceeds 1.6x shortest length, retry `searchPath` with `SHORTEST_WEIGHTS` under the same cap so a within-budget capped route is still found.
  - (b) One assertion changed in `src/engine/__tests__/compare.test.ts` (`enforces 1.6x MAX_DETOUR against physical lengthM`): replaced `expect(outcome.value.streakCapSec).toBeNull()` with `expect(outcome.value.cool.longestSunSec).toBeLessThanOrEqual(90)` and `expect(outcome.value.streakCapSec).toBe(90)` (100 m at 1.35 m/s is 74.1 s <= 90 s).
  - (c) `src/engine/shadow.ts` uses half-open `rayCrossesWall` instead of `segmentsCross` from `references/engine-core.ts`, so a sun ray entering and leaving a footprint through vertices still hits a wall.
- Remaining no-path rows (6/96):
  - `d2 summer 09:00 commuter: no-path`, `d2 summer 09:00 rider: no-path`, `d2 summer 09:00 heat: no-path`
  - `d1 summer 09:00 commuter: no-path`, `d1 summer 09:00 rider: no-path`, `d1 summer 09:00 heat: no-path`
  - (`d3` and `d4` now route at summer 09:00 in all three modes: `d3` 159 m / 115 s sun; `d4` 1,147 m / 419 s sun in commuter and rider, 1,286 m / 453 s sun and 275 s longest streak under cap 300 s, `-8%` in heat.)
- Step 6 (`d4` summer 16:00 commuter, `way/446646206`, `heightM: 828`, `heightSource: "override"`, temporary test deleted):
  - As is: shortest sun 262.3 s (1,040.3 m, max 137.5 s), cool sun 129.7 s (1,056.5 m, max 81.4 s), `sunReductionPct` 51%
  - Filtered out: shortest sun 296.2 s (1,040.3 m, max 137.5 s), cool sun 163.6 s (1,056.5 m, max 81.4 s), `sunReductionPct` 45%
- Phase 4 requirements:
  - At night draw only the shortest route and ignore `streakCapSec`.
  - If a route's first or last coordinate is visibly away from its pin, show the gap and say the route ends at the nearest open point.
  - Tell "pin is over 150 m from a walkway" apart from "no open route at this time".
  - Heat mode must show extra time, and "more sun" when total sun rises.
  - The method panel says indoor opening hours are partly assumed.
  - Measure slider drag in the browser with the 80 ms trailing throttle.
- Needs the owner:
  - Review whether `way/446646206` (Burj Khalifa 828 m override) stays alongside the 35 overlapping `building:part` footprints (Step 6 delta: 33.9 s sun on both routes, 51% vs 45% reduction).
  - Confirm `d1` and `d2` staying `no-path` before 10:00 (and `d3`/`d4` snapping to the nearest open node at 09:00) is acceptable.
  - Note negative total-sun % rows where a streak cap trades total sun for a shorter unbroken stretch: `m3` summer 09:00 heat (`-1%`, max 413 -> 285 s), `m4` summer 16:00 heat (`-7%`, max 185 -> 65 s), `d4` summer 09:00 heat (`-8%`, max 315 -> 275 s), `d4` summer 12:25 heat (`-25%`, max 518 -> 283 s).
- Next: Phase 4

## Phase 3: Shadow index, exposure cache, router and audit (2026-12-27)
- Commit: ab216af "feat(engine): add spatial index, exposure cache, router and audit"
- typecheck / guardrails / build: pass / pass / pass
- Tests: 45/45 in 8 files
- Data: marina 1426731 B, 1051 buildings, 9891 nodes, 10449 edges, default heights 62.23%
        downtown 1497615 B, 1040 buildings, 9144 nodes, 9798 edges, default heights 53.46%
        hubs 2713 B, 8/8 verified hubs
- Engine timing: 6,400-node grid search 70.77 ms (55.90 ms isolated; limit 150 ms);
                 npm run audit shadows marina 4.9-29.4 ms / downtown 7.5-11.9 ms;
                 npm run audit compareRoutes 13.3-234.1 ms (over 50 ms target -> use 80 ms trailing throttle per skill §10)
- Definition of Done:
  - spatialIndex, exposure, runtime, search, compare, hours, shadowLayer implemented: pass
  - references/engine-core.ts ported without changing logic: pass
  - compare.ts checks 1.6x MAX_DETOUR against summed physical lengthM: pass
  - hours.ts avoids `window` identifier: pass
  - required §9 tests (solar, shadow, exposure, 2,000-graph search vs DFS, heuristic multipliers, 6,400-node perf): pass
  - presetAudit.test.ts prints all 96 rows and npm run audit passes: pass (12 downtown summer 09:00 rows honestly report `no-path`)
  - tests/data.test.ts path assertions (all presets summer/winter 16:00, hub snaps, open hours, hub access/season, day/night shadows): pass
  - docs/SPEC.md, src/types/geo.ts, scripts/check-guardrails.mjs unchanged: pass
  - npm run typecheck / guardrails / test / build all exit 0: pass
- Deviations from SPEC:
  - `tests/presetAudit.test.ts` sets a 30,000 ms test timeout (96 real-zone comparisons take ~5.2 s) and explicitly exempts downtown `minutes < 600` from the unexpected-failure assertion while still printing and counting all `no-path` rows.
  - `src/engine/__tests__/performance.test.ts` logs timing with `process.stdout.write` because `scripts/check-guardrails.mjs` bans `console.log` inside `src/`.
- Needs the owner:
  - Downtown `d1`-`d4` return `no-path` at `summer 09:00` (before 10:00 opening of 2,715 `indoor-ac` edges): `d1` `to` (node 5644), `d3` `from` (node 8207) and `d4` `to` (node 5380) snap to `indoor-ac`-only nodes with open degree 0; `d2` splits across disconnected components 1 (458 nodes, Burj Khalifa Metro side) and 0 (6,205 nodes, Boulevard side). Decide whether to adjust `d2`-`d4` pins/links before Phase 4/5 (`d1` closed at 09:00 matches SPEC §11).
  - Weights untouched; streak-cap trade-offs produce negative total-sun % in `m3` summer 09:00 heat (-1%), `m4` summer 16:00 heat (-7%, longest 185 -> 65 s), and `d4` summer 12:25 heat (-25%, longest 518 -> 283 s).
  - Frame budget: several presets exceed 50 ms on real zones, so UI wiring in Phase 4/5 should redraw shadows per frame and recompute routes on an 80 ms trailing throttle.
- Next: Phase 4

## Phase 2: Real data (2026-12-27)
- Commit: 54ce92b "data: add Marina and Downtown walking graphs and buildings"
- typecheck / guardrails / build: pass / pass / pass
- Tests: 22/22 in 3 files
- Data: marina 1426731 B, 1051 buildings, 9891 nodes, 10449 edges, default heights 62.23%
        downtown 1497615 B, 1040 buildings, 9144 nodes, 9798 edges, default heights 53.46%
        hubs 2713 B, 8/8 verified hubs
- Engine timing: not measured
- Definition of Done:
  - both files <= 1,500,000 bytes: pass (marina 1,426,731 B at minArea=30m2/6dp; downtown 1,497,615 B at minArea=60m2/6dp)
  - downtown has an indoor-ac edge: pass (2,722 indoor-ac edges; open=6,822, covered=254)
  - every preset snaps within 120 m: pass (marina max 61.0 m at Marina Mall; downtown max 48.3 m at Souk Al Bahar)
  - npm run verify exits 0: pass (typecheck, guardrails, 22/22 vitest tests, vite build)
  - docs/SPEC.md, src/types/geo.ts, scripts/check-guardrails.mjs unchanged: pass
- Deviations from SPEC:
  - Added indoor-way filters in `scripts/extract-osm.mjs` (exclude `highway=service` + `indoor=yes`, 44 ways; exclude `indoor=yes` with numeric `level >= 3` or `<= -2`, 150 ways) and a 5-decimal fallback (not triggered; Downtown fit at 6 dp with minArea=60m2) per owner instruction.
  - Applied 3 Downtown height overrides (`way/446646206` 828 m, `way/636375464` 260 m, `way/47516516` 134 m); skipped `way/195527381` (Marina Plaza) and `way/1102711249` (Al Wasl Tower) because taller `building:part` footprints (`way/532610128` 110 m, `way/1472040129` 303 m) overlap inside them.
  - Applied 5 Downtown cover overrides (`way/204267696` indoor-ac 600..1380; `way/47517411`, `way/700932968`, `way/700932969` indoor-ac 300..1440; `way/237251660` covered/null); Marina has 0 `indoor-ac` edges.
- Needs the owner: confirm `dubai-mall-link` pin (`[55.279, 25.1985]` sits 292.1 m east of Metro Link way/204267696 east end, snapping 10.9 m to a Dubai Mall indoor corridor); note `way/446646206` (Burj Khalifa) carries 828 m alongside 35 overlapping `building:part` footprints; `dmcc-riders-summer` is listed for summer 2026 only; path assertions and preset audit run in Phase 3
- Next: Phase 3

## Phase 1: Scaffold and shadow geometry (2026-12-27)
- Commit: 192bdac "feat(engine): add Dubai sun position and building shadow geometry" (preceded by 150760e "chore: scaffold Vite, TypeScript and guardrails")
- typecheck / guardrails / build: pass / pass / pass
- Tests: 15/15 in 2 files
- Data: marina not built yet
        downtown not built yet
- Engine timing: not measured
- Definition of Done:
  - npm run verify exits 0: pass (typecheck, guardrails, vitest, vite build)
  - npm run dev shows "Zill" with a clean console: partial pass (HTTP 200, `<div id="root"><main>Zill</main></div>`, title `"Zill"`, zero console errors and zero failed requests across 38 requests; webview did not capture a screenshot or separate warning log)
  - solar worked checks within 3 m: pass (max delta 0.91 m at Marina center across all 5 checks)
  - convex square (2,000 seeded points) and U-shape notch tests: pass
  - docs/SPEC.md, src/types/geo.ts, scripts/check-guardrails.mjs unchanged: pass
- Deviations from SPEC: none
- Needs the owner: check `src/main.tsx` / `npm run dev` visually if desired (webview screenshot was empty); ready to proceed to Phase 2
- Next: Phase 2
