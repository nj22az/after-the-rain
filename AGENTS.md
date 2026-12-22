# After the Rain (Web) — Agent Instructions

Canonical Three.js browser source for `nj22az/after-the-rain` (`https://nj22az.github.io/after-the-rain/`).

- Read `/Volumes/Development/AGENTS.md`, `/Volumes/Development/WORKFLOW.md`, and `/Volumes/Development/Projects/AfterTheRain/AGENTS.md` before editing.
- Keep canonical Blender masters and Unity builds untouched. Repack WebGL `.glb` models from verified immutable R66/R67 deliverables via `/Volumes/Development/Builds/AfterTheRain/Web/R01-Browser-Village/tools/pack_web_assets.py`.
- Keep every `.glb` compressed with `EXT_meshopt_compression` + WebP textures (`< 25 MB` per file) so iOS/iPadOS Safari and GitHub Pages stay fast and within WebGL memory budgets.
- Verify changes over local loopback HTTP with headless Playwright (` zero console/page errors, non-zero WebGL triangles, verified crosshair object identification, and visual screenshot inspection`) before pushing to `nj22az/after-the-rain`.
