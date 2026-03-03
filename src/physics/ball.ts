import {
  GRAVITY,
  AIR_DRAG,
  ROLLING_DAMPING,
  SLEEP_SPEED_THRESHOLD,
  SLEEP_FRAMES_REQUIRED,
} from "./materials.js";
import { circleVsSegment, resolveCollision } from "./collide.js";
import type { Vec2, Segment } from "./collide.js";

export const BALL_RADIUS = 8;

export interface BallState {
  pos: Vec2;
  vel: Vec2;
  /** Radius in world units. */
  radius: number;
  /** Whether the ball has come to rest. */
  sleeping: boolean;
  /** Consecutive grounded frames below SLEEP_SPEED_THRESHOLD. */
  sleepFrames: number;
  /** Whether the ball is in contact with terrain this frame. */
  grounded: boolean;
  /**
   * Average outward normal of all contacts this frame.
   * Used to decompose velocity into normal + tangential for rolling damping.
   * Defaults to straight up (0, -1) when airborne.
   */
  contactNormal: Vec2;
}

export function createBall(x: number, y: number): BallState {
  return {
    pos: { x, y },
    vel: { x: 0, y: 0 },
    radius: BALL_RADIUS,
    sleeping: false,
    sleepFrames: 0,
    grounded: false,
    contactNormal: { x: 0, y: -1 },
  };
}

/**
 * Advance ball physics by one fixed timestep.
 *
 * Order of operations:
 *  1. Gravity + air drag
 *  2. Integrate position
 *  3. Collision resolution (3 passes for multi-segment stability)
 *  4. Rolling damping along surface tangent (sand feel)
 *  5. Sleep detection and snapping
 *
 * @param ball     Ball state (mutated in place)
 * @param segments Terrain collision segments
 * @param dt       Fixed timestep in seconds
 */
export function stepBall(
  ball: BallState,
  segments: Segment[],
  dt: number,
): void {
  if (ball.sleeping) return;

  // --- Gravity ---
  ball.vel.y += GRAVITY * dt;

  // --- Air drag ---
  const drag = 1 - AIR_DRAG * dt;
  ball.vel.x *= drag;
  ball.vel.y *= drag;

  // --- Integrate position ---
  ball.pos.x += ball.vel.x * dt;
  ball.pos.y += ball.vel.y * dt;

  // --- Collision resolution (3 passes for corner/multi-segment stability) ---
  // Track contact normals from the first pass only (they reflect the true
  // surface geometry before any positional corrections compound).
  ball.grounded = false;
  let cnx = 0;
  let cny = 0;
  let contactCount = 0;

  for (let pass = 0; pass < 3; pass++) {
    for (const seg of segments) {
      const result = circleVsSegment(ball.pos, ball.radius, seg);
      if (result.hit) {
        resolveCollision(ball.pos, ball.vel, result);
        ball.grounded = true;
        if (pass === 0) {
          cnx += result.normal.x;
          cny += result.normal.y;
          contactCount++;
        }
      }
    }
  }

  // Store averaged contact normal (normalised).
  if (contactCount > 0) {
    const len = Math.sqrt(cnx * cnx + cny * cny);
    if (len > 0) {
      ball.contactNormal.x = cnx / len;
      ball.contactNormal.y = cny / len;
    }
  }

  // --- Tangential rolling damping (sand resistance) ---
  // Applied strictly along the surface tangent so we don't bleed energy from
  // the normal component (which was already handled by collision resolution).
  if (ball.grounded) {
    const nx = ball.contactNormal.x;
    const ny = ball.contactNormal.y;
    // Tangent = rotate normal 90° CW: (ny, -nx) or CCW: (-ny, nx).
    // Direction doesn't matter — we only use it to project velocity.
    const tx = ny;
    const ty = -nx;
    const vDotT = ball.vel.x * tx + ball.vel.y * ty;
    const dampedT = vDotT * ROLLING_DAMPING;
    const dv = dampedT - vDotT;
    ball.vel.x += dv * tx;
    ball.vel.y += dv * ty;
  }

  // --- Sleep detection ---
  const speed = Math.sqrt(ball.vel.x * ball.vel.x + ball.vel.y * ball.vel.y);
  if (ball.grounded && speed < SLEEP_SPEED_THRESHOLD) {
    ball.sleepFrames++;
    if (ball.sleepFrames >= SLEEP_FRAMES_REQUIRED) {
      ball.sleeping = true;
      ball.vel.x = 0;
      ball.vel.y = 0;
    }
  } else {
    ball.sleepFrames = 0;
  }
}

/** Wake ball and give it an impulse. */
export function launchBall(ball: BallState, vx: number, vy: number): void {
  ball.sleeping = false;
  ball.sleepFrames = 0;
  ball.grounded = false;
  ball.vel.x = vx;
  ball.vel.y = vy;
}

/** Teleport ball to a position and reset motion. */
export function resetBall(ball: BallState, x: number, y: number): void {
  ball.pos.x = x;
  ball.pos.y = y;
  ball.vel.x = 0;
  ball.vel.y = 0;
  ball.sleeping = false;
  ball.sleepFrames = 0;
  ball.grounded = false;
  ball.contactNormal.x = 0;
  ball.contactNormal.y = -1;
}
