import type { Vec2 } from "../physics/collide.js";

/**
 * Reference world height (units). The terrain is authored in this coordinate
 * space; the canvas transform scales it to fill the actual screen height.
 */
export const WORLD_VIEW_H = 960;

export interface Camera {
  /** World X of the left edge of the viewport. */
  x: number;
  /** World Y of the top edge (fixed — no vertical scroll). */
  y: number;
  /** Visible width in world units (= canvas.width / scale). */
  viewW: number;
  /** Visible height in world units (= WORLD_VIEW_H). */
  viewH: number;
  /** Canvas pixels per world unit. Applied as ctx.scale(scale, scale). */
  scale: number;
}

export function createCamera(canvasW: number, canvasH: number): Camera {
  const scale = canvasH > 0 ? canvasH / WORLD_VIEW_H : 1;
  return {
    x: 0,
    y: 0,
    viewW: scale > 0 ? canvasW / scale : canvasW,
    viewH: WORLD_VIEW_H,
    scale,
  };
}

/**
 * Lerp the camera to follow the ball horizontally and vertically.
 *
 * Horizontal: keeps the ball 38% from the left edge, clamped so the start
 *   and end of the hole stay in frame.
 * Vertical: gently pans ±100 world units so high arcing shots stay visible.
 *   The pan is slower (3× factor) to feel cinematic rather than jittery.
 */
export function updateCamera(
  cam: Camera,
  ballPos: Vec2,
  holeWidth: number,
  dt: number,
): void {
  // Horizontal
  const targetX = ballPos.x - cam.viewW * 0.38;
  const maxX = Math.max(0, holeWidth - cam.viewW);
  const clampedX = Math.max(0, Math.min(maxX, targetX));
  cam.x += (clampedX - cam.x) * Math.min(1, 6 * dt);

  // Vertical — follow ball but stay within ±100 world units of 0
  const targetY = ballPos.y - cam.viewH * 0.45;
  const clampedY = Math.max(-133, Math.min(133, targetY));
  cam.y += (clampedY - cam.y) * Math.min(1, 3 * dt);
}

/**
 * World → screen-space position (world units, before canvas scale transform).
 * These coordinates are passed directly to canvas drawing calls while
 * ctx.scale(cam.scale, cam.scale) is active.
 */
export function worldToScreen(cam: Camera, wx: number, wy: number): Vec2 {
  return { x: wx - cam.x, y: wy - cam.y };
}

/** Screen-space → world coordinates. Accounts for camera offset only (not scale). */
export function screenToWorld(cam: Camera, sx: number, sy: number): Vec2 {
  return { x: sx + cam.x, y: sy + cam.y };
}
