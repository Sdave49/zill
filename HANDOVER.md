# Handover

Phase records, newest first.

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
