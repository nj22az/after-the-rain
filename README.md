# After the Rain — Coastal Island (Unity 6 WebGL)

Playable **Unity 6 (`6000.7.1f1`, URP `17.7.0` Forward WebGL 2)** browser edition of **After the Rain** (`Minato Shōten`, `R-WASH`, `Minato Fisheries Co-op`, `Arrival Boat Quay / Berth 01`, `Doraemon Empty Lot / 空き地`, glowing Japanese vending machines, and animated **Thuan r08** & **Ruta (Outfit 09)** with 6 real Limehouse acted Mecanim clips and 104 ARKit facial blendshapes).

- **Live Demo:** [https://nj22az.github.io/after-the-rain/](https://nj22az.github.io/after-the-rain/)
- **Retired Three.js Demo (Archived):** [branch `archive/threejs-demo`](https://github.com/nj22az/after-the-rain/tree/archive/threejs-demo) · [tag `v1-threejs-demo-retired`](https://github.com/nj22az/after-the-rain/releases/tag/v1-threejs-demo-retired)

## Controls

| Key | Action |
|---|---|
| `WASD` / Arrows | Walk (`Shift` to jog) |
| Click / Right Mouse | Look around (`Esc` unlocks cursor) |
| `E` | Interact — talk to **Thuan** / **Ruta**, buy drinks, sit on Empty Lot bench |
| `L` | Toggle **Overcast After-Rain ↔ Golden Coastal Dusk** |
| `R` | Toggle coastal rain drizzle & mist |
| `1`–`6` | Quick warp (`Minato Shōten`, `Main Street`, `R-WASH`, `Fisheries Co-op`, `Boat Quay`, `Empty Lot`) |
| `H` | Show / hide in-game HUD |

## Build Layout (GitHub Pages Compatible)

- `Build/webgl-build.loader.js` (`48 KB`)
- `Build/webgl-build.framework.js.unityweb` (`75 KB`)
- `Build/webgl-build.wasm.unityweb` (`9.4 MB`)
- `Build/webgl-build.data.part00..03` + `Build/data-manifest.json` (`164.65 MB` gzipped Unity data split into ≤ 45 MB chunks for GitHub's 100 MB per-file limit, reassembled into a Blob URL in the browser)
- `gallery/*.jpg` — 9 compressed `1280×720` Pass 11B reference stills (`1.35 MB` total)

## Local Run

Serve from any static HTTP server:

```sh
python3 -m http.server 8892
```

Then open `http://127.0.0.1:8892/`.

## Licences

- © Nils Johansson / Johansson Animation Studios. Game art, characters, and story all rights reserved.
- `ICT-FaceKit-LICENSE.txt` included for facial blendshape rig attribution.
