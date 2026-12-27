# AI Use Disclosure

This repository was built by the project owner (Sneh Dave) with AI coding and auditing assistants.
Every factual claim, coordinate, opening hour, building-height override, and metric was checked
against OpenStreetMap extracts, cited primary URLs, automated tests, or real browser runs.

## Tool breakdown

| Tool | Role |
|---|---|
| **Claude** | Specification authoring (`docs/SPEC.md`, `docs/UI_BLUEPRINT.md`), strict guardrails design, and **Checkpoint A** engine audit (identifying the cap-ladder retry gap, snap-open handling, half-open ray/wall intersection edge case, heuristic slack constant, and preset ordering). |
| **Antigravity** | **Phases 1–6 implementation**: scaffold and AST guardrails, OSM extraction pipeline (`scripts/extract-osm.mjs`), pure spatial shadow engine and A* router (`src/engine/`), MapLibre GL JS map/lighting/sky layers (`src/map/`), accessible React/Tailwind UI (`src/ui/`), Vitest test suite, Phase 6 Wikimedia Commons open-imagery shadow check (`tests/fixtures/field-observations.json`), Playwright & built-in browser QA checks across local preview and `https://zill-mocha.vercel.app`, and submission docs. |

## What the project owner directed and verified

- **Product scope and hard cuts:** Locked the Sun-Streak Cap as the headline metric, fixed Dubai
  reference dates (`July 15` and `December 29`), no backend/API keys/accounts, and hard non-goals
  (no fake temperature reductions, no turn-by-turn nav, no LLM runtime features).
- **Visual and UX direction:** Chose the warm-paper cartographic palette, height-graded 3D
  buildings with sun-synced sky/lighting, default landing state (`Downtown`, `d2`, `July 15`,
  `16:00`, `Heat-sensitive`), collapsible desktop panels with the `h` shortcut, and `Map` default
  with one-click `Satellite` toggle.
- **Data and source approvals:** Approved all shipped cooling-hub entries (`scripts/sources/hubs.source.json`,
  8 verified hubs citing RTA news releases and OpenStreetMap), building-height overrides (Burj Khalifa
  `828 m`, Opera-adjacent towers), indoor cover overrides, and switching the shadow validation to
  public EXIF-timestamped Wikimedia Commons imagery instead of personal field photography.
- **Verification and release gates:** Reviewed phase handovers (`HANDOVER.md`), approved Checkpoint A
  departures, directed the Phase 5.5 visual polish pass, and ran final interactive browser checks on
  the live Vercel deployment.

## No runtime AI

Zill ships **zero AI or LLM calls** at runtime. Routing, shadow geometry, solar position, and
cooling-hub lookups run deterministically in the user's browser using `suncalc`, `rbush`, and
pre-built static JSON files derived from OpenStreetMap.
