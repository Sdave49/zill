# Zill: project constitution

Zill ("shadow") is a browser-only walking router for two Dubai districts. It weighs building shade and
air-conditioned links, and in Heat-sensitive mode limits how long you walk in the sun without a break.
No backend, no API keys, no accounts.

## Read before working
1. `docs/SPEC.md`: what to build. It wins over anything else except an explicit instruction from the owner.
2. `src/types/geo.ts`: data contracts. Frozen.
3. `.agents/rules/zill-strict-guardrails.md`: always on.
4. The skill named in the current prompt.

If two documents disagree, or a fact is missing, stop and ask. Never invent a coordinate, an opening
hour, a building height, a statistic or a library API.

## Stack (exact versions, install with `npm install -E`)
| Package | Version |
|---|---|
| Node | 22.12 or newer (24 LTS is fine) |
| react, react-dom | 19.2.9 |
| typescript | 5.9.3 |
| vite | 8.4.2 |
| @vitejs/plugin-react | 6.x (save the exact version resolved) |
| vitest | 5.1.2 |
| tailwindcss, @tailwindcss/vite | 4.3.5 |
| maplibre-gl | 5.24.1 (not 6.x) |
| suncalc | 2.1.4 (ships its own types) |
| rbush | 4.0.1 (+ @types/rbush) |
| dev: @types/react, @types/react-dom, @types/node, @types/geojson | latest 19.x / 22.x / 7946.x, saved exact |
| @fontsource/inter, @fontsource/jetbrains-mono | 5.x, saved exact |

No other runtime dependency without asking. If a version fails to install, report it; do not substitute.

Two traps your training data will get wrong:
- suncalc 2.x returns **degrees**, azimuth **clockwise from north**. Import `* as SunCalc from 'suncalc'`.
  Never add 180 and never convert from radians.
- Tailwind 4 has no `tailwind.config.js` here. Tokens live in `@theme` in `src/index.css`.

## Directory ownership
| Path | Holds | May import |
|---|---|---|
| `src/types/` | contracts | nothing |
| `src/engine/` | pure functions | types, suncalc, rbush |
| `src/data/` | fetch, presets, zones | types, engine |
| `src/map/` | MapLibre only | types, engine, data, `ui/copy`, `ui/format`, maplibre-gl |
| `src/ui/` | presentational React | types, other `ui/` files, `engine/time`, `engine/constants` |
| `src/state/`, `src/hooks/` | state and wiring | everything except `ui/` components |
| `scripts/` | Node ESM `.mjs` | node built-ins, typescript |

## Banned
`any`, `@ts-ignore`, `console.log`, default-exported engine functions, `new Date(y, m, d)` in `src/`
(use `dubaiDate()`), runtime calls to any routing or Overpass service, localStorage, dead buttons,
TODO comments in committed code, numbers in the UI that the engine did not compute.

## Verify (PowerShell; stop at the first failure)
```powershell
npm run typecheck
npm run guardrails
npm test
npm run build
git status --short
```
`npm run verify` chains the first four. PowerShell 5.1 has no `&&`, so never chain with it at the prompt.

`package.json` scripts, exactly:
```json
{
  "dev": "vite",
  "typecheck": "tsc --noEmit",
  "guardrails": "node scripts/check-guardrails.mjs",
  "test": "vitest run",
  "build": "tsc --noEmit && vite build",
  "preview": "vite preview",
  "data": "node scripts/extract-osm.mjs",
  "audit": "vitest run tests/presetAudit.test.ts --disableConsoleIntercept",
  "fieldcheck": "vitest run tests/fieldCheck.test.ts --disableConsoleIntercept",
  "verify": "npm run typecheck && npm run guardrails && npm test && npm run build"
}
```
`tsconfig.json`: `strict`, `noImplicitAny`, `noUnusedLocals`, `noUnusedParameters`,
`noFallthroughCasesInSwitch`, `moduleResolution: "bundler"`, `jsx: "react-jsx"`,
include `src` and `tests`. Exclude `.agents`.
`vite.config.ts` test include: `src/**/*.test.ts`, `tests/**/*.test.ts`.

## Commits
`type(scope): summary` in the imperative, under 72 characters. Types: feat, fix, test, chore, docs, data,
style, refactor. Commit when a unit of work actually passes verification. Never backdate, reorder or
rewrite history. Never commit a failing state.
