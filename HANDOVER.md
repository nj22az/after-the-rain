# Handover — After the Rain Three.js WebGL 2 Edition (`R02-ZeroZFight-Polish`)

## 23 December 2026 · Zero-Z-Fighting & iPhone HUD Audit (`0.8.2-web`)

### Root Causes Found & Fixed
1. **3D Z-Fighting & Packaging Decimation Eliminated Across `shop.glb` & `village.glb`:**
   - Removed destructive `gltfpack -si` mesh simplification and 16-bit position quantization (`-vp 16`), which had collapsed `0.1–1.0 mm` product labels, top flaps, and price tags (`晴れ帆` detergent cartons, `カレールウ` curry boxes, `さば水煮` cans, `Sakura` packaging) into their backing boxes. Both `shop.glb` (`21.02 MB`) and `village.glb` (`7.26 MB`) now use **lossless triangle topology + IEEE-754 32-bit float positions (`-vpf`)** with `EXT_meshopt_compression` and WebP textures.
   - Added a **2-pass triangle-plane Coplanar De-confliction sweep** in `pack_web_assets.py` across a 5-tier physical material hierarchy (`substrate -> secondary plaster/cedar -> outer paper/timber trim/upper terrain -> printed labels/posters/binder covers -> clip-on price tags/retaining strips/spine labels`), separating 1,863 shop + 88 village coplanar primitive pairs to **`>= 2.3 mm` physical clearance**, plus depressing overlapping `ShopBackLot` gravel vertices (`-16 mm`) under the shop's east garden mulch strip (`0` cross-model overlaps).
   - Kept native Apple TBDR Early-Z / Hidden Surface Removal active on iPhone GPUs by tightening dynamic `camera.near` (`0.11 m` in-world, `0.075 m` carry-in-hand, `0.045 m` in 3D Studio) and enabling fixed-function `polygonOffset` (`factor -1.5, units -2.0`) + `8×` anisotropic filtering on all decal/label/tag materials, plus `sunLight.shadow.normalBias = 0.022` to prevent shadow-map acne.
2. **Genuine Multi-Material 3D Inspect Models:**
   - Replaced placeholder `Inspect_*` meshes for `detergent` (now the real 4-material front-facing `晴れ帆 粉末洗剤 1.5 kg` carton), `nikuman` (steamed bun), `notebook` (`つばめ文具` B5 ruled notebook), and `postcard` (R54 Harbour stationery set), and aligned `ITEM_CATALOG.detergent` metadata.
3. **iPhone Safari Responsive HUD & UX Fixes:**
   - Docked `#action-bar` on mobile (`<= 680px`) to the bottom-right safe zone (`left: calc(var(--safe-l) + 130px); right: 12px`), eliminating left/right viewport clipping and thumbstick collision.
   - Compacted mobile `.top-toolbar` (`34px` icon circles) so all 7 controls fit cleanly on Row 2 (2 rows total instead of 3), fixed Pocket Camera and 3D Studio mobile wrapping, auto-hid `#thumbstick` on desktop fine-pointer devices, prevented orphaned `· ¥240` line wraps, and removed the noisy 3D wireframe focus box.

### Verification
- `verify_web_build.mjs` (`11` desktop + `390×844` iPhone portrait WebGL shots, including `09-web-iphone-hareho-detergent-audit.png` and `10-web-iphone-detergent-3d-studio.png`): passed with **0 console/page/HTTP errors, 0 clipped mobile buttons, and 0 thumbstick overlap**.
