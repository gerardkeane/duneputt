import { RESTITUTION, FRICTION_MU, MIN_BOUNCE_SPEED } from "./materials.js";

export interface Vec2 {
  x: number;
  y: number;
}

export interface Segment {
  a: Vec2;
  b: Vec2;
}

export interface CollisionResult {
  hit: boolean;
  /** Penetration depth (positive = overlap). */
  depth: number;
  /** Outward normal from surface toward ball. */
  normal: Vec2;
  /** Contact point on segment surface. */
  contact: Vec2;
}

/** Closest point on segment [a, b] to point p. Returns t in [0,1] and the point. */
function closestPointOnSegment(
  p: Vec2,
  a: Vec2,
  b: Vec2,
): { t: number; point: Vec2 } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return { t: 0, point: { x: a.x, y: a.y } };
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return { t, point: { x: a.x + t * dx, y: a.y + t * dy } };
}

/**
 * Test whether a circle (center, radius) overlaps a line segment.
 * Returns collision info if overlapping, otherwise hit=false.
 */
export function circleVsSegment(
  center: Vec2,
  radius: number,
  seg: Segment,
): CollisionResult {
  const { point } = closestPointOnSegment(center, seg.a, seg.b);
  const nx = center.x - point.x;
  const ny = center.y - point.y;
  const distSq = nx * nx + ny * ny;

  if (distSq >= radius * radius) {
    return { hit: false, depth: 0, normal: { x: 0, y: -1 }, contact: point };
  }

  const dist = Math.sqrt(distSq);
  const invDist = dist === 0 ? 1 : 1 / dist;
  const normal: Vec2 =
    dist === 0 ? { x: 0, y: -1 } : { x: nx * invDist, y: ny * invDist };

  return {
    hit: true,
    depth: radius - dist,
    normal,
    contact: point,
  };
}

/**
 * Resolve a circle-vs-segment collision in place.
 * Modifies position and velocity vectors directly.
 *
 * Physics model:
 *  - Full positional correction (no epsilon) places ball exactly on surface.
 *  - Speed-dependent restitution: zero below MIN_BOUNCE_SPEED to prevent
 *    micro-bouncing from resting gravity contacts.
 *  - Coulomb friction: tangential impulse capped at FRICTION_MU × normal impulse.
 *    This correctly models static hold on slopes and kinetic sliding on steep ones.
 *
 * @param pos    Ball center (mutated)
 * @param vel    Ball velocity (mutated)
 * @param result Collision result from circleVsSegment
 */
export function resolveCollision(
  pos: Vec2,
  vel: Vec2,
  result: CollisionResult,
): void {
  if (!result.hit) return;

  const { normal, depth } = result;

  // --- Positional correction: place ball exactly on surface (no slop). ---
  // No extra epsilon — the +0.01 caused the ball to sit a hair above the
  // surface, making gravity re-penetrate every frame and produce jitter.
  pos.x += normal.x * depth;
  pos.y += normal.y * depth;

  // --- Velocity along normal (negative = moving into surface) ---
  const vDotN = vel.x * normal.x + vel.y * normal.y;
  if (vDotN >= 0) return; // already separating, nothing to do

  // --- Speed-dependent restitution ---
  // Resting gravity builds ~7.5 units/s of impact speed per frame (900/120).
  // Below MIN_BOUNCE_SPEED we treat the contact as perfectly inelastic so the
  // ball doesn't micro-bounce off the surface while "at rest".
  const impactSpeed = -vDotN;
  const effRestitution = impactSpeed < MIN_BOUNCE_SPEED ? 0 : RESTITUTION;

  // --- Normal impulse ---
  const jn = (1 + effRestitution) * impactSpeed;
  vel.x += jn * normal.x;
  vel.y += jn * normal.y;

  // --- Coulomb tangential friction ---
  // jt_max = μ × |jn|.  When |vDotT| ≤ jt_max we zero tangential velocity
  // (static case: ball holds on the slope).  Otherwise we apply the maximum
  // available friction (kinetic case: ball slides on steep slopes).
  const tx = -normal.y;
  const ty = normal.x;
  const vDotT = vel.x * tx + vel.y * ty;
  const jtMax = FRICTION_MU * jn;
  const jt = Math.max(-jtMax, Math.min(jtMax, -vDotT));
  vel.x += jt * tx;
  vel.y += jt * ty;
}
