# Open Street-Level Imagery Shadow Check

Zill's shadow engine was checked against **8 public, geotagged, daytime street-level photographs**
from Wikimedia Commons (4 in Dubai Marina, 4 in Downtown Dubai), spanning 2018–2025 across morning,
midday, and late-afternoon sun angles in both winter and summer. No personal field photography was
used.

Antigravity (AI) selected the 8 Wikimedia Commons photos and proposed the initial sun/shade labels
from thumbnails during Phase 6. The project owner (Sneh Dave) opened all 8 Wikimedia Commons photo
links himself to review and confirm each sun/shade label. No observation was dropped or replaced
after seeing the engine's prediction.

## Timestamp verification

Wikimedia Commons photos often carry no `OffsetTimeOriginal` tag, and travelling photographers
sometimes leave camera clocks in their home timezone. To guard against mis-tagged timestamps:

- **6 of 8 photos** had camera `DateTimeOriginal` cross-checked against satellite `GPSTimeStamp`
  (UTC). Five matched Dubai time (`+04:00`) exactly within seconds.
- On the Dubai Mall Fountain Plaza photo (`File:Dubai,_dubai_mall,_veduta_dalla_piazza_delle_fontane_04.jpg`),
  the camera clock read `12:13:38` while `GPSTimeStamp` read `10:13:25Z` (European `+02:00` clock).
  `tests/fixtures/field-observations.json` uses the exact GPS UTC instant (`2023-11-13T10:13:25Z`,
  i.e. `14:13:25+04:00`), confirmed by the visible solar disc over the fountain and shadows pointing
  northeast.
- **2 of 8 photos** lacked a usable `GPSTimeStamp` (`Dubai_Marina_03.jpg` had none;
  `Nice_Photo_of_a_person_in_a_Dubai_park_near_Bursh_Khalifajpeg.jpg` carried a stale `20:00:00`
  tag). Both were verified geometrically using their EXIF `GPSImgDirection` compass bearing against
  the sun azimuth and visible shadow/lighting directions at `+04:00`.
- Two additional candidate photos discovered during screening were excluded **before** running the
  engine because their clocks failed verification:
  - `File:Dubai-03_(48393222446).jpg` (`DateTimeOriginal` `08:09:02` vs GPS UTC `06:09:02`, UTC+2).
  - `File:The_Dubai_Fountain_(3).jpg` (no GPS clock; long railing shadows contradicted an `81.7°`
    July noon altitude).

## Results (`npm run fieldcheck`)

Command: `npm run fieldcheck` (dataset built 2026-12-27).

| Instant | Zone | Place | Lat, Lng | Sun Az (°) | Sun Alt (°) | Observed | Predicted | Match | Source |
|---|---|---|---|---:|---:|---|---|---|---|
| `2024-01-11T09:10:06+04:00` | marina | Dubai Marina sidewalk near City Premiere | `25.080961, 55.145636` | 130.2 | 23.0 | shade | sun | no | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:PXL_20240111_051006166.jpg) |
| `2019-12-02T16:46:58+04:00` | marina | Marina Walk near Marina Mall | `25.081667, 55.144444` | 241.3 | 7.9 | shade | sun | no | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Dubai_Marina_near_Marina_mall_01.jpg) |
| `2018-01-21T10:33:09+04:00` | marina | Dubai Marina tramway corridor | `25.069944, 55.134778` | 144.9 | 36.7 | shade | sun | no | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:UAE_Dubai_Marina_img2_asv2018-01.jpg) |
| `2020-02-03T13:06:05+04:00` | marina | Marina Walk waterfront promenade | `25.083617, 55.144475` | 191.7 | 47.5 | sun | sun | yes | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Dubai_Marina_03.jpg) |
| `2025-07-10T16:27:46+04:00` | downtown | Dubai Trolley stop, Mohammed Bin Rashid Blvd | `25.191447, 55.276025` | 280.5 | 34.7 | shade | shade | yes | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Dubai_Trolley_parked.jpg) |
| `2022-07-02T15:22:48+04:00` | downtown | Street 346 sidewalk, Downtown Dubai | `25.192053, 55.268120` | 276.7 | 49.1 | shade | shade | yes | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Scooter-sharing_systems,_Dubai_152246.jpg) |
| `2023-11-13T10:13:25Z` | downtown | Dubai Mall Fountain Plaza | `25.196947, 55.276533` | 219.6 | 36.5 | sun | shade | no | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Dubai,_dubai_mall,_veduta_dalla_piazza_delle_fontane_04.jpg) |
| `2024-05-26T15:26:10+04:00` | downtown | Burj Park walkway beside Dubai Opera | `25.196811, 55.272725` | 275.0 | 46.4 | shade | shade | yes | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Nice_Photo_of_a_person_in_a_Dubai_park_near_Bursh_Khalifajpeg.jpg) |

**Hit rate: 4/8 (50.0%)** — Downtown Dubai 3/4, Dubai Marina 1/4. Because **6 of 8 photos show
shade**, always guessing `"shade"` would score **6/8**, above Zill's **4/8**. This check does not
validate accuracy.

A local test with `SHADOW_CAP_M = 2000` flipped only the Marina Mall miss (`5/8`). The shipped cap
remains `500` and the reported result remains `4/8`.

## Diagnosis of all 4 misses

1. **Marina Walk near Marina Mall (`shade` observed, `sun` predicted) — `SHADOW_CAP_M` cutoff:**
   At `7.9°` altitude and `241.3°` azimuth, an uncapped `180 m` tower (`way/196657170`) sitting
   `716.8 m` along the sun ray casts a `1,297.2 m` shadow that reaches the promenade (with
   `way/196657219` at `968.5 m` / `160.93 m` and `way/196657162` at `1,006.1 m` / `213.19 m` behind
   it). Zill intentionally caps shadows at `SHADOW_CAP_M = 500 m` for speed and query bounds, so the
   tower's shadow stops `216.8 m` short of the pin. The photo's EXIF coordinate is also rounded to
   the nearest arcsecond (`25°04'54"N, 55°08'40"E`).
2. **Dubai Mall Fountain Plaza (`sun` observed, `shade` predicted) — likely cause: GPS drift into building footprint:**
   The EXIF GPS pin (`25.196947, 55.276533`) falls `15.5 m` **inside** `relation/18195959` (the
   `20 m` tall Dubai Mall podium footprint) rather than on the open sunlit waterfront plaza beside
   it. Because the sun ray hits the outer wall at `15.5 m` (`< 27 m` shadow length), the engine
   classifies the interior point as shaded.
3. **Dubai Marina sidewalk near City Premiere (`shade` observed, `sun` predicted) — likely cause: urban canyon gap / default height:**
   Along the `130.2°` sun ray, the nearest intersecting building in `marina.json` is
   `way/242907604` at `199.7 m` with the `14 m` default height (a building at that distance would
   need to be `85 m` tall to shade the pin). An `82 m` tower (`way/196657184`, nearest vertex
   `16.1 m` away, centroid at `181°` bearing) sits immediately south of the pin, so small phone GPS
   drift in the tower canyon or an unmeasured building across the road leaves the ray passing through
   the street gap.
4. **Dubai Marina tramway corridor (`shade` observed, `sun` predicted) — likely cause: street gap / south bbox proximity / diffuse light:**
   No building intersects the `144.9°` ray within `500 m` in `marina.json`. The pin sits `328 m`
   north of the southern dataset boundary (`25.067°`), and the nearest southern building
   (`way/194874890`, `61.5 m`, centroid at `171°` bearing) lies east/west of the ray. The photo also
   shows bright clouds reflected in the tram windshield and diffuse lighting on street level.

## Caveats and limits of this check

- **Small sample (n = 8) and majority-shade baseline.** 6 of 8 photos show shade, so always guessing
  `"shade"` would score `6/8`, above Zill's `4/8`. Treat `4/8 (50.0%)` as a smoke test showing
  concrete failure modes, not a statistical accuracy benchmark. This check does not validate
  accuracy.
- **Phone GPS accuracy in urban canyons.** High-rise glass facades in Marina and Downtown routinely
  shift EXIF coordinates by 10–30 m, enough to cross a narrow street shadow edge or land inside a
  mall podium (as seen at Dubai Mall Fountain Plaza).
- **Default building heights.** `62.23%` of Marina footprints (`654/1,051`) and `53.46%` of
  Downtown footprints (`556/1,040`) use the `14 m` fallback height because OpenStreetMap lacks a
  `height` or `building:levels` tag.
- **Fixed `500 m` shadow cap.** At very low winter sun angles (`< 10°`), tall towers beyond `500 m`
  cast longer shadows than `SHADOW_CAP_M` allows (directly observed at Marina Walk near Marina
  Mall).
- **EXIF clocks and photo age.** Cameras without satellite-synced clocks can drift or hold home
  timezones, and older photos (2018–2020) may predate newly constructed towers present in the
  2026-12-27 OpenStreetMap extract.
- **Unmodelled obstructions.** Trees, awnings, skybridges, elevated viaducts, clouds, and
  construction hoarding are not represented in the shadow model.
