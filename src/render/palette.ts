/** Desert colour palettes — one cycles every hole. */

export interface Palette {
  skyTop: string;
  skyBot: string;
  sandFill: string;
  sandStroke: string;
  ballColor: string;
  /** Highlight tint used for particles and cup flag. */
  accent: string;
}

// Five palettes cycling as hole count increases.
const PALETTES: readonly Palette[] = [
  // 0 — midday dune (default)
  {
    skyTop: "#2c1e0f",
    skyBot: "#4a3520",
    sandFill: "#c8a96a",
    sandStroke: "#e0c078",
    ballColor: "#f5f0e8",
    accent: "#d4401a",
  },
  // 1 — bleached noon
  {
    skyTop: "#3a3018",
    skyBot: "#6a5828",
    sandFill: "#dfc870",
    sandStroke: "#f8e07a",
    ballColor: "#fffff0",
    accent: "#e06010",
  },
  // 2 — red dusk
  {
    skyTop: "#200a10",
    skyBot: "#4a1a20",
    sandFill: "#c06845",
    sandStroke: "#e08055",
    ballColor: "#fff0e8",
    accent: "#e04020",
  },
  // 3 — violet twilight
  {
    skyTop: "#0c0a22",
    skyBot: "#281840",
    sandFill: "#9a7c68",
    sandStroke: "#c09878",
    ballColor: "#e8e0f0",
    accent: "#a040d0",
  },
  // 4 — cool dawn
  {
    skyTop: "#101820",
    skyBot: "#2a3a44",
    sandFill: "#9a9068",
    sandStroke: "#c0aa78",
    ballColor: "#f0f8ff",
    accent: "#40a0d0",
  },
];

export function getPalette(holeNumber: number): Palette {
  return PALETTES[(holeNumber - 1) % PALETTES.length]!;
}

/** Linearly interpolate two hex colours. */
function lerpHex(a: string, b: string, t: number): string {
  const r1 = parseInt(a.slice(1, 3), 16);
  const g1 = parseInt(a.slice(3, 5), 16);
  const b1 = parseInt(a.slice(5, 7), 16);
  const r2 = parseInt(b.slice(1, 3), 16);
  const g2 = parseInt(b.slice(3, 5), 16);
  const b2 = parseInt(b.slice(5, 7), 16);
  const r = Math.round(r1 + (r2 - r1) * t)
    .toString(16)
    .padStart(2, "0");
  const g = Math.round(g1 + (g2 - g1) * t)
    .toString(16)
    .padStart(2, "0");
  const bl = Math.round(b1 + (b2 - b1) * t)
    .toString(16)
    .padStart(2, "0");
  return `#${r}${g}${bl}`;
}

/** Interpolate two palettes (t = 0 → a, t = 1 → b). */
export function lerpPalette(a: Palette, b: Palette, t: number): Palette {
  return {
    skyTop: lerpHex(a.skyTop, b.skyTop, t),
    skyBot: lerpHex(a.skyBot, b.skyBot, t),
    sandFill: lerpHex(a.sandFill, b.sandFill, t),
    sandStroke: lerpHex(a.sandStroke, b.sandStroke, t),
    ballColor: lerpHex(a.ballColor, b.ballColor, t),
    accent: lerpHex(a.accent, b.accent, t),
  };
}
