# Zill UI blueprint

Tokens, layers and camera are in `.agents/skills/maplibre-cartographic-ui/SKILL.md`. The look is a printed
city map: warm paper, ink type, thin rules. The one bold element is the shadows moving with the sun.

## 1. Desktop (≥ 900 px wide; reference 1440×900)
```
┌──────────────────────────────────────────────────────────────┐
│ ┌ControlPanel 340┐                    ┌ComparisonCard 340┐   │
│ │ Zill           │                    │ +1 min 10 s walk │   │
│ │ zone switch    │        MAP         │ 42% less sun     │   │
│ │ presets 2×2    │                    │ exposure bars    │   │
│ │ mode           │                    │ route table      │   │
│ │ hub button     │                    └──────────────────┘   │
│ │ method link    │                                Legend     │
│ └────────────────┘  ┌──────── TimeBar ≤ 640 ───────┐         │
│                     └──────────────────────────────┘  attrib │
└──────────────────────────────────────────────────────────────┘
```
| Element | Position | Width | z |
|---|---|---|---|
| MapView | inset 0 | 100% | 0 |
| Banner | top 16, centred | ≤ 420 | 30 |
| ControlPanel | top 16, left 16; scrolls if taller than viewport minus 32 | 340 | 20 |
| ComparisonCard | top 16, right 16 | 340 | 20 |
| Legend | bottom 40, right 16 | auto | 10 |
| TimeBar | bottom 16, centred between panels | min(640, 100% − 420) | 20 |
| MethodSheet | centred dialog with scrim | 480 | 40 |

Under 1100 px wide both panels become 300. Numbers in the sketch are layout placeholders only.

## 2. Mobile (< 900 px; reference 390×844)
- Top bar, 56 px plus safe area: wordmark left, ZoneSwitch right.
- Map fills the rest.
- BottomSheet, z 20. Collapsed (about 250 px): summary line, ExposureBar (cool), TimeBar with season,
  and a "More options" button. Expanded (72dvh, scrolls): presets, mode, hub button, route table, legend,
  method link; the button reads "Fewer options". No drag gestures.
- Targets ≥ 44 px. Respect `env(safe-area-inset-*)`. Use `dvh`.

## 3. Hierarchy
```
App
├ MapView
├ Banner
├ ControlPanel (desktop) / TopBar + BottomSheet (mobile)
│  ├ ZoneSwitch ├ PresetPills ├ ModeSelector ├ HubButton └ MethodLink
├ ComparisonCard
│  ├ Headline ├ ExposureBar ×2 └ RouteTable
├ TimeBar ── SeasonToggle, SunSlider
├ Legend
└ MethodSheet
```

## 4. Props
```ts
ControlPanel({ children: ReactNode })
ZoneSwitch({ value: ZoneId; onChange(z: ZoneId): void })
PresetPills({ presets: readonly RoutePreset[]; activeId: string | null; onSelect(id: string): void })
ModeSelector({ value: RoutingMode; onChange(m: RoutingMode): void })
HubButton({ disabled: boolean; active: boolean; onPress(): void })
MethodLink({ onPress(): void })
SeasonToggle({ value: SeasonId; onChange(s: SeasonId): void })
SunSlider({ minutes: number; sunriseMin: number; sunsetMin: number; onChange(m: number): void })
TimeBar({ season; minutes; sunriseMin; sunsetMin; onSeason; onMinutes })
ComparisonCard({ mode: RoutingMode; outcome: ComparisonOutcome | null; hubRoute: HubRoute | null; isDay: boolean })
ExposureBar({ label: string; sunSec: number; shadeSec: number; acSec: number; scaleSec: number })
RouteTable({ shortest: RouteResult; cool: RouteResult })
Legend({ mode: RoutingMode })
Banner({ notice: Notice | null; onRetry?(): void })     // Notice is a union exported by ui/copy.ts
MethodSheet({ open: boolean; onClose(): void })
BottomSheet({ open: boolean; onToggle(): void; peek: ReactNode; children: ReactNode })
TopBar({ zone: ZoneId; onZone(z: ZoneId): void })
```
`scaleSec` is the longer of the two durations, so both bars share a scale. `sunriseMin`/`sunsetMin` come
from `SunCalc.getTimes`, wrapped in `engine/solar.ts` as `getDaylight(season, center)`.

Behaviour: segmented controls are radio groups; presets use `aria-pressed`; the slider is
`<input type="range" min=390 max=1110 step=5>` with `aria-valuetext` set to the clock time and a shaded
track outside daylight. The comparison card is `aria-live="polite"`. MethodSheet traps focus and closes on
Escape. Choosing a hub route replaces the comparison until a preset or map click.

## 5. Copy (exact; all in `ui/copy.ts`)
| Where | Text |
|---|---|
| Wordmark, subtitle | `Zill` / `Walk Dubai with less sun.` |
| Zones | `Dubai Marina`, `Downtown` |
| Presets heading | `Try a walk` (labels from SPEC §8) |
| Map hint | `Or click the map to set your own start and end.` |
| Modes | `Commuter`, `Rider on foot`, `Heat-sensitive` |
| Mode help | `Balances distance and shade.` / `Favours shade and passes near cooling hubs.` / `Tries to limit each stretch in direct sun.` |
| Seasons | `July 15`, `December 29` |
| Slider label | `Time of day` |
| Hub button | `Find a cooling hub` |
| Method link | `How this is calculated` |
| Headline | `{extra} longer walk` / `No extra walking` / `{extra} shorter walk` |
| Sub-headline | `{n}% less direct sun` / `{n}% more direct sun` / `Little sun on either route` |
| Table rows | `Walking time`, `Distance`, `Time in direct sun`, `Longest stretch in sun` |
| Table columns | `Shortest`, `Zill` |
| Bar legend | `Sun`, `Shade`, `Air-conditioned` |
| Cap met | `No sun stretch longer than {cap}.` |
| Cap not met (heat mode) | `No route here keeps every sun stretch under 5 min.` |
| Estimate note | `Estimated from building shadows. Not a safety guarantee.` |
| Legend | `Shortest path`, `Zill path`, `Indoor, air-conditioned`, `Building shadow`, `Cooling hub`, `Riders-only hub` |
| Loading | `Loading {zone} streets and buildings…` |
| Data error, button | `Couldn’t load {zone}. Check your connection and try again.` / `Try again` |
| Tiles down | `Background map unavailable. Routes and shadows still work.` |
| No path | `No walkable path between these points. Try another spot or a preset.` |
| Same point | `Start and end are the same spot. Pick a different end.` |
| Too far to snap | `No walkway within 150 m of that spot. Click nearer a street.` |
| No start yet | `Click the map to set your start.` / `Now click your destination.` |
| Night | `The sun is down at this time, so there is no sun to avoid.` |
| Identical | `The shortest way is already the best at this time.` |
| Link closed | `Dubai Mall Metro Link is closed until 10:00.` (after 23:00: `is closed for the night.`) |
| Noon, summer, 11:30–13:30 | `The sun is nearly overhead, so buildings give little shade.` |
| Hub result | `{name}, {duration} away` |
| Hub none | `No open cooling hub reachable from here at this time.` |
| Hub needs start | `Set a start point first.` |
| Hub popup | name; `Delivery riders only` or `Open to everyone`; amenities; `Source` link |

Durations: under 60 s `{s} s`, else `{m} min {s} s`. Distances: under 1000 m `{n} m`, else `{n.n} km`.

## 6. MethodSheet text
> Zill works out where the sun is for the date and time you pick, throws a shadow from each building in
> OpenStreetMap, and checks every few metres of each walkway.
>
> It does not know about trees, awnings, construction, humidity or air temperature. Buildings with no
> recorded height are assumed to be 14 m. Opening hours may change. Treat results as estimates.
>
> Map data © OpenStreetMap contributors. Tiles: OpenFreeMap.
