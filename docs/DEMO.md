# Demo Script (2:30, 1080p)

## Setup checklist

- Browser at `1440×900` or `1920×1080` (clean zoom, notifications muted), opened on the running
  `feat/shade-gap` preview (or deployed build) with **Shade Gap** ready on **Dubai Marina**,
  `July 15`, `13:00`, `180 s` sun limit, budget `3`, and the 6-hour stress chart finished
  (`136 / 70 / 94`, `Total 94.8 m`).
- One terminal tab ready at the repo root for `npm test` (`98/98`).
- Browser tab open to `docs/SHADE_GAP_DIAGNOSTICS.md` and `docs/FIELD_CHECK.md`.
- Optional opener: 5–8 s real or clearly labelled AI Dubai midday street shot (otherwise start
  directly on Marina `136`).

## Spoken script (2:30, ~300 words, ~120 wpm with click pauses)

| Time | On screen / action | Voiceover |
|---|---|---|
| 0:00–0:08 | Optional Dubai sun opener, or cut straight to Marina `136`. | "In a Dubai summer, a ten-minute walk from the Metro is never just about distance. It is about how long you spend in unbroken sun." |
| 0:08–0:35 | Default Shade Gap view (`136 / 70 / 94`, `94.8 m`, marginal `59`, `16`, `16 /100 m`). Toggle budget `1` (`82`) -> `5` (`106`) -> `3` (`94`). | "This is Zill. In Dubai Marina at 1 PM on July 15, 136 buildings sit within ten minutes by distance. Cap unbroken sun at three minutes, and 70 remain. Three canopies totalling 94.8 metres bring 94 back—24 buildings regained. Step the budget from one to five to weigh extra coverage against length." |
| 0:35–1:00 | Click `×` on Canopy #1 (`136 / 70 / 96`, `+2 buildings vs. open plan`, dashed slate cue), click `Reset`, toggle `Runner-ups` briefly on then off. | "Real streets have constraints, so block Canopy one. The solver reroutes and actually hits 96 buildings—two more than the open plan, using 101.9 metres. That shows greedy placement is not globally optimal. Runner-ups show dotted alternatives scored on top." |
| 1:00–1:25 | Point to 6-hour stress chart in timeline, switch to **Downtown** (`73 / 55 / 68`), click `08*` bar (`13 / 13 / 13`, assumed hours note). | "The timeline sweeps those same canopies across six hours. In Downtown at 1 PM, three canopies reach 68 buildings. Click 8 AM and reach drops to 13, flagged because assumed indoor opening hours close 2,715 Metro Link segments." |
| 1:25–1:45 | Return to **Marina** `13:00`, click `Play day` to `17:30` (`136 / 125 / 131`, `×` disabled), press `h` briefly to show clean geometry, restore. | "Play the day with Marina's 1 PM canopies held fixed. At half past five, long shadows cover most streets, yet those three canopies still win back six buildings: 136 by distance, 125 without them, 131 with them." |
| 1:45–2:05 | Switch to **Route** tab (`d2` Downtown `16:00`), toggle `Satellite` then back to `Map`. Return to Shade Gap, mention `Copy link` and `GeoJSON · CSV · Brief`. | "The Route tab plans single walks: Downtown's Metro-to-Boulevard walk takes 42 seconds longer for 71 percent less direct sun. Flip to Satellite, copy a shareable link, or export GeoJSON, CSV, and a printable brief with all assumptions attached." |
| 2:05–2:20 | Open `docs/FIELD_CHECK.md` (`4/8` vs `6/8`) and terminal running `npm test`. | "Against eight public street photos, Zill matched four, below always guessing shade at six—so it is a diagnostic, not validation. Everything runs locally in a browser Web Worker, and all 98 tests pass." |
| 2:20–2:30 | Open `Method` sheet briefly, hold on clean map. | "Buildings stand in for destinations, not people, and Zill estimates direct sun only—not temperature or safety. AI tools helped build it, and the repo discloses how." |

## Notes before recording

- Do **not** attribute the UAE midday outdoor work ban (`12:30–15:00`, `15 June–15 September`) to
  RTA; if mentioned in Q&A, attribute it to **MoHRE**.
- Mention `d2`'s caveat if asked: `Commuter` also achieves a `31 s` longest stretch on `d2`, while
  `d4` at `12:25` (`518 s` → `283 s`, `+25%` total sun) and `m4` at `16:00` (`185 s` → `132 s` →
  `65 s`, `+7%` total sun) isolate the sun-streak cap.
- Mention the Marina `13:00` reference height sweep if asked (`+24` at `0.5×–1.5×` default heights,
  `+59` with default-height buildings removed).
