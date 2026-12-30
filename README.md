# After the Rain — Coastal Island (Three.js r179)

Live playable web & iOS build of **After the Rain**, set in a rural Japanese coastal harbour town. Ported from `Unity-Coastal-Island-R01` Pass 14 into progressive-streaming **Three.js r179** (WebGL 2 + `EXT_meshopt_compression` + WebP + HDRI IBL) so desktop Safari and iOS Safari boot smoothly without Unity WebGL's 210 MB memory spike.

- **Play live:** https://nj22az.github.io/after-the-rain/
- **Prior Unity WebGL Pass 14 archive:** branch `archive/unity-webgl-pass14` / tag `v2-unity-webgl-pass14`
- **Original Three.js prototype archive:** branch `archive/threejs-demo` / tag `v1-threejs-demo-retired`

## Controls

- **`WASD` / Arrow Keys** — Walk (`Shift` to jog) · **Touch joystick** on mobile/iOS
- **Click & drag** — Look around
- **`E`** — Interact (**Talk to Thuan** / **Talk to Ruta**, buy drinks at vending machines, sit at Empty Lot)
- **`L`** — Toggle **Overcast After-Rain ↔ Golden Coastal Dusk**
- **`R`** — Toggle **Coastal Rain ↔ Clearing** (Ruta hurries under the Ferry Waiting Shelter!)
- **`1`** Shop · **`2`** Main Street · **`3`** `R-WASH` Laundry · **`4`** Fisheries Co-op · **`5`** Arrival Boat Quay · **`6`** Empty Lot (`空き地`)
- **`H`** — Hide/show HUD

## Asset Attribution & Clean Redistribution

- Zero paid Unity Asset Store source files (`.fbx`, `.blend`, or `IndustrialHarbour` textures) are included in this repository. Exterior harbour shells (`West_Brick_Warehouse`, `East_Fisheries_Coop`, seawall, guardrails, streetlamps, bulk fuel tank, concrete barriers, dumpsters, and pallets) are rebuilt procedurally in Three.js PBR code.
- Characters include `ICT-FaceKit` ARKit blendshapes — see [ICT-FaceKit-LICENSE.txt](./ICT-FaceKit-LICENSE.txt).
