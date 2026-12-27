---
name: spatial-shadow-engine
description: Math and algorithms for sun position, building shadows, edge shade sampling, the A* router with a sun-streak cap, and performance. Use for any work in src/engine/ or its tests.
---
# Spatial shadow engine

The hard logic is already written and tested in `references/engine-core.ts`. Port it; do not rewrite it.

## 1. Time
Dubai is UTC+4 all year.
```ts
dubaiDate(y, m, d, minutes) = new Date(Date.UTC(y, m - 1, d, 0, 0) + (minutes - 240) * 60000)
```
`summer` = 2027-07-15, heatScale 1.0. `winter` = 2026-12-29, heatScale 0.4 (both weekdays).

## 2. Sun
`SunCalc.getPosition(date, lat, lng)` (suncalc 2.x) gives `{ altitude, azimuth }` in degrees,
azimuth clockwise from north. `isDay = altitude > 0`. Use the zone centre.

## 3. Projection (local metres, origin = zone centre)
```
M = 111319.49
x = (lng - lng0) * M * cos(lat0 in radians)
y = (lat - lat0) * M
```

## 4. Shadow
```
L  = min(h / tan(max(alt, 5 deg)), 500)
dx = -sin(az) * L      (east component)
dy = -cos(az) * L      (north component)
```
Worked checks for h = 30 m (assert sign, and values within 3 m using real suncalc):

| Dubai time | sun az / alt | dx | dy | shadow points |
|---|---|---|---|---|
| Jul 15 09:00 | 83 / 43 | -32 | -4 | west |
| Jul 15 16:00 | 278 / 41 | +34 | -5 | east |
| Jul 15 12:25 | 178 / 86.5 | 0 | +2 | almost nothing |
| Dec 29 09:00 | 131 / 21 | -58 | +50 | northwest |
| Dec 29 16:30 | 236 / 13 | +110 | +73 | northeast |

Never assert "strictly west" or "strictly east": only the sign of dx is fixed (morning negative,
afternoon positive). These numbers came from an independent low-precision solar formula.

## 5. Shade test
- **Routing** uses `isShadedBy` (exact for concave footprints).
- **Drawing** uses `convexHull(footprint ∪ footprint+offset)`. It over-draws notches slightly; that is fine.
- Index footprint bounding boxes in one `RBush` when a zone loads. Never rebuild it per time step.
  For a sample p, search the box spanning p and `p - shadowOffset(maxHeightInZone)`, then test candidates.
- Sun below horizon: every sample is not sunny; irradiance 0.

## 6. Edge sampling
`n = max(1, ceil(lengthM / 6))`, sample i at fraction `(i + 0.5) / n` from node a.
`indoor-ac` and `covered`: all not sunny, no building test. Reverse direction = reversed sample array.
Compute exposure **lazily, only for edges the search touches**, cached per `season|minutes`
(keep the last 24 keys).

## 7. Cost and heuristic
```
irradiance  = isDay ? heatScale * (0.35 + 0.65 * sin(alt)) : 0
sunFraction = sunSec / (lengthM / 1.35)
cost = lengthM * (1 + sunPenalty * irradiance * sunFraction)
              * (indoor-ac ? acMultiplier : 1) * (nearHub ? hubMultiplier : 1)
h(n) = 0.999 * straightLine(n, goal) * acMultiplier * hubMultiplier   (0.999 absorbs length rounding)
```
The multipliers in `h` are not optional: without them the heuristic overestimates and A* returns
wrong routes. Closed indoor edges are removed from the adjacency for that time.

| mode | sunPenalty | acMultiplier | hubMultiplier | streakCapsSec |
|---|---|---|---|---|
| commuter | 1.2 | 0.85 | 1 | [Infinity] |
| rider | 1.8 | 0.80 | 0.85 | [Infinity] |
| heat | 3.5 | 0.70 | 1 | [90, 180, 300, Infinity] |

`nearHub`: edge midpoint within 40 m of a hub that is open, in season, and allowed for the mode
(`riders` hubs only in rider mode). These weights are design choices, not physiology.

## 8. compareRoutes
1. `shortest` = search with penalty 0, both multipliers 1, no cap. Same open edges as `cool`.
2. For each cap in the mode's list: `r = search(cap)`. Accept the first with `r.length <= 1.6 * shortest.length`.
3. If none: search uncapped with `sunPenalty` halved, up to 3 times, until within 1.6.
4. If still none, `cool = shortest`.
5. `streakCapSec` = the accepted finite cap, else null.
6. `sunReductionPct = shortest.sunSec < 10 ? null : round((1 - cool.sunSec / shortest.sunSec) * 100)`.
7. `identical` = same node sequence. `extraSec = cool.durationSec - shortest.durationSec`.

Stats come from the samples, not the cost. `longestSunSec` uses the same lead/trail/run algebra as the
search, over the whole path. `runs` merges consecutive samples: indoor-ac → `ac`, sunny → `sun`,
everything else → `shade`; split an edge at sample boundaries.

Snap: nearest node by local distance, reject beyond 150 m. Same node → `same-point`.
Nearest hub: `searchPath` with all eligible hub nodes as goals and `heuristic = () => 0`, no cap.

The capped search is loop-free, which makes it exact in all but rare cases (under 0.1% on random
graphs). The cap ladder absorbs a miss.

## 9. Required tests
- solar: the five rows in §4.
- shadow: convex square, ray test equals hull test on 2,000 seeded points; U-shaped footprint notch
  `[15,20]` with az 0, alt 60, h 4 is sunny.
- exposure: samples `[1,1,0,1,1]` over 67.5 m → sunSec 40, lead 20, trail 20, maxRun 20, allSun false.
- search: 2,000 seeded 7-node graphs vs exhaustive DFS. Never breaks the cap, never repeats a node,
  matches the optimum in ≥ 99% of feasible cases; 100% when uncapped.
- heuristic: a fixture where an AC detour is optimal only if `h` includes the multipliers.
- performance: 6,400-node grid, one search. Log the time; fail above 150 ms.

## 10. Frame budget
Target: shadows + compare under 50 ms on the real zones. If a preset measures higher, redraw shadows
every animation frame and recompute routes on an 80 ms trailing throttle. Measure with `performance.now()`
in the audit test; report the number, never claim it unmeasured.
