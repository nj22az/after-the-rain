# Handover — After the Rain Three.js Browser Edition (`R01-Browser-Village`)

- **Date:** 22 December 2026 (CET)
- **Canonical Web Source:** `/Volumes/Development/Projects/AfterTheRain/Web` (`nj22az/after-the-rain`)
- **Build & Verification Evidence:** `/Volumes/Development/Builds/AfterTheRain/Web/R01-Browser-Village`
- **Companion Native iOS Build:** `/Volumes/Development/Builds/AfterTheRain/UnityPilot/LatestShop-R67-AppleUI-R01` (`0.8.0` build `67`, signed `.app` ready to push via `tools/push_r67_to_devices.sh` when Nils returns home)

## Summary of What Was Built

1. Packed `287 MB` of verified R66/R67 3D shop, village, and realistic animated Thuận & Ruta GLBs + 9 CC0 audio clips down to **`26.8 MB` total** (`shop.glb` `17.47 MB` with pre-opened rear Stores & Office doors, `village.glb` `6.41 MB` with `-vtf` float UVs, `thuan.glb` `0.93 MB`, `ruta.glb` `1.67 MB`).
2. Ported the full game to vanilla ES-module Three.js (`vendor/three.module.js` + `GLTFLoader` + `MeshoptDecoder`) with zero build-step bloat:
   - True optical frosted-glass Apple iOS / visionOS UI (`backdrop-filter: blur(22px)`), pure stadium capsules, and inset-grouped modal sheets.
   - `1,731`-object analytical 3D crosshair raycaster with subtle 3D wireframe focus box, live `HH:mm:ss` Showa railway wall clock, hinged Cooler Doors `1–6`, sliding Storefront Doors, and walking skeletal Thuận & Ruta.
   - 41-item 3D `360°` Studio Inspector, Carry-in-Hand, Register MTR-421 receipts, Short Tea Delivery mystery, Spatial 3D WebAudio + Fender Rhodes synth + local song picker, Downloadable PNG Pocket Camera, and live directional vector District Map.
3. Published to `https://github.com/nj22az/after-the-rain` (GitHub Pages: `https://nj22az.github.io/after-the-rain/`) and added project cards to `nj22az/nj22az.github.io` (`/` and `/animation-studio/`).
