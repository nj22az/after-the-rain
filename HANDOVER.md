# Handover — After the Rain (Three.js r179 Port)

- **Date:** 30 December 2026
- **Source Build:** `/Volumes/Development/Builds/AfterTheRain/ThreeJS-Coastal-Island-R01/app/`
- **What Changed:** Replaced the `210.8 MB` Unity WebGL bundle (which triggered Safari's `TypeError: undefined is not an object (evaluating 't.subarray')` worker/memory crash) with a native **Three.js r179** progressive-streaming WebGL 2 port (`~68 MB` total on disk across 47 WebP + meshopt GLBs, 1K HDR skies, WebP PBR textures, signs, and audio).
- **Verified in Headless Chrome (Metal WebGL2, 1280×720):**
  - `ERRORS_COUNT: 0`, `FAILED_REQS_COUNT: 0`
  - `Thuan`: `pos.y=0.120`, `hasPlaits: true` (all 10 `plait1..5.L/R` spring-pendulum bones active), 3 clips (`idle`/`walk`/`talk`), remodeled cutout hair cards, Maneki Neko counter, Nano Banana shelves visible inside Minato Shōten.
  - `Ruta`: `pos.y=0.060` (grounded flat on quay deck), 3 clips (`idle`/`walk`/`talk`), navy knit + tartan plaid skirt, marine diesel pumps, `第三港丸` boat, `Chisum` across cove.
  - Rebuilt procedural `West_Brick_Warehouse`, `East_Fisheries_Coop` (unobstructed `港町漁協・渡船` signboard, framed steel doors, wall ACs clear of shutter), beveled seawall, concrete quay paving, twin-bar steel guardrails, coastal streetlamps, bulk diesel tank + bund pad, and Empty Lot fence/sign.
  - Dusk (`L`) + diagonal rain streaks (`R`) verified.
- **Archives Preserved:** `archive/unity-webgl-pass14` (`v2-unity-webgl-pass14`) and `archive/threejs-demo` (`v1-threejs-demo-retired`).
- **Next Integration Ready:** Marine Engineering & Navigation School (`R02_School`) drops directly into Three.js natively via `GLTFLoader` once Eleanor's classroom/workshop GLBs and Neil/Ruth modern wardrobe copies are ready (parcel choice **W1** behind Empty Lot vs **W2** on Main Street beside `West_Brick_Warehouse`). Zero teaching materials bundled.
