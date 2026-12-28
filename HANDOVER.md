# Handover — After the Rain (Unity 6 WebGL on GitHub Pages)

- **Date:** 29 December 2026 (Pass 12)
- **What's New in Pass 12:** Replaced eerie idle pacing/staring with grounded daily routines (`LivingActorController.cs` + `CoastalWalkthroughController.cs`): **Thuan** works across 5 Minato Shōten stations (register tape, center/north shelves with reaching gestures, pastry warmer check, Maneki Neko counter return on door chime); **Ruta** works across 5 harbour/town stations (watching Minato-Maru, checking marine diesel meter, inspecting south mooring, walking along Main Street to buy a drink at the red vending machine with live backlight flash + dispense clunk SFX, and hurrying under the dry Ferry Waiting Shelter roof when `R` coastal rain starts!). Both actors now look at props/horizon naturally and offer live contextual opening dialogue.
- **Replaced:** Old Three.js WebGL 2 demo (`995a1cc`), preserved permanently on branch `archive/threejs-demo` and tag `v1-threejs-demo-retired`.
- **Source Unity Project (Desktop, untouched by WebGL upgrader):** `/Volumes/Development/Builds/AfterTheRain/Unity-Coastal-Island-R01/Project/` (`6000.3.31f1`, Pass 12).
- **WebGL Build Staging Project (isolated APFS clone):** `/Volumes/Development/Builds/AfterTheRain/Unity-Coastal-Island-R01/work/WebGL-Project/` (`6000.7.1f1`, URP `17.7.0`, Forward rendering, MSAA 2, shrunk GLB embedded textures).
- **Build Log:** `pass12-webgl-build.log` (`WEBGL_EXIT=0`, `TotalErrors=0`, `TotalSize=207.84 MB`, `data.unityweb` split into 4 × ≤ 45 MB chunks, `wasm=9.4 MB`).
- **Hosting:** GitHub Pages serves static files without `Content-Encoding`, so `decompressionFallback = true` is enabled and `index.html` reassembles `Build/webgl-build.data.part00..03` via `Blob` URL (`loader.js` detects gzip magic bytes directly).
- **Raw Assets:** Zero paid Unity Asset Store source files (`.fbx`, `.blend`, `IndustrialHarbour`) are stored in this repository.
