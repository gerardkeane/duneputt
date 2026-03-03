import type { Segment, Vec2 } from "../physics/collide.js";
import { BALL_RADIUS } from "../physics/ball.js";
import { WORLD_VIEW_H } from "../render/camera.js";
import { createRng, deriveSeed } from "./rng.js";
import type { Rng } from "./rng.js";

export const CUP_RADIUS = 14;
export const CUP_DEPTH = 18;
export const CUP_INNER_HALF_W = 10;
export const WORLD_HEIGHT = WORLD_VIEW_H + 200;

export interface HoleData {
  points: Vec2[];
  segments: Segment[];
  tee: Vec2;
  cup: Vec2;
  width: number;
  holeNumber: number;
}

// ── Terrain Y bounds ──────────────────────────────────────────────────────
const MIN_Y = WORLD_VIEW_H * 0.22; //  ~158
const MAX_Y = WORLD_VIEW_H * 0.76; //  ~547
const START_Y = WORLD_VIEW_H * 0.52; //  ~374

export function pointsToSegments(points: Vec2[]): Segment[] {
  const segs: Segment[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    if (a !== undefined && b !== undefined) segs.push({ a, b });
  }
  return segs;
}

/** Linear interpolation of terrain height at world-X from a sorted point list. */
export function terrainYAtX(points: Vec2[], x: number): number {
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    if (x >= a.x && x <= b.x) {
      const t = (x - a.x) / (b.x - a.x);
      return a.y + (b.y - a.y) * t;
    }
  }
  return points[points.length - 1]!.y;
}

/**
 * Inject a V-shaped pit into a sorted control-point list.
 * Adds three extra points: left-rim, bottom, right-rim.
 * The caller must re-sort ctrlPoints by X after all injections.
 */
function injectPit(ctrlPoints: Vec2[], pitX: number, rng: Rng): void {
  const baseY = terrainYAtX(ctrlPoints, pitX);
  const depth = rng.nextFloat(70, 130);
  const halfW = rng.nextFloat(20, 55);
  ctrlPoints.push(
    { x: pitX - halfW, y: Math.min(MAX_Y, baseY + 5) },
    { x: pitX, y: Math.min(MAX_Y, baseY + depth) },
    { x: pitX + halfW, y: Math.min(MAX_Y, baseY + 5) },
  );
}

/**
 * Carve a physical cup depression into a sorted densified point list.
 * Replaces any points inside [cupX - CUP_RADIUS, cupX + CUP_RADIUS] with a
 * 4-point trapezoid: left-rim → left-wall-base → right-wall-base → right-rim.
 * cupY should be the terrain height at cupX BEFORE this call (= rim level).
 */
function insertCupDepression(points: Vec2[], cupX: number, cupY: number): void {
  const lo = cupX - CUP_RADIUS;
  const hi = cupX + CUP_RADIUS;
  let start = 0;
  while (start < points.length && points[start]!.x < lo) start++;
  let end = start;
  while (end < points.length && points[end]!.x <= hi) end++;
  points.splice(
    start,
    end - start,
    { x: lo, y: cupY },
    { x: cupX - CUP_INNER_HALF_W, y: cupY + CUP_DEPTH },
    { x: cupX + CUP_INNER_HALF_W, y: cupY + CUP_DEPTH },
    { x: hi, y: cupY },
  );
}

/**
 * Procedurally generate a hole from (holeNumber, baseSeed, startY).
 *
 * Algorithm:
 *  1. Sparse random-walk control points, starting at startY.
 *     The first 2 steps drift gently from startY toward the centre so the
 *     terrain flows smoothly from the previous cup position.
 *  2. Inject V-pit features (count scales with difficulty).
 *  3. Sort + densify control points into the final polyline.
 *  4. Place tee (left edge, at startY height) and cup (flattest spot in
 *     right 40–70% of hole).
 *
 * @param holeNumber  1-based hole index (affects difficulty and cup distance)
 * @param baseSeed    Master seed for this run
 * @param startY      Terrain Y at x=0 — set to previous cup's Y for seamless chain
 */
export function generateHole(
  holeNumber: number,
  baseSeed: number,
  startY: number = START_Y,
): HoleData {
  const rng = createRng(deriveSeed(baseSeed, holeNumber));
  const difficulty = Math.min(1.0, (holeNumber - 1) / 12);

  // Hole width grows with difficulty
  const holeWidth = Math.round(
    rng.nextFloat(1200 + difficulty * 500, 1600 + difficulty * 900),
  );

  // ── 1. Sparse control points (random walk) ────────────────────────────
  const CTRL_SPACING = 130;
  const numCtrl = Math.ceil(holeWidth / CTRL_SPACING) + 2;
  const ctrlPoints: Vec2[] = [];

  // Clamp startY to valid range
  let y = Math.max(MIN_Y + 20, Math.min(MAX_Y - 20, startY));

  for (let i = 0; i < numCtrl; i++) {
    const x = i * CTRL_SPACING;
    ctrlPoints.push({ x, y: Math.max(MIN_Y, Math.min(MAX_Y, y)) });

    const maxStep = 35 + difficulty * 75;
    if (i < 2) {
      // Near the tee: drift gently toward centre so terrain isn't extreme
      const centreGravity = (START_Y - y) * 0.25;
      y += centreGravity + rng.nextFloat(-maxStep * 0.5, maxStep * 0.5);
    } else {
      y += rng.nextFloat(-maxStep, maxStep);
    }
    y = Math.max(MIN_Y, Math.min(MAX_Y, y));
  }

  // ── 2. Inject pits ────────────────────────────────────────────────────
  // Pits appear from hole 4 onwards; max 2 at full difficulty.
  const numPits = difficulty > 0.25 ? rng.nextInt(0, Math.floor(difficulty * 2.2)) : 0;
  for (let p = 0; p < numPits; p++) {
    // Place pit in the left 60% of the hole (before the cup zone)
    const pitX = rng.nextFloat(holeWidth * 0.18, holeWidth * 0.58);
    injectPit(ctrlPoints, pitX, rng);
  }

  // Sort by X after pit injection
  ctrlPoints.sort((a, b) => a.x - b.x);

  // ── 3. Densify into final polyline ────────────────────────────────────
  const DENSE_SPACING = 50;
  const points: Vec2[] = [];

  for (let i = 0; i < ctrlPoints.length - 1; i++) {
    const a = ctrlPoints[i]!;
    const b = ctrlPoints[i + 1]!;
    const steps = Math.max(1, Math.round((b.x - a.x) / DENSE_SPACING));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      points.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  const last = ctrlPoints[ctrlPoints.length - 1]!;
  points.push({ x: last.x, y: last.y });

  // ── 4. Tee (left) ─────────────────────────────────────────────────────
  const teeX = 90;
  const teeY = terrainYAtX(points, teeX) - BALL_RADIUS;

  // ── 5. Cup: flattest spot in right 40–70% of hole ─────────────────────
  const cupMinX = holeWidth * 0.40;
  const cupMaxX = holeWidth * 0.70;
  let bestCupX = rng.nextFloat(cupMinX, cupMaxX);
  let bestSlope = Infinity;
  const PROBE = 40;
  for (let cx = cupMinX; cx <= cupMaxX; cx += PROBE) {
    const slope = Math.abs(
      terrainYAtX(points, cx + PROBE * 0.5) - terrainYAtX(points, cx - PROBE * 0.5),
    );
    if (slope < bestSlope) {
      bestSlope = slope;
      bestCupX = cx;
    }
  }
  const cupX = Math.round(bestCupX);
  const cupY = terrainYAtX(points, cupX);
  insertCupDepression(points, cupX, cupY);

  return {
    points,
    segments: pointsToSegments(points),
    tee: { x: teeX, y: teeY },
    cup: { x: cupX, y: cupY },
    width: holeWidth,
    holeNumber,
  };
}

/** Hand-built hole — preserved for unit tests. */
export function buildTestHole(): HoleData {
  const points: Vec2[] = [
    { x: 0, y: 380 },
    { x: 120, y: 390 },
    { x: 220, y: 420 },
    { x: 340, y: 460 },
    { x: 440, y: 430 },
    { x: 520, y: 380 },
    { x: 580, y: 350 },
    { x: 650, y: 380 },
    { x: 720, y: 400 },
    { x: 800, y: 360 },
    { x: 870, y: 320 },
    { x: 950, y: 310 },
    { x: 1100, y: 315 },
    { x: 1200, y: 340 },
    { x: 1300, y: 380 },
  ];
  const teeX = 80;
  const teeY = terrainYAtX(points, teeX) - BALL_RADIUS;
  const cupX = 980;
  const cupY = terrainYAtX(points, cupX);
  insertCupDepression(points, cupX, cupY);
  return {
    points,
    segments: pointsToSegments(points),
    tee: { x: teeX, y: teeY },
    cup: { x: cupX, y: cupY },
    width: 1400,
    holeNumber: 0,
  };
}

export function isOutOfBounds(pos: Vec2, holeWidth: number): boolean {
  return pos.x < -50 || pos.x > holeWidth + 50 || pos.y > WORLD_HEIGHT;
}

export function isInCup(ballPos: Vec2, cup: Vec2): boolean {
  // Physical entry: ball centre must be below the rim and within the opening.
  const dx = Math.abs(ballPos.x - cup.x);
  const dy = ballPos.y - cup.y; // positive = below rim (Y-down)
  return dx < CUP_RADIUS - BALL_RADIUS && dy > 0;
}
