# AI Use Disclosure

This repository was built by the project owner (Sneh Dave) with AI coding, research, and auditing
assistants. **Antigravity wrote the application code (`src/`), extraction pipeline (`scripts/`),
tests (`src/**/__tests__/` and `tests/`), and documentation (`README.md`, `docs/FIELD_CHECK.md`,
`docs/AI_USE.md`, `docs/DEMO.md`, `HANDOVER.md`).**

## Tool breakdown

| Tool | Role |
|---|---|
| **Antigravity** | Wrote the application code, OSM extraction pipeline (`scripts/extract-osm.mjs`), automated tests, and submission docs across Phases 1–6 (and the Checkpoint B fix pass). Selected the 8 Wikimedia Commons photos and proposed initial sun/shade labels from thumbnails during Phase 6. Ran Playwright QA checks and screenshot captures. |
| **Claude** | Authored the specification (`docs/SPEC.md`, `docs/UI_BLUEPRINT.md`) and guardrails, conducted **Checkpoint A** (engine audit: cap-ladder retry gap, snap-open handling, half-open ray/wall intersection edge case, heuristic slack constant, preset ordering), and conducted **Checkpoint B** (submission audit: attack/regression checks, cross-checking docs against raw audit/fieldcheck output, verifying RTA counts and the Wen et al. 2025 study via search, and inspecting screenshots). |
| **Gemini** | Looked up Dubai Marina Mall opening hours (`dubaimarinamall.com`) and sourced tower heights (Burj Khalifa, Address Residences Dubai Opera, The Lofts). |

## Field-photo labelling

For the 8 Wikimedia Commons photographs in [docs/FIELD_CHECK.md](FIELD_CHECK.md), **both** the AI
tool and the project owner were involved: Antigravity selected the 8 photos and proposed the initial
sun/shade labels from thumbnails during Phase 6, and the project owner (Sneh Dave) opened all 8
Wikimedia Commons photo links himself to review and confirm each label.

## What was checked and by whom

### Checked and directed by the project owner (Sneh Dave)

- Directed product scope, UX/visual iterations (anywhere click-to-route, draggable pins, collapsible
  panels, sky/lighting polish, `Satellite` toggle), and approved all spec departures.
- Opened and interactively tested the running app in the browser (including the live Vercel
  deployment) for visual quality, panel layout, route contrast, and responsiveness.
- Opened all 8 Wikimedia Commons photo links in `docs/FIELD_CHECK.md` to confirm the sun/shade
  labels.
- Executed local PowerShell commands, GitHub pushes, and Vercel production deployment
  (`npx vercel --prod --yes`), and reviewed the console outputs of `npm run audit`,
  `npm run fieldcheck`, and `npm test`.
- Managed the two independent Claude review checkpoints (Checkpoint A engine audit and Checkpoint B
  submission audit) and approved the resulting fixes.

### Checked automatically by AI tools (not manually verified by the owner)

- **Gemini:** looked up Dubai Marina Mall opening hours (`dubaimarinamall.com`) and sourced tower
  heights (Burj Khalifa, Address Residences Dubai Opera, The Lofts).
- **Antigravity:** resolved the two RTA Google Maps redirect URLs programmatically, checked OSM
  `building:part` overlaps against cached Overpass data, queried the Wikimedia Commons API and EXIF
  metadata, and ran Playwright QA checks at `1440×900` and `390×844`.
- **Claude (Checkpoint A & B):** ran attack/regression tests on the engine, cross-checked every
  audit/fieldcheck metric in the docs against raw test output, verified RTA rest-area counts and the
  Wen et al. (2025) study via search, and inspected the screenshots.

## No runtime AI

Zill ships **zero AI or LLM calls** at runtime. Routing, shadow geometry, solar position, and
cooling-hub lookups run deterministically in the user's browser using `suncalc`, `rbush`, and
pre-built static JSON files derived from OpenStreetMap.
