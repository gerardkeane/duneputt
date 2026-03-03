import { describe, it, expect } from "vitest";
import { createRng, deriveSeed } from "./rng.js";

describe("createRng", () => {
  it("produces deterministic output for a fixed seed", () => {
    const rng1 = createRng(42);
    const rng2 = createRng(42);
    const out1 = Array.from({ length: 10 }, () => rng1.next());
    const out2 = Array.from({ length: 10 }, () => rng2.next());
    expect(out1).toEqual(out2);
  });

  it("produces different output for different seeds", () => {
    const rng1 = createRng(1);
    const rng2 = createRng(2);
    const out1 = rng1.next();
    const out2 = rng2.next();
    expect(out1).not.toEqual(out2);
  });

  it("nextInt stays within range", () => {
    const rng = createRng(99);
    for (let i = 0; i < 100; i++) {
      const v = rng.nextInt(5, 15);
      expect(v).toBeGreaterThanOrEqual(5);
      expect(v).toBeLessThanOrEqual(15);
    }
  });

  it("nextFloat stays within range", () => {
    const rng = createRng(7);
    for (let i = 0; i < 100; i++) {
      const v = rng.nextFloat(-10, 10);
      expect(v).toBeGreaterThanOrEqual(-10);
      expect(v).toBeLessThan(10);
    }
  });
});

describe("deriveSeed", () => {
  it("produces a different seed per hole index", () => {
    const base = 12345;
    const s0 = deriveSeed(base, 0);
    const s1 = deriveSeed(base, 1);
    const s2 = deriveSeed(base, 2);
    expect(s0).not.toEqual(s1);
    expect(s1).not.toEqual(s2);
  });

  it("is deterministic", () => {
    expect(deriveSeed(999, 3)).toEqual(deriveSeed(999, 3));
  });
});
