/**
 * Seeded pseudo-random number generator (Mulberry32).
 * Deterministic: same seed always produces same sequence.
 */
export interface Rng {
  /** Returns a float in [0, 1). */
  next(): number;
  /** Returns an integer in [min, max] inclusive. */
  nextInt(min: number, max: number): number;
  /** Returns a float in [min, max). */
  nextFloat(min: number, max: number): number;
}

function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) >>> 0;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRng(seed: number): Rng {
  const raw = mulberry32(seed);
  return {
    next: raw,
    nextInt(min, max): number {
      return Math.floor(raw() * (max - min + 1)) + min;
    },
    nextFloat(min, max): number {
      return raw() * (max - min) + min;
    },
  };
}

/** Derive a child seed from a base seed + integer index. */
export function deriveSeed(baseSeed: number, index: number): number {
  return (baseSeed ^ (index * 2654435761)) >>> 0;
}
