# Handover — After the Rain (Unity 6 WebGL on GitHub Pages)

- **Date:** 29 December 2026 (Pass 13B)
- **What's New in Pass 13B:** Remodeled & animated **Unity Thuan's hair** strictly without touching film `.blend` files or Ruta — smooth sculpted `Thuan_Hair_Crown`, `3,456` double-sided URP `TransparentCutout` feathered silk hair cards (`_ZWrite=1, _Cutoff=0.34`, zero halo!), sculpted **3-strand helical twin plaits** with visible red hair ties & feathered tassel brush tips skinned smoothly across all 10 real rig bones (`plait1..5.L/R`), and live damped **spring-pendulum physics** in `LivingActorController.cs` (reacting to walking, turning, breathing & rain breeze with chest anti-clip clamp).
- **Build Log:** `pass13-webgl-build.log` (`WEBGL_EXIT=0`, `TotalErrors=0`, `TotalSize=212.25 MB`, `data.unityweb` split into 4 × ≤ 45 MB chunks, `wasm=9.4 MB`).
- **Hosting:** GitHub Pages serves static files without `Content-Encoding`, so `decompressionFallback = true` is enabled and `index.html` reassembles `Build/webgl-build.data.part00..03` via `Blob` URL (`loader.js` detects gzip magic bytes directly).
- **Raw Assets:** Zero paid Unity Asset Store source files (`.fbx`, `.blend`, `IndustrialHarbour`) are stored in this repository.
