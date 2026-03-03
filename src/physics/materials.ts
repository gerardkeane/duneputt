/** Physical material constants for the game world. */

/** Gravitational acceleration (world units / s²). Downward = positive Y. */
export const GRAVITY = 900;

/**
 * Restitution (bounciness) of ball vs terrain. 0 = perfectly inelastic.
 * Only applied when impact speed exceeds MIN_BOUNCE_SPEED.
 */
export const RESTITUTION = 0.10;

/**
 * Coulomb friction coefficient (μ).
 * The tangential impulse is capped at μ × normal impulse.
 * μ ≥ tan(slope_angle) → ball holds stationary on that slope.
 * With μ = 0.35, the static hold angle is ~19° (sandy dune).
 */
export const FRICTION_MU = 0.35;

/**
 * Per-frame tangential speed multiplier applied when the ball is grounded.
 * Simulates sand rolling resistance. Applied at 120 Hz, so the effective
 * speed retained after 1 second is ROLLING_DAMPING^120.
 * 0.988^120 ≈ 0.23 — ball retains ~23% speed after 1 s on flat sand.
 */
export const ROLLING_DAMPING = 0.988;

/**
 * Impact speeds below this threshold use zero restitution (no bounce).
 * Prevents micro-bouncing from resting gravity contacts (~7.5 units/s per frame).
 */
export const MIN_BOUNCE_SPEED = 40;

/** Velocity magnitude below which we consider the ball "nearly still". */
export const SLEEP_SPEED_THRESHOLD = 5;

/** Number of consecutive grounded frames below threshold before the ball sleeps. */
export const SLEEP_FRAMES_REQUIRED = 60;

/** Maximum launch speed (world units / s). */
export const MAX_LAUNCH_SPEED = 1400;

/** Air drag coefficient applied each second (fraction of speed lost per second). */
export const AIR_DRAG = 0.018;
