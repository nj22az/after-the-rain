# After the Rain — Coastal Island (Three.js r179 + Marine Electrical School V4.1)

Live playable web & iOS build of **After the Rain**, featuring the rural Japanese coastal harbour town and the newly integrated **Marine Electrical School** (`港町舶用電気学校`) classroom & stocked workshop on **W2 / Main Street** west of `West_Brick_Warehouse`.

- **Play live:** https://nj22az.github.io/after-the-rain/
- **Prior pre-school Three.js archive:** branch `archive/threejs-r01-pre-school` / tag `v3-threejs-r01-pre-school`
- **Prior Unity WebGL Pass 14 archive:** branch `archive/unity-webgl-pass14` / tag `v2-unity-webgl-pass14`
- **Original Three.js prototype archive:** branch `archive/threejs-demo` / tag `v1-threejs-demo-retired`

## Controls

- **`WASD` / Arrow Keys** — Walk (`Shift` to jog) · **Touch joystick** on mobile/iOS
- **Click & drag** — Look around
- **`E`** — Interact (**Talk to Thuan** / **Talk to Maggie**, open/close **Workshop oak door**, inspect **SIM24V Multimeter & TP1–TP6** de-energised demo points, buy drinks at vending machines, sit at relocated Empty Lot)
- **`L`** — Toggle **Overcast After-Rain ↔ Golden Coastal Dusk**
- **`R`** — Toggle **Coastal Rain ↔ Clearing** (Maggie hurries under the Ferry Waiting Shelter!)
- **`1`** Shop · **`2`** Main Street · **`3`** `R-WASH` Laundry · **`4`** Arrival Boat Quay · **`5`** Empty Lot (`空き地`) · **`6`** Marine Electrical School
- **`H`** — Hide/show HUD

## Sakura Shōten delivery

Ask Thuan for the warm buns at the shop, then find Maggie by the quay and give them to her. The optional errand lasts for the current page visit and starts over on reload.

## Dialogue

Thuan works at Minato Shōten. Maggie waits near Berth 01. Each has three English voice clips in `assets/audio/dialogue/`, generated with Sound for the greeting and two answers in `src/actors.js`. Voice starts on with the first conversation. Switching it off keeps captions and remembers the preference locally. Switching it back on replays the current line. The original model filename `ruta.glb` stays unchanged to preserve the approved binary.

## Scope & Attribution

- **School asset:** Unmodified `Marine Electrical School - Three.js V4.1 Optimized.glb` (`17,352,560` B, SHA-256 `4ffa80b36d6c5c7d4a76620307b33328ba9993f5e2e897c40590810aae19ee8c`), lazy-loaded on approach and culled when far from the building.
- **No private teaching material / no live electrical instructions / no avatar placeholders:** The `SIM24V` bench and `TP1–TP6` jacks are strictly de-energised classroom scenery. Neil Smith / Ruth Harris avatars remain separate pending vetted rig/clothing exports.
- **No paid Unity Asset Store source files:** Exterior harbour shells and the school exterior facade are built procedurally in Three.js PBR code.
- **Characters:** Includes `ICT-FaceKit` ARKit blendshapes — see [ICT-FaceKit-LICENSE.txt](./ICT-FaceKit-LICENSE.txt).
