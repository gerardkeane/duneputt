
# Desert Golfing-inspired Web Clone (Working Title: DunePutt)

## North Star
Build a browser-playable, minimalist 2D golf game inspired by “endless desert golf”:
- One-screen-ish holes that scroll horizontally.
- Drag to aim + set power, release to shoot.
- Ball interacts with sandy terrain (high damping, weird roll/stop on slopes).
- If ball leaves the playable bounds, reset ball to the tee; count the stroke.
- When ball enters the cup, advance to the next procedurally generated hole.
- Track: hole number, strokes this hole, total strokes.

Important: This must be an *original* implementation (no copied art, names, UI layout, sounds, or text from the original game). Use placeholder art and a distinct visual identity.

## Tech Decisions (default)
- Vite + TypeScript (strict) for the app.
- Rendering: HTML Canvas 2D (keep it lightweight).
- Physics: custom simple 2D (do NOT add a full physics engine unless necessary).
- Tests: Vitest for unit tests (physics + procgen determinism).

If you think a library is essential (e.g., PixiJS), propose it first with pros/cons and migration cost.

## Commands
- npm run dev
- npm run build
- npm run preview
- npm run test
- npm run lint
- npm run format

## Repo Structure
- /src
  - /game
    - game.ts            # top-level orchestration, state machine
    - loop.ts            # fixed timestep loop + interpolation
    - input.ts           # pointer events, drag vector, aim preview
  - /physics
    - ball.ts            # integration, sleep/rest detection
    - collide.ts         # circle vs segment(s) collision + response
    - materials.ts       # friction/damping constants, restitution
  - /world
    - rng.ts             # seeded RNG utilities
    - holeGen.ts         # terrain polyline + hazards + cup + tee
    - validate.ts        # solvability checks; regen if invalid
  - /render
    - draw.ts            # terrain, ball, cup, aim line, debug overlays
    - camera.ts          # follow ball, clamp bounds
  - /ui
    - hud.ts             # hole/strokes display
    - settings.ts        # debug toggles (seed display, physics overlays)
  - main.ts              # boot, create canvas, start game

## Coding Standards
- TypeScript: `"strict": true`.
- Keep modules small; no “god objects”.
- Prefer pure functions for physics and procgen.
- Determinism: hole generation must be reproducible from (seed, holeNumber).
- Performance: avoid per-frame allocations in hot paths.

## Gameplay/Physics Requirements
- Use a fixed timestep for simulation (e.g., 1/120s).
- Ball is a circle; terrain is a polyline of line segments.
- Gravity: constant downward acceleration.
- Collision:
  - Resolve penetration against segments.
  - Reflect velocity along surface normal with low restitution.
  - Apply strong tangential damping to simulate sand.
- Resting:
  - Ball should settle and “sleep” when velocity is below threshold for N frames.
  - On slopes, allow slow sliding depending on angle and friction.
- Bounds:
  - Define a world rect; if ball exits left/right or falls into a pit/out of bounds, reset to tee (stroke still counts).

## Procedural Generation Requirements
- Generate terrain polyline across a horizontal span wider than the viewport.
- Place tee near left; cup somewhere to the right (but within a reachable distance).
- Add occasional pits / gaps / steep ridges.
- Must include a “solvability guard”:
  - Fast heuristic validation (e.g., attempt K simulated shots sampled over angles/powers).
  - If no sampled shot reaches cup within constraints, regenerate with a new seed offset.
- Difficulty ramp: gradually allow steeper slopes, longer distances, more pits.

## UX Requirements
- Pointer drag anywhere to aim; show an aim line and predicted arc approximation (optional).
- Allow “pre-aiming” next shot while ball is still moving (aim line updates, but you can’t shoot until the ball is settled).
- Minimal HUD; no menus required for MVP.

## Persistence
- Save progress to localStorage: current hole, total strokes, seed, and optional per-hole seed offsets.
- Include a “Reset Run” option (keyboard shortcut: R in dev builds).

## Testing (Definition of Done)
- Unit tests:
  - Deterministic RNG outputs for a fixed seed.
  - Collision response doesn’t increase energy (within tolerance).
  - validate.ts rejects obviously impossible layouts (e.g., cup behind a sealed wall).
- Dev-only debug overlays:
  - Show terrain segments, normals, ball velocity vector.
  - Show current seed and hole number.

## Milestones
1) MVP: one hand-built hole + basic physics + drag-to-shoot.
2) Procgen v1: seeded terrain + cup placement + reset on out-of-bounds.
3) Solvability guard: regen until validated.
4) Polish: camera, palettes, subtle particles, audio (original).

## Working Agreements (for Claude)
- Before large changes: write a brief plan + file list.
- Keep PR-sized diffs; don’t refactor unrelated code.
- Prefer adding tests when touching physics/procgen.
- If behavior is ambiguous, ask one targeted question rather than guessing.
