---
trigger: always_on
---
# Zill guardrails

## Engine purity
- `src/engine/` imports no React, ReactDOM, MapLibre, or anything from `ui/`, `map/`, `hooks/`, `state/`.
- No `window`, `document`, `navigator`, `localStorage` or `fetch` in the engine.
- Engine functions are deterministic: time enters as arguments, never from the clock.

## Types and hygiene
- No `any`, no `@ts-ignore`, no unused variables, no `console.log` in `src/`.
- `src/types/geo.ts` and `docs/SPEC.md` are frozen. If they look wrong, say so and wait.

## Data honesty
- No runtime call to Overpass or any routing API. Data is pre-built in `public/data/`.
- Every number on screen comes from the engine or a cited source.
- Unverified hubs are not shipped. Never fill in a coordinate or hour from memory.
- Say "estimated direct sun", never "temperature reduction", "safe" or "heat-stroke prevention".

## Visual bans
- No dark-mode purple or indigo gradients, neon or glow, sparkle or wand icons, emoji as icons.
- No stacked glass cards. Only the three floating panels may blur, at 8px or less.
- No fake users, testimonials, counters or live indicators.
- No all-caps eyebrow labels, no arrows appended to button text, no meta strings joined by middle dots.
- Monospace for numbers only.
- No control that does nothing. If a feature is not built, its control does not exist.

## Working style
- One phase at a time. Do not start the next phase or add unrequested features.
- Do not weaken, skip or delete a failing test to make it pass. Report it.
- When a phase ends, run the `verify` skill, then the `handover` skill.
