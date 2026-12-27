---
name: hackathon-qa-gate
description: Release gate for Zill. Use before any push to main, before any Vercel deploy, and when asked to check, audit or harden the app.
---
# QA gate

Run in order, stop at the first failure, fix the cause, start again.

## Commands (PowerShell)
```powershell
npm ci
npm run verify
npm run audit
Get-ChildItem public\data\*.json | Select-Object Name, Length
Get-ChildItem dist\assets | Sort-Object Length -Descending | Select-Object Name, Length
npm run preview
```
Budgets: each data file ≤ 1,500,000 bytes. Total JS in `dist/assets` ≤ 1,600,000 bytes uncompressed
(MapLibre is most of it). If over, report the list; do not add a plugin without asking.

## Browser checks (built preview, then the Vercel URL)
Use Antigravity's browser. At 1440×900 and 390×844:
1. Console has no errors or warnings from app code.
2. Reload keeps working; a hard refresh has no 404 (network tab).
3. Every button, pill, toggle and link does something visible. Click all of them once.
4. All 8 presets give a route. None shows NaN, Infinity, "-0" or an empty value.
5. Drag the slider end to end in both seasons, both zones: no freeze, night state appears in December.
6. Downtown at 09:00 shows the Metro Link closed notice; at 16:00 it is usable.
7. Block `tiles.openfreemap.org` and reload: routes and shadows still work.
8. Block `/data/marina.json`: error state with a working "Try again".
9. Keyboard only: reach and operate every control. Arrow keys move the slider.
10. No horizontal scroll at 390 px.

## Sweep
Search `src/` for TODO, FIXME, `any`, unused exports, commented-out blocks, "lorem", "coming soon".
Report each finding and each check as pass or fail with evidence. An unrun check is "not run", never "pass".
