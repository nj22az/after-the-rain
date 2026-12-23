# After the Rain — Three.js Browser Edition

Walkable Three.js WebGL 2 port of **After the Rain** (`Minato Shōten` & coastal village district), playable in desktop browsers and mobile Safari on iPhone and iPad.

- **Live Demo:** [https://nj22az.github.io/after-the-rain/](https://nj22az.github.io/after-the-rain/)
- **Studio Page:** [https://nj22az.github.io/animation-studio/](https://nj22az.github.io/animation-studio/)

## Features

- **Apple iOS / visionOS Frosted Glass HUD:** True optical glass capsules (`backdrop-filter: blur(22px)`), `22px`-radius modal sheets, `#2C2C2E` inset-grouped product cards, and responsive desktop + touch layout.
- **Precision `1,731`-Object Crosshair Identification:** Dynamically identifies every individual placed 3D product (`1,651` SKUs across shelves, tables, and inside open coolers), all 15 posters and window cards, the live-ticking Showa railway wall clock, Elisabeth’s framed office portraits, Register MTR-421, Hoshimaru HP-30 hot-water pot, hinged Cooler Doors `1–6`, sliding Storefront Doors, walking Sue & Elisabeth, and outdoor village landmarks.
- **3D Item `360°` Studio & Carry-in-Hand:** Lift any of the 41 multi-material products in front of the camera to rotate `360°`, pinch/scroll zoom, add to bag, or carry in hand while walking.
- **Full Walkable Coastal Village Loop:** Step from Minato Shōten through the Side Delivery Alley to the Back Lot & Bottle Crates, down the 4.2 m lane to the Rear Rice Fields (`←青田`), or along Main Street past Elisabeth’s `R-WASH` Coin Laundry to the Minato Ferry Quay (`渡船待合所`).
- **3D Spatial WebAudio & Music:** HRTF spatialized chiller hum, live quartz clock second-hand tick, entrance bell chime, harbour water, cicadas, surface footsteps, built-in Fender Rhodes & vibraphone soundtrack, and local audio track player.
- **In-World Pocket Camera:** `24 / 35 / 50mm` lenses, `Natural / Sepia / Mono B&W / Cyanotype` film looks, `3×3` grid, local browser album, and 1-tap PNG download.

## Local Run

Serve from any static HTTP server (ES modules + `fetch` require HTTP, not `file://`):

```sh
python3 -m http.server 8890
```

Then open `http://127.0.0.1:8890/`.

## Credits & Third-Party Licences

- © Nils Johansson / Johansson Animation Studios. Game art, characters, and story all rights reserved.
- `three.js` (MIT) and `meshoptimizer` decoder (MIT) vendored in `vendor/` with their licence texts.
