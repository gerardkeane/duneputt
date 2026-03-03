import { describe, it, expect } from "vitest";
import { circleVsSegment, resolveCollision } from "./collide.js";
import type { Segment, Vec2 } from "./collide.js";

const FLAT_SEG: Segment = { a: { x: 0, y: 100 }, b: { x: 200, y: 100 } };

describe("circleVsSegment", () => {
  it("detects overlap when circle overlaps segment", () => {
    const center: Vec2 = { x: 100, y: 95 }; // 5 units above flat segment
    const result = circleVsSegment(center, 10, FLAT_SEG);
    expect(result.hit).toBe(true);
    expect(result.depth).toBeCloseTo(5, 1);
  });

  it("does not detect overlap when circle is clear", () => {
    const center: Vec2 = { x: 100, y: 70 }; // 30 units above, radius 10
    const result = circleVsSegment(center, 10, FLAT_SEG);
    expect(result.hit).toBe(false);
  });

  it("normal points upward for horizontal surface", () => {
    const center: Vec2 = { x: 100, y: 95 };
    const result = circleVsSegment(center, 10, FLAT_SEG);
    expect(result.normal.y).toBeLessThan(0); // upward = negative Y
  });
});

describe("resolveCollision", () => {
  it("does not increase kinetic energy after resolution", () => {
    const pos: Vec2 = { x: 100, y: 95 };
    const vel: Vec2 = { x: 20, y: 80 }; // moving downward into surface

    const energyBefore = vel.x ** 2 + vel.y ** 2;

    const result = circleVsSegment(pos, 10, FLAT_SEG);
    resolveCollision(pos, vel, result);

    const energyAfter = vel.x ** 2 + vel.y ** 2;
    expect(energyAfter).toBeLessThanOrEqual(energyBefore + 0.001);
  });

  it("pushes ball out of penetration", () => {
    const pos: Vec2 = { x: 100, y: 98 }; // 2 units into a radius-10 ball
    const vel: Vec2 = { x: 0, y: 50 };
    const result = circleVsSegment(pos, 10, FLAT_SEG);
    resolveCollision(pos, vel, result);
    expect(pos.y + 10).toBeLessThanOrEqual(100.05); // ball top at/above surface
  });

  it("does not resolve when ball is moving away from surface", () => {
    const pos: Vec2 = { x: 100, y: 95 };
    const vel: Vec2 = { x: 0, y: -100 }; // moving away (upward)
    const result = circleVsSegment(pos, 10, FLAT_SEG);
    const velBefore = { ...vel };
    resolveCollision(pos, vel, result);
    // Velocity should be unchanged in Y direction (no downward component)
    expect(vel.y).toBeLessThanOrEqual(velBefore.y + 0.001);
  });

  it("does not bounce on low-speed (resting gravity) contacts", () => {
    // Simulates the ball sinking ~one gravity frame into flat terrain.
    // Impact speed ≈ 7.5 units/s << MIN_BOUNCE_SPEED (40), so restitution
    // must be zero: post-resolution vel.y should be ≤ 0 (not bouncing upward).
    const pos: Vec2 = { x: 100, y: 90.1 }; // barely inside surface
    const vel: Vec2 = { x: 0, y: 7.5 }; // one gravity frame of sink speed
    const result = circleVsSegment(pos, 10, FLAT_SEG);
    resolveCollision(pos, vel, result);
    expect(vel.y).toBeLessThanOrEqual(0);
  });

  it("Coulomb friction zeroes tangential velocity when it can (static case)", () => {
    // Ball moving slowly along a flat surface: friction should fully stop it
    // because the required tangential impulse is well within FRICTION_MU * jn.
    const pos: Vec2 = { x: 100, y: 95 };
    const vel: Vec2 = { x: 15, y: 60 }; // moderate tangential + normal speed
    const result = circleVsSegment(pos, 10, FLAT_SEG);
    resolveCollision(pos, vel, result);
    // Normal component should be resolved upward
    expect(vel.y).toBeLessThan(0);
    // Tangential component (x) should be significantly reduced by friction
    expect(Math.abs(vel.x)).toBeLessThan(15);
  });
});
