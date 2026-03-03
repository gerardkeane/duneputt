/** localStorage persistence for DunePutt. */

const K_SEED = "dp_seed";
const K_HOLE = "dp_hole";
const K_TOTAL = "dp_total";

export interface SaveData {
  seed: number;
  holeNumber: number;
  totalStrokes: number;
}

export function loadSave(): SaveData | null {
  try {
    const seed = localStorage.getItem(K_SEED);
    const hole = localStorage.getItem(K_HOLE);
    const total = localStorage.getItem(K_TOTAL);
    if (seed !== null && hole !== null && total !== null) {
      const s = parseInt(seed, 16);
      const h = parseInt(hole, 10);
      const t = parseInt(total, 10);
      if (isFinite(s) && isFinite(h) && h >= 1 && isFinite(t) && t >= 0) {
        return { seed: s, holeNumber: h, totalStrokes: t };
      }
    }
  } catch {
    /* localStorage unavailable (private mode, etc.) */
  }
  return null;
}

export function writeSave(data: SaveData): void {
  try {
    localStorage.setItem(K_SEED, data.seed.toString(16));
    localStorage.setItem(K_HOLE, data.holeNumber.toString(10));
    localStorage.setItem(K_TOTAL, data.totalStrokes.toString(10));
  } catch {
    /* ignore */
  }
}

export function clearSave(): void {
  try {
    [K_SEED, K_HOLE, K_TOTAL].forEach((k) => localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}
