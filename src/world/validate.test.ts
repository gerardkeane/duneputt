import { describe, it, expect } from "vitest";
import { validateHole } from "./validate.js";
import { buildTestHole } from "./holeGen.js";
import type { HoleData } from "./holeGen.js";

describe("validateHole", () => {
  it("accepts the hand-built test hole", () => {
    const hole = buildTestHole();
    expect(validateHole(hole).valid).toBe(true);
  });

  it("rejects a hole where cup is behind the tee", () => {
    const hole = buildTestHole();
    const bad: HoleData = {
      ...hole,
      cup: { x: hole.tee.x - 100, y: hole.cup.y },
    };
    const result = validateHole(bad);
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/behind/i);
  });

  it("rejects a hole with fewer than 2 terrain points", () => {
    const hole = buildTestHole();
    const bad: HoleData = { ...hole, points: [{ x: 0, y: 0 }], segments: [] };
    const result = validateHole(bad);
    expect(result.valid).toBe(false);
  });
});
