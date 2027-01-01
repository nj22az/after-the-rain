# Island dialogue and delivery · approved web release · 1 January 2027

Nils approved publishing the website and game on 1 January 2027. The reviewed game revision is `374077a481c251b7d291d0270b8a753597613d9b` on `development`. Publish it with this metadata update to `main`. Prior web revision and rollback reference is `250345c0bf371668e3a92d71b70f3e65099d038b`. The Development drive is unavailable. The R11b record below remains historical. This update adds 440,040 bytes of on-demand dialogue. Transfer totals were not remeasured.

- Maggie now appears in all game prompts, dialogue and actor logic. Preserve the approved model path `ruta.glb`. The five locked GLBs still match the digests below.
- Thuan and Maggie each have three English MP3s made with Sound, streamed on interaction. Voice defaults on. The local preference `rain-voice` survives reload. Captions, silent animation and a playback error message are available. The Office guide links to the two greeting MP3s.
- At **1 Shop**, accept the Sakura Shōten buns from Thuan. At **4 Quay**, approach Maggie and give her the parcel. The optional errand resets on reload. The realistic cast stays in the game. Keep the older cartoon rigs for possible film production.
- Independent technical, matched visual and interaction audits passed. Checked syntax, model integrity, MP3 decoding, matched shop and quay views, small screens and landscape, voice on/off, failed playback, re-entry, warps and a full delivery using touch controls in Chromium. A tablet joystick edge can be visible behind the dialogue. Physical Safari and iOS audio remain unverified.

Check the [game](https://nj22az.github.io/after-the-rain/) and [guide](https://nj22az.github.io/animation-studio/after-the-rain/) together, including the voices on a real phone. The Office handover in `docs/HANDOVER-AFTER-THE-RAIN-2027-01-01.md` records the related project revisions.

# Handover — After the Rain (`R11b-Shop-Realism`, Three.js r179)

- **Date:** 31 December 2026
- **Owner Approval:** Nils Johansson (`"Word"`, `2026-12-31T20:07:45+01:00`)
- **Promoted Source Revision:** `/Volumes/Development/Projects/AfterTheRain/Work/R11-Shop-Realism/app/`
- **Run Record & Evidence:** `/Volumes/Development/Projects/AfterTheRain/Work/R11-Shop-Realism/R11_RUN_RECORD.md`
- **Rollback Reference:** Tag `v14-threejs-r10-living-actors` at `421f383` (`R10-Living-Actors`). Prior release metadata archived in `/Volumes/Development/Projects/AfterTheRain/Revisions/R10-Living-Actors/`.
- **Live URLs:**
  - High: `https://nj22az.github.io/after-the-rain/?fresh=20261231r11b`
  - Cel: `https://nj22az.github.io/after-the-rain/?quality=cel&fresh=20261231r11b`

## Locked GLBs (Byte-for-Byte Identical to `R10`)
- `shop_interior.glb` (`13,929,492` B): `5b1e2f920805e31ea8457bf9651d170d2a1d48cd04533075e0ffd489d8438bfb`
- `shop_exterior.glb` (`3,224,940` B): `59b7de88205afbbf240f08ef91c7eadbef704aea29e094c9ed3dccd56722fc6c`
- `marine_electrical_school_v4_1.glb` (`17,352,560` B): `4ffa80b36d6c5c7d4a76620307b33328ba9993f5e2e897c40590810aae19ee8c`
- `thuan.glb` (`5,085,104` B): `921af849c11e06c0762042badf090bbd80953273f64a3eba3ed04580f4dc253c`
- `ruta.glb` (`5,280,208` B): `3e6ad8cabc23a5d3296551d82e9495b07da319243777eaa89822c8be3105c278`

## Changes vs. `R10` (`421f383`)
- **Pass 1 — Indoor Lighting & Realistic `Q Cel` (`atmosphere.js`, `postfx.js`, `world-buildings.js`):**
  - Attenuated outdoor sun/IBL indoors (`setIndoorShop` + `applyIndoorLightingBalance`); balanced 4-light warm-east/cool-west shop pool (`y = 2.25/2.32/2.32/2.35`, rear `dist: 15.5`, `pointLightsInScene === 4`); lowered ceiling glow sprites (`floorY + 2.50`, `dayAlpha: 0.06`).
  - *Shiokaze*-grade `Q Cel` (`uIndoorMix`, tighter indoor exposure `0.82/0.92`, soft 3-zone curve, zero indoor `lumaEdge` speckles, 4-tap depth-concavity micro-AO).
  - High-tier `N8AO` (`6/3/8`) & `GodraysPass` (`20` steps) lifting Street High FPS (`31.8 → 38.5 FPS`).
- **Pass 2 — 408 Individual 3D Bottles (`src/shop-bottles.js`, `assets/data/shop_bottles.json`, `shop_bottle_labels.webp`):**
  - `408` smooth `LatheGeometry` `InstancedMesh` bottles with `4×64` vertical liquid-to-glass meniscus gradient (`createLiquidGlassTex` + linear height UV), `22` ugly nodes hidden, `152,443` PET bottle tris stripped from `Stock_00066` (`geo.dispose()`, preserving 576 bento/sando clear lids).
  - Cooler `-12 mm` divider clearance & `±1.2 mm` jitter.
- **Pass 3 & 4 — Shop Polish, Textures & Glitch Removal (`src/shop-polish.js`, `assets/data/shop_senbei.json`, `assets/textures/shop/*`):**
  - Hidden opaque white steam cube (`Aisle1_00303`) → subtle wispy steam; mirrored `海鮮ヌードル` (`Stock_00153`) flipped & centered (`repeat.x = -1, offset.x = 1.12`); blank window notice back (`ShopPoster_01254`) hidden & real notices set `DoubleSide`.
  - Cooler glass sheen restored (`opacity: 0.082, envMapIntensity: 0.95`); crimson Nikuman steamer (`0x7a161a`); register VFD emissive softened (`0.30`); plaster relief + ceiling-cove AO strips (`0.42`); 30 cm Showa VCT floor PBR (`repeat 7×10`); matte wood ceiling; de-clipped clock/signs/`SakuraBody_*`.
  - `46` instanced photoreal `醤油せんべい` pouches (`shop_senbei_pack.webp`) & `みなとティッシュ` boxes (`shop_tissue_box.webp`).
- **Mobile `390×844` Ergonomics (`styles.css`, `src/main.js`):**
  - Moved `.touch-joystick` base rule above `@media (max-width: 520px)` for clean thumbstick/dialogue spacing above the 2-row warp bar; touch close button text `"Close"` (desktop keeps `"Close (Esc)"`).
- **Governance (`AGENTS.md`):** Recorded 31 Dec 2026 Studio Workflows & Storage Policy in `Web/AGENTS.md`.
- **New Runtime Assets:** `571,225 B` (`557.8 KB`: 6 WebP textures + 2 compact JSON files). Zero purchases.

## Three Fresh Independent `R11b` Audits
1. **Technical Auditor:** `PASS WITH MINOR NOTES` — `0` page/console/HTTP errors, 5/5 GLBs unchanged, `pointLightsInScene === 4`, `408` bottles, `152,443` stripped PET tris, `0` external CDNs, Ruta & Thuan `52` morphs / `hasChest: true` / `hasEyes: true`. Measured FPS (Chrome Metal WebGL2): Shop High `59.9`, Shop Cel `60.2`, Street High `38.5`, Street Cel `60.1`, Chrome `390×844` touch emulation `59.9`.
2. **Before-After Visual Auditor:** `PASS WITH MINOR NOTES` — verified 11 matched pairs vs. `R10`.
3. **Interaction & Mobile Auditor:** `PASS WITH MINOR NOTES` — `16/16` checks passed (all 6 warps, vending purchase, Ruta & Thuan dialogue, `Voice: On`, `Q` cycle, Dusk/Rain, FPS watchdog, Chrome `390×844` touch cold tap `6 School`, door/meter toggle, `Tap · Talk to Thuan`, `"Close"`, `mobCelTier === "cel"`).

## Unverified Items & Minor Notes
- **Physical iPhone / iOS Safari hardware NOT tested** — mobile verification used Chrome desktop `390×844` touch emulation only. Real iOS safe-area insets, WebKit WebGL memory/thermal behavior, audio/Speech API unlock, and hardware FPS remain unverified until owner device test.
- Minor non-blocking notes preserved in `R11_RUN_RECORD.md` (empty/dark right-table stockroom crates, source abstract register VFD glyphs, narrow portrait School chalkboard crop, unchanged low-poly bread/candy/udon silhouettes).
