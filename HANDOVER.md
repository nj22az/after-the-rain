# Handover — After the Rain (Unity 6 WebGL on GitHub Pages)

- **Date:** 28 December 2026
- **Replaced:** Old Three.js WebGL 2 demo (`30eeea7`), preserved permanently on branch `archive/threejs-demo` and tag `v1-threejs-demo-retired`.
- **Source Unity Project (Desktop, untouched):** `/Volumes/Development/Builds/AfterTheRain/Unity-Coastal-Island-R01/Project/` (`6000.3.31f1`, Pass 11B).
- **WebGL Build Staging Project (isolated APFS clone):** `/Volumes/Development/Builds/AfterTheRain/Unity-Coastal-Island-R01/work/WebGL-Project/` (`6000.7.1f1`, URP `17.7.0`, Forward rendering, MSAA 2, shrunk GLB embedded textures).
- **Build Log:** `pass11-webgl-build2.log` (`WEBGL_EXIT=0`, `TotalErrors=0`, `TotalSize=207.74 MB`, `data.unityweb=164.65 MB` split into 4 × ≤ 45 MB chunks, `wasm=9.4 MB`).
- **Hosting:** GitHub Pages serves static files without `Content-Encoding`, so `decompressionFallback = true` is enabled and `index.html` reassembles `Build/webgl-build.data.part00..03` via `Blob` URL (`loader.js` detects gzip magic bytes directly).
- **Raw Assets:** Zero paid Unity Asset Store source files (`.fbx`, `.blend`, `IndustrialHarbour`) are stored in this repository.
