# Demo Script (2:30, 1080p)

## Setup checklist

- Browser at `1440×900` or `1920×1080` (clean zoom, notifications muted), opened on
  `https://zill-mocha.vercel.app` (or local `npm run preview`) with **Shade Gap** ready on
  **Dubai Marina**, `July 15`, `13:00`, `180 s` sun limit (let all 3 canopies finish animating before
  recording, or re-trigger `Marina` just after the hook).
- One terminal tab ready at the repo root for `npm test` (`78/78`).
- Browser tab open to `docs/SHADE_GAP_DIAGNOSTICS.md` and `docs/FIELD_CHECK.md` (with two Wikimedia
  Commons photos queued).
- Optional opener: 5–8 s real or clearly labelled AI Dubai midday street shot (otherwise start right
  on Marina `136`).

## Spoken script (~2:30, ~120 wpm with click pauses)

| Time | On screen / action | Voiceover |
|---|---|---|
| 0:00–0:08 | Optional Dubai sun opener, or cut straight to Marina `136`. | "In a Dubai summer, walking ten minutes from the Metro is never just about distance. It is about how long you are stuck in unbroken sun." |
| 0:08–0:35 | Default Shade Gap view (`136 -> 70 -> 94`). Point to the 3 golden canopies (`94.8 m`), click a won-back building for its witness walk. | "This is Zill. In Dubai Marina at 1 PM on July 15, 136 buildings sit within ten minutes by distance. Cap unbroken sun at three minutes, and 70 remain. Add three whole-edge canopies totalling 94.8 metres, and 94 are reachable again—24 buildings won back. Click any tower to inspect its before and after walk right on the street." |
| 0:35–1:05 | Click `Play day`, let sun sweep to `17:30` golden hour. Press `h` to hide chrome (press `o` briefly if you want a slow orbit), press `h` to restore. | "Now play the day with those three 1 PM canopies held fixed. Shadows stretch east toward half past five. Most streets fall into shade, yet the same three canopies still win back six buildings: 136 by distance, 125 without them, and 131 with them. Press H to hide the panels and read the geometry." |
| 1:05–1:30 | Switch to **Route** tab (`d2` Downtown `16:00`). Drag pin **B** slightly, toggle `Rider on foot`, click `Satellite`, then back to `Map`. | "The Route tab plans individual walks. On Downtown's Metro-to-Boulevard route, Zill walks 42 seconds longer for 71 percent less direct sun. Drag pin B and the route recalculates live. Rider mode surfaces delivery-rider rest areas listed by RTA, and Satellite flips to Esri imagery." |
| 1:30–2:00 | Show `docs/SHADE_GAP_DIAGNOSTICS.md` sweep table, then `docs/FIELD_CHECK.md` (`4/8` vs `6/8` always-shade). | "I stress-tested the assumptions. Removing default building heights moves Marina's canopy gain from 24 to 59 buildings, and the 20-to-60 metre rule stops tiny-segment gaming. Against eight public street photos, Zill matched four. Always guessing shade scores six, so it is not validation—but it exposed our 500-metre shadow cap." |
| 2:00–2:15 | Switch to terminal and run `npm test`. | "Everything runs locally inside a browser Web Worker. No backend, no runtime API keys, and an offline fallback if tiles fail. All 78 automated tests pass." |
| 2:15–2:30 | Open `Method` sheet, then hold on the clean map view. | "Buildings stand in for destinations, not people, and Zill estimates direct sun only—not air temperature or safety. AI tools helped build it, and the repository discloses exactly how." |

## Notes before recording

- Do **not** attribute the UAE midday outdoor work ban (`12:30–15:00`, `15 June–15 September`) to
  RTA; if mentioned in Q&A, attribute it to **MoHRE**.
- Keep `d2`'s caveat handy for Q&A: `Commuter` also achieves a `31 s` longest stretch on `d2`, while
  `d4` at `12:25` (`518 s` → `283 s`, `+25%` total sun) and `m4` at `16:00` (`185 s` → `132 s` →
  `65 s`, `+7%` total sun) show the sun-streak cap directly.
