# Handover

Phase records, newest first.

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
