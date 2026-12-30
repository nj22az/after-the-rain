# Handover — After the Rain (`R03b-Touch-Gate`, Three.js r179)

- **Date:** 30 December 2026
- **Promoted Source Revision:** `/Volumes/Development/Builds/AfterTheRain/ThreeJS-Coastal-Island-R03b-Touch-Gate/app/` (exact 6 app source files promoted verbatim: `index.html`, `styles.css`, `src/main.js`, `src/player.js`, `src/world-nature.js`, `src/world-school.js`).
- **Rollback Reference:** `archive/threejs-r02-school` / tag `v4-threejs-r02-school` (`5b5d6e1`, `R02-School`).
- **V4.1 School Asset (unchanged):** `assets/models/marine_electrical_school_v4_1.glb` (`17,352,560` B, SHA-256 `4ffa80b36d6c5c7d4a76620307b33328ba9993f5e2e897c40590810aae19ee8c`, 171 draw calls, 359,495 tris, 0 Khronos validator errors/warnings).
- **W2 Placement (unchanged):** Three.js `(-36.50, 0.12, -11.90)` (`uX = -36.50, Y = +0.12, uZ = +11.90`), exterior bounds `X[-48.05, -31.34]`, `uZ[+6.22, +17.58]`, relocated `Doraemon_Akichi_EmptyLot` at `X[+37.6, +51.0], uZ[+4.2, +17.0]`.
- **Changes vs. R02 (`5b5d6e1`):**
  - **School visual/performance polish (from R03):** Fair-faced concrete panel PBR, standing-seam fjord-blue fascia, bolted steel canopy (ledger, purlins, pin-to-pin diagonal struts on wall gussets & canopy clevises), recessed multi-part South windows, brushed-steel signboard + wash light, tactile brass step nosing, flanged handrails, bulkhead sconces, zero-cost indoor contact-shadow decals, spatially chunked forest + indoor occlusion culling (restores street assets on exit), and mobile DPR cap `1.25`.
  - **Touch-gate & sill clearance (R03b):** Accessible tappable `<button type="button" id="interact-prompt" aria-live="polite">` (`>=44px` height, `pointer-events: auto` when shown, `stopPropagation` from camera drag), live prompt-text refresh via `activePromptText` + `syncPrompt()` (retaining desktop `KeyE`), mobile separation of `#interact-prompt` / `#subtitle-bar` / `#touch-joystick`, and `0.25 m` South Window 2 shift (`-5.95 → -6.20`, `0.19 m` sill-to-sill gap, `0.02 m` clear of `-4.75` pilaster).
- **QA Verification (pre-promotion):**
  - Tested in **Chrome touch emulation (`390×844`, `isMobile: true`, `hasTouch: true`, Metal WebGL2)** — **NOT a physical iPhone** (no physical iPhone FPS claimed).
  - Pure touch-only checks passed (`0` console/page errors, `0` failed requests): cold `7 School` tap while GLB unloaded, oak door close (`-89.8°`) / live prompt update / closed-door block / reopen (`82.9°`), `SIM24V_TP6` scenery-only inspection, and walk back out to Main Street restoring town visibility. Desktop `KeyE` regression PASS.
- **Archives Preserved:** `archive/threejs-r02-school` (`v4-threejs-r02-school`), `archive/threejs-r01-pre-school` (`v3-threejs-r01-pre-school`), `archive/unity-webgl-pass14` (`v2-unity-webgl-pass14`), `archive/threejs-demo` (`v1-threejs-demo-retired`).
- **Scope Preserved:** Zero private teaching/research materials, zero raw paid Asset Store assets, zero Neil/Ruth avatar replacements, no broader map changes.
