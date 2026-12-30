# Handover — After the Rain (`R02-School`, Three.js r179)

- **Date:** 30 December 2026
- **Source Build:** `/Volumes/Development/Builds/AfterTheRain/ThreeJS-Coastal-Island-R02-School/app/`
- **V4.1 School Asset:** `assets/models/marine_electrical_school_v4_1.glb` (`17,352,560` B, SHA-256 `4ffa80b36d6c5c7d4a76620307b33328ba9993f5e2e897c40590810aae19ee8c`, 171 draw calls, 359,495 tris, 0 Khronos validator errors/warnings).
- **W2 Placement Decision:** East parcel (`X = 37.6..52.0`) only offers `14.4 m` clear width west of `Trigger_Motorway_SoftBoundary (X = 53.0)`, which cannot fit the `16.145 m` V4.1 interior + `0.28 m` exterior shell (`16.71 m`). **W2 (Main Street immediately west of `West_Brick_Warehouse`)** provides `21.24 m` flat width (`X = -50.0 .. -28.76`):
  - School root (unrotated, scale 1): Three.js `(-36.50, 0.12, -11.90)` (`uX = -36.50, Y = +0.12, uZ = +11.90`).
  - Exterior shell world bounds: `X[-48.05, -31.34]` (`16.71 m`), `uZ[+6.22, +17.58]` (`11.36 m`), floor `Y = +0.12 m`.
  - Clearances: `2.58 m` clear alley to `West_Brick_Warehouse` (`Parked_CoveredCar` relocated to `(-30.1, 0.08, 22.0)`), `4.02 m` wide sidewalk forecourt north of `Main_Coastal_Road`, `10.22 m` south of forest understory, `1.95 m` clear west flat shelf (`6.45 m` east of west boundary).
  - Relocated **`Doraemon_Akichi_EmptyLot` (`空き地`, `13.4 × 12.8 m`)** intact to East parcel `X[+37.6, +51.0], uZ[+4.2, +17.0]` (`+83.8, +0.4` shift including fence, earth slab, `dokan` pipes, sign, bench, clutter, fireflies, and `6 Lot` warp).
- **Features & Verification:**
  - Lazy loading (`dist < 28 m` or `7 School`) + far visibility culling (`dist < 42 m`).
  - Detailed coastal exterior shell matching harbour style (`MARINE ELECTRICAL SCHOOL • 港町舶用電気学校`), aligned clear East/North window bands, unobstructed open South doorway, canopy knee braces seated back into wall, real PolyHaven shrubs.
  - Authored `Classroom_Safe_Spawn`, `Workshop_Portal_Threshold`, animated **`WORKSHOP_PORTAL_-_hinged_oak_door`** (`+83°` open ↔ `-90°` closed with `0.50 m` dynamic collider verified blocking stepped walks at `-89.3°`), and `SIM24V_MULTIMETER_PICKUP_ANCHOR` + `TP1..TP6` de-energised scenery inspections.
  - Chrome Metal WebGL2 QA: `0` desktop console errors, `0` desktop 404s, `0` mobile console errors, `0` mobile 404s; `72` draw calls inside classroom on `390×844` mobile with clean non-overlapping touch joystick & scrollable HUD.
- **Archives Preserved:** `archive/threejs-r01-pre-school` (`v3-threejs-r01-pre-school`), `archive/unity-webgl-pass14` (`v2-unity-webgl-pass14`), `archive/threejs-demo` (`v1-threejs-demo-retired`).
- **Scope Preserved:** Zero private teaching/research materials, zero raw paid Asset Store assets, zero Neil/Ruth avatar replacements.
