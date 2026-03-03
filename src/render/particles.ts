import type { Vec2 } from "../physics/collide.js";

/** A single sand-particle (cosmetic only, no collision). */
export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Remaining lifetime in seconds. */
  life: number;
  /** Initial lifetime (for alpha fade). */
  maxLife: number;
  /** Radius in world units. */
  r: number;
  color: string;
}

const PARTICLE_GRAVITY = 500; // lighter than ball gravity for visual appeal
const MAX_PARTICLES = 40;

/**
 * Spawn sand particles at an impact point.
 *
 * @param pos    Impact world position
 * @param normal Surface normal at contact (outward from terrain)
 * @param speed  Incoming speed in world units/s
 * @param color  Sand colour from active palette
 */
export function createImpactParticles(
  pos: Vec2,
  normal: Vec2,
  speed: number,
  color: string,
): Particle[] {
  const count = Math.min(8, 3 + Math.floor(speed / 120));
  const out: Particle[] = [];

  // Base angle: reflect toward the normal hemisphere
  const baseAngle = Math.atan2(-normal.y, -normal.x); // away from surface

  for (let i = 0; i < count; i++) {
    const spread = (Math.random() - 0.5) * Math.PI * 1.1;
    const angle = baseAngle + spread;
    const pSpeed = speed * (0.06 + Math.random() * 0.10);
    const life = 0.22 + Math.random() * 0.18;

    out.push({
      x: pos.x + normal.x * 3,
      y: pos.y + normal.y * 3,
      vx: Math.cos(angle) * pSpeed,
      vy: Math.sin(angle) * pSpeed,
      life,
      maxLife: life,
      r: 1.2 + Math.random() * 2.2,
      color,
    });
  }
  return out;
}

/**
 * Advance all particles by dt seconds.
 * Returns only still-living particles (mutates in place for zero alloc).
 */
export function stepParticles(particles: Particle[], dt: number): Particle[] {
  let write = 0;
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i]!;
    p.vy += PARTICLE_GRAVITY * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life > 0) {
      particles[write++] = p;
    }
  }
  particles.length = write;
  return particles;
}

/**
 * Emit a small rolling-dust puff when the ball slides on sand.
 * Fewer, slower particles than impact — just a gentle ground-level wisp.
 */
export function createDustParticles(pos: Vec2, speed: number, color: string): Particle[] {
  const count = speed > 120 ? 2 : 1;
  const out: Particle[] = [];
  for (let i = 0; i < count; i++) {
    const ang = -Math.PI / 2 + (Math.random() - 0.5) * 1.1;
    const ps = 12 + Math.random() * 30;
    const life = 0.22 + Math.random() * 0.18;
    out.push({
      x: pos.x + (Math.random() - 0.5) * 6,
      y: pos.y - 2,
      vx: Math.cos(ang) * ps,
      vy: Math.sin(ang) * ps,
      life,
      maxLife: life,
      r: 1.2 + Math.random() * 1.6,
      color,
    });
  }
  return out;
}

/**
 * Cap the live particle list to MAX_PARTICLES by dropping the oldest.
 * Call this after pushing new particles so the array never grows unbounded.
 */
export function capParticles(particles: Particle[]): void {
  if (particles.length > MAX_PARTICLES) {
    particles.splice(0, particles.length - MAX_PARTICLES);
  }
}
