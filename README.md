# DunePutt

A minimalist browser-playable 2D golf game inspired by endless desert golf. Original implementation with a distinct visual identity.

## Playing

- **Drag** anywhere on screen to aim and set power (drag away from where you want the ball to go)
- **Release** to shoot
- Press **R** to reset the ball to the tee (stroke still counts)
- Press **`** (backtick) to toggle debug overlays

## npm Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start Vite dev server with hot reload |
| `npm run build` | Type-check with `tsc` then bundle to `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run test` | Run unit tests once with Vitest |
| `npm run test:watch` | Run tests in watch mode |
| `npm run lint` | Lint `src/` with ESLint (strict TypeScript rules) |
| `npm run format` | Format `src/` with Prettier |

## Getting Started

```bash
npm install
npm run dev
```

Then open [http://localhost:5173](http://localhost:5173).

## Project Structure

```
src/
  game/
    game.ts       # Top-level orchestration and state machine
    loop.ts       # Fixed-timestep loop (120 Hz physics) + rAF render
    input.ts      # Pointer events, drag vector, aim state
  physics/
    ball.ts       # Integration, sleep/rest detection
    collide.ts    # Circle vs segment collision + resolution
    materials.ts  # Friction, restitution, gravity constants
  world/
    rng.ts        # Seeded Mulberry32 RNG
    holeGen.ts    # Hand-built MVP hole + cup/tee placement helpers
    validate.ts   # Solvability guard (stub for MVP)
  render/
    draw.ts       # Terrain, ball, cup, aim line, debug overlays
    camera.ts     # Horizontal follow camera with lerp
  ui/
    hud.ts        # Hole/strokes HUD rendered on canvas
    settings.ts   # Debug toggle state
  main.ts         # Boot: find canvas, start game
```

## Tech Stack

- **Vite** — dev server + bundler
- **TypeScript** (strict) — type safety throughout
- **HTML Canvas 2D** — lightweight rendering, no external engine
- **Custom physics** — gravity, circle-vs-segment collision, sand damping
- **Vitest** — unit tests for physics and procgen

## Milestones

- [x] **MVP** — Hand-built hole, physics, drag-to-shoot, HUD
- [ ] Procgen v1 — Seeded terrain generation
- [ ] Solvability guard — Regen until validated
- [ ] Polish — Particles, audio, multiple palettes
