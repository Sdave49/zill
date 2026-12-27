---
name: maplibre-cartographic-ui
description: MapLibre GL JS setup, layer order, live slider updates, design tokens and layout for Zill. Use for any work in src/map/, src/ui/ or src/index.css.
---
# Map and UI

Full layout, copy and component props are in `docs/UI_BLUEPRINT.md`. This skill is the mechanics.

## Setup (maplibre-gl 5.24.1)
```ts
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
```
Style: `https://tiles.openfreemap.org/styles/positron` (no key). Create the map once in an effect and
remove it in cleanup (React StrictMode mounts twice). Keep the instance in a ref, never in state.

If the style fails to load within 6 s, call `setStyle` with a local style holding one `background`
layer of `#F7F5F0`, add the Zill layers again and show the tiles banner. Routing must work without tiles.

Attribution control stays visible: OpenFreeMap, OpenMapTiles, © OpenStreetMap contributors.

## Layers
After style load, hide basemap layers whose `source-layer` is `building`. Add shadows and extrusions
**before the first symbol layer** so street names stay readable; add the rest on top. Bottom to top:

| # | layer id | type | source | paint |
|---|---|---|---|---|
| 1 | (basemap) | | | |
| 2 | `zill-shadows` | fill | `zill-shadows` | `#16243A`, opacity 0.22 |
| 3 | `zill-buildings` | fill-extrusion | `zill-buildings` | `#DDD8CC`, height `['get','h']`, opacity 0.85 |
| 4 | `zill-shortest` | line | `zill-shortest` | `#D9532F`, width 4, dasharray [2,1.5] |
| 5 | `zill-cool-casing` | line | `zill-cool` | `#FFFDF9`, width 9 |
| 6 | `zill-cool` | line | `zill-cool` | by `kind`: sun/shade `#0D9488`, ac `#0284C7`; width 6 |
| 7 | `zill-ac-stripe` | line | `zill-cool`, filter `kind == ac` | `#FFFDF9`, width 2 |
| 8 | `zill-hubs` | circle | `zill-hubs` | radius 7, fill `#0284C7`, stroke 2 `#FFFDF9` (riders: fill `#1C2430`) |
| 9 | start / end | DOM `Marker` | | 28 px discs "A" and "B" |

Shadow opacity is 0.22 per polygon because overlaps compound; two overlaps read near the 0.38 token.
The white stripe on AC segments keeps them distinct from teal for colour-blind users.

## Live updates
- Add each GeoJSON source once. Update only with `(map.getSource(id) as maplibregl.GeoJSONSource).setData(fc)`.
  Never remove and re-add sources or layers on change.
- Slider: step 5 minutes. On input, store the value in a ref and schedule one `requestAnimationFrame`;
  if a frame is already queued, do nothing. The frame computes sun, shadows, comparison and calls setData.
- Shadow FeatureCollections are memoised per `season|minutes`.
- Buildings are set once per zone.
- Zone change: `flyTo` then swap data. Honour `prefers-reduced-motion` with `jumpTo`.

## Camera
| zone | center | zoom | pitch | bearing |
|---|---|---|---|---|
| marina | 55.1392, 25.0765 | 15.2 | 50 | -20 |
| downtown | 55.2747, 25.1975 | 15.4 | 50 | 0 |

`maxBounds` = zone bbox widened 0.01 degrees. After choosing a preset, `fitBounds` the cool route with
padding that clears the open panels.

## Tokens (`src/index.css`)
```css
@import "tailwindcss";
@theme {
  --color-ground: #F7F5F0;
  --color-panel: rgb(255 253 249 / 0.94);
  --color-line: #E5E2D9;
  --color-ink: #1C2430;
  --color-muted: #555F6E;
  --color-oasis: #0D9488;
  --color-oasis-ink: #0F6B63;
  --color-indoor: #0284C7;
  --color-indoor-ink: #036597;
  --color-shade: #3F5270;
  --color-sun: #E8A33D;
  --color-shortest: #D9532F;
  --color-shortest-ink: #A93B1B;
  --font-sans: "Inter", system-ui, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, monospace;
}
```
The `-ink` colours are for text; the plain ones are for lines and fills (small text in them fails contrast).

Spacing steps 4, 8, 12, 16, 24. Panel: 1px `line` border, radius 10, `backdrop-blur-sm`,
shadow `0 1px 2px rgb(28 36 48 / 0.08)`. Controls radius 6. Body 14/20, secondary 12/16, headline
numbers 28/32 mono `tabular-nums`. Weights 400, 500, 600 only. Visible 2px `oasis` focus ring on every control.
