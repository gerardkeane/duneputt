import { createBall, stepBall } from "../physics/ball.js";
import { MAX_LAUNCH_SPEED } from "../physics/materials.js";
import { isInCup, isOutOfBounds } from "./holeGen.js";
import type { HoleData } from "./holeGen.js";

export interface ValidationResult {
  valid: boolean;
  reason?: string;
}

// ── Simulation parameters ─────────────────────────────────────────────────
/** Timestep for validation sims (larger = faster, less accurate). */
const SIM_DT = 1 / 60;
/** Max sim steps per shot (60 steps/s × 240 = 4 s of simulated flight). */
const MAX_STEPS = 240;

/** Launch angles above horizontal (°). Covers gentle to steep trajectories. */
const ANGLES_DEG = [10, 20, 30, 40, 50, 65, 75];
/** Power fractions of MAX_LAUNCH_SPEED. */
const POWERS = [0.35, 0.55, 0.75, 1.0];

/**
 * Validate a generated hole by sampling (angle, power) shot combinations.
 *
 * Each sample simulates a full shot from the tee using the same physics as
 * the game. If any sample reaches the cup, the hole is considered solvable.
 * If none do, the caller should regenerate with a different seed offset.
 *
 * Structural checks (cup right of tee, enough terrain points) are also run
 * so callers don't need to call this separately.
 */
export function validateHole(hole: HoleData): ValidationResult {
  // ── Structural checks ──────────────────────────────────────────────────
  if (hole.cup.x <= hole.tee.x) {
    return { valid: false, reason: "Cup is behind the tee" };
  }
  if (hole.points.length < 2) {
    return { valid: false, reason: "Too few terrain points" };
  }

  // ── Shot-sampling solvability check ───────────────────────────────────
  for (const angleDeg of ANGLES_DEG) {
    const rad = (angleDeg * Math.PI) / 180;
    const dx = Math.cos(rad); // rightward
    const dy = -Math.sin(rad); // upward (negative Y)

    for (const power of POWERS) {
      const speed = power * MAX_LAUNCH_SPEED;
      const ball = createBall(hole.tee.x, hole.tee.y);
      ball.vel.x = dx * speed;
      ball.vel.y = dy * speed;
      ball.sleeping = false;

      for (let step = 0; step < MAX_STEPS; step++) {
        stepBall(ball, hole.segments, SIM_DT);

        if (isInCup(ball.pos, hole.cup)) {
          return { valid: true };
        }
        // Stop early if ball left the world or came to rest without holing
        if (isOutOfBounds(ball.pos, hole.width)) break;
        if (ball.sleeping) break;
      }
    }
  }

  return { valid: false, reason: "No sampled shot reaches the cup" };
}
