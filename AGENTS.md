# After the Rain (Web) — Agent Instructions

Canonical Three.js browser source for `nj22az/after-the-rain` (`https://nj22az.github.io/after-the-rain/`).

- Read `/Volumes/Development/AGENTS.md`, `/Volumes/Development/WORKFLOW.md`, `/Volumes/Development/workflows/AGENTS.md`, `/Volumes/Development/workflows/README.md`, `/Volumes/Development/workflows/build-management/SKILL.md`, `/Volumes/Development/workflows/quality-assurance/SKILL.md`, `/Volumes/Development/workflows/quality-assurance/learning-loop.md`, `/Volumes/Development/workflows/ai-delegation/SKILL.md`, and `/Volumes/Development/Projects/AfterTheRain/AGENTS.md` before editing.
- Keep all work, caches, temp files, browser profiles, logs, and candidate revisions under `/Volumes/Development/Projects/AfterTheRain/Work/<revision>/` (never internal disk, never `Builds/` for work).
- `Builds/AfterTheRain/` holds only owner-approved finished deliverables; retired releases move to `Projects/AfterTheRain/Revisions/<revision>/`.
- Keep canonical Blender masters, Unity builds, and locked GLBs untouched. Repack WebGL `.glb` models from verified immutable R66/R67 deliverables via `/Volumes/Development/Builds/AfterTheRain/Web/R01-Browser-Village/tools/pack_web_assets.py`.
- Keep every `.glb` compressed with `EXT_meshopt_compression` + WebP textures (`< 25 MB` per file) so iOS/iPadOS Safari and GitHub Pages stay fast and within WebGL memory budgets.
- Every requested revision requires three fresh independent audits (technical, matched before/after visual, and interaction/mobile regression) followed by Nils's explicit approval before any `git push`, publish, or release replacement.
