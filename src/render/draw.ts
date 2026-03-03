import type { BallState } from "../physics/ball.js";
import type { HoleData } from "../world/holeGen.js";
import { CUP_RADIUS, CUP_DEPTH, CUP_INNER_HALF_W, terrainYAtX } from "../world/holeGen.js";
import type { Camera } from "./camera.js";
import { worldToScreen } from "./camera.js";
import type { AimState } from "../game/input.js";
import type { DebugSettings } from "../ui/settings.js";
import type { Vec2 } from "../physics/collide.js";
import type { Palette } from "./palette.js";
import type { Particle } from "./particles.js";

/** A single star in normalized screen space. Generated once per hole. */
export interface Star {
  /** Horizontal position [0, 1] relative to canvas width. */
  nx: number;
  /** Vertical position [0, 1] relative to canvas height. */
  ny: number;
  /** Radius in canvas pixels. */
  r: number;
  /** Base opacity [0, 1]. */
  alpha: number;
}

/**
 * One parallax dune silhouette layer. Three are generated per hole (back →
 * front) with increasing scroll speed and sand-colour saturation.
 */
export interface ParallaxLayer {
  /** Fraction of camera scroll speed (0 = sky-fixed, 1 = terrain speed). */
  scrollFactor: number;
  /** Baseline Y as fraction of canvas height. */
  yBaseFraction: number;
  /** Sine-wave amplitude as fraction of canvas height. */
  amplitudeFraction: number;
  /** Wave cycles per 1 000 canvas pixels of horizontal travel. */
  frequency: number;
  /** Phase offset in radians. */
  phase: number;
}

/** A terrain decoration (cactus or rock) — position + shape params, seeded per hole. */
export interface Decoration {
  /** World X position (at terrain surface). */
  x: number;
  /** World Y position (terrain surface Y). */
  y: number;
  kind: "cactus" | "rock";
  /** Uniform scale multiplier [0.6, 1.5]. */
  scale: number;
  /** [0, 1] drives arm count / rock shape variety. */
  variant: number;
}

/** Moon disc position + crescent angle — seeded per hole. */
export interface CelestialBody {
  /** Normalized horizontal position [0, 1]. */
  nx: number;
  /** Normalized vertical position [0, 1] (upper sky). */
  ny: number;
  /** Radius as fraction of Math.min(canvasW, canvasH). */
  radiusFraction: number;
  /** Angle (radians) pointing toward the crescent shadow. */
  crescentAngle: number;
}

// ── Fixed colours (not palette-driven) ───────────────────────────────────────
const CUP_COLOR = "#1a0f00";
const FLAG_POLE = "#8c6a3a";
const AIM_LINE = "rgba(255,220,100,0.75)";
const AIM_POWER = "rgba(255,100,60,0.85)";
const DEBUG_NORMAL = "rgba(80,200,80,0.8)";
const DEBUG_VEL = "rgba(80,140,255,0.9)";
const DEBUG_SLEEP_ZZZ = "rgba(180,230,255,0.9)";
const DEBUG_RING_SLEEP = "rgba(120,220,255,0.75)";
const DEBUG_RING_GROUNDED = "rgba(255,200,60,0.65)";
const DEBUG_RING_AIR = "rgba(255,80,60,0.55)";

// ── Decoration helpers ────────────────────────────────────────────────────────

/** Draw a rounded-corner rectangle path (no fill/stroke — caller decides). */
function rrect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const cr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + cr, y);
  ctx.lineTo(x + w - cr, y);
  ctx.arcTo(x + w, y, x + w, y + cr, cr);
  ctx.lineTo(x + w, y + h - cr);
  ctx.arcTo(x + w, y + h, x + w - cr, y + h, cr);
  ctx.lineTo(x + cr, y + h);
  ctx.arcTo(x, y + h, x, y + h - cr, cr);
  ctx.lineTo(x, y + cr);
  ctx.arcTo(x, y, x + cr, y, cr);
  ctx.closePath();
}

function drawCactus(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  scale: number,
  variant: number,
): void {
  const h = 44 * scale;
  const tw = 6 * scale; // trunk half-width
  const aw = 5 * scale; // arm thickness

  ctx.fillStyle = "#4a7535";

  // Trunk
  rrect(ctx, sx - tw, sy - h, tw * 2, h, tw);
  ctx.fill();

  // Left arm: horizontal bar then vertical rise
  const lLen = 14 * scale;
  const lEY = sy - h * 0.55; // elbow Y
  const lVH = 12 * scale; // vertical height above elbow
  rrect(ctx, sx - tw - lLen, lEY, lLen + tw, aw, aw / 2);
  ctx.fill();
  rrect(ctx, sx - tw - lLen, lEY - lVH, aw, lVH + aw, aw / 2);
  ctx.fill();

  // Right arm (only when variant > 0.3)
  if (variant > 0.3) {
    const rLen = 11 * scale;
    const rEY = sy - h * 0.40;
    const rVH = 10 * scale;
    rrect(ctx, sx + tw - aw, rEY, rLen + aw, aw, aw / 2);
    ctx.fill();
    rrect(ctx, sx + tw + rLen - aw, rEY - rVH, aw, rVH + aw, aw / 2);
    ctx.fill();
  }
}

function drawRock(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  scale: number,
  variant: number,
): void {
  const rx = (12 + variant * 9) * scale;
  const ry = (7 + variant * 4) * scale;

  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(variant * 0.55 - 0.25);

  // Body
  ctx.beginPath();
  ctx.ellipse(0, -ry * 0.55, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#7a6655";
  ctx.fill();

  // Underside shadow
  ctx.beginPath();
  ctx.ellipse(rx * 0.1, -ry * 0.15, rx * 0.68, ry * 0.38, 0, 0, Math.PI);
  ctx.fillStyle = "rgba(0,0,0,0.18)";
  ctx.fill();

  // Highlight
  ctx.beginPath();
  ctx.ellipse(-rx * 0.22, -ry * 1.0, rx * 0.32, ry * 0.28, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.fill();

  ctx.restore();
}

/** Relative luminance of a #rrggbb hex colour (0 = black, 1 = white). */
function skyLuminance(hex: string): number {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/** Linearly mix two #rrggbb colours and return an rgba() string. */
function mixHexRgba(a: string, b: string, t: number, alpha: number): string {
  const r = Math.round(parseInt(a.slice(1, 3), 16) + (parseInt(b.slice(1, 3), 16) - parseInt(a.slice(1, 3), 16)) * t);
  const g = Math.round(parseInt(a.slice(3, 5), 16) + (parseInt(b.slice(3, 5), 16) - parseInt(a.slice(3, 5), 16)) * t);
  const bl = Math.round(parseInt(a.slice(5, 7), 16) + (parseInt(b.slice(5, 7), 16) - parseInt(a.slice(5, 7), 16)) * t);
  return `rgba(${r},${g},${bl},${alpha.toFixed(2)})`;
}

/** Fill the canvas with the sky gradient and starfield (called before ctx.scale transform). */
export function drawBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  palette: Palette,
  stars: readonly Star[],
): void {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, palette.skyTop);
  grad.addColorStop(1, palette.skyBot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Stars fade out in brighter skies (lighter skyTop → lower visibility).
  // All current palettes are dark so stars are generally well-visible.
  const visibility = Math.max(0, 1 - skyLuminance(palette.skyTop) * 4);
  if (visibility < 0.02) return;

  ctx.fillStyle = "#ffffff";
  for (const star of stars) {
    ctx.globalAlpha = star.alpha * visibility;
    ctx.beginPath();
    ctx.arc(star.nx * w, star.ny * h, star.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/**
 * Draw the moon disc + crescent in canvas-pixel space (before ctx.scale).
 * The crescent is formed by overlaying an offset disc in the exact sky-gradient
 * colour at the moon's vertical position, so it blends perfectly.
 */
export function drawCelestialBody(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  body: CelestialBody,
  palette: Palette,
): void {
  const cx = body.nx * w;
  const cy = body.ny * h;
  const r = body.radiusFraction * Math.min(w, h);

  // Full moon disc — warm white
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(245,240,212,0.92)";
  ctx.fill();

  // Crescent shadow: a slightly smaller disc in the sky-gradient colour at this
  // vertical position, offset in the crescent direction.
  const skyHere = mixHexRgba(palette.skyTop, palette.skyBot, Math.min(1, body.ny * 1.4), 1.0);
  const sdx = Math.cos(body.crescentAngle) * r * 0.52;
  const sdy = Math.sin(body.crescentAngle) * r * 0.52;
  ctx.beginPath();
  ctx.arc(cx + sdx, cy + sdy, r * 0.86, 0, Math.PI * 2);
  ctx.fillStyle = skyHere;
  ctx.fill();
}

/**
 * Draw 3 parallax dune silhouette layers behind the terrain (before ctx.scale).
 * Layers scroll at a fraction of the camera speed and blend from sky-hued
 * (far) to sand-hued (near) for atmospheric depth.
 */
export function drawParallax(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  layers: readonly ParallaxLayer[],
  cam: Camera,
  palette: Palette,
): void {
  // How much each layer blends toward sand colour (vs sky colour)
  const sandBlends = [0.18, 0.46, 0.74];
  const alphas = [0.68, 0.73, 0.79];
  const WAVE_STEPS = 64;

  for (let i = 0; i < layers.length; i++) {
    const layer = layers[i]!;
    const color = mixHexRgba(palette.skyBot, palette.sandFill, sandBlends[i] ?? 0.5, alphas[i] ?? 0.7);
    // Scroll offset in canvas pixels (parallax fraction of camera travel)
    const scrollPx = cam.x * cam.scale * layer.scrollFactor;
    const baseY = layer.yBaseFraction * h;
    const amp = layer.amplitudeFraction * h;
    const freqRad = layer.frequency * Math.PI * 2 * 0.001; // cycles per 1 000 px

    ctx.beginPath();
    for (let s = 0; s <= WAVE_STEPS; s++) {
      const px = (s / WAVE_STEPS) * w;
      const py = baseY + Math.sin((px + scrollPx) * freqRad + layer.phase) * amp;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }
}

/** Draw terrain polyline and filled sand (called inside ctx.scale transform). */
export function drawTerrain(
  ctx: CanvasRenderingContext2D,
  hole: HoleData,
  cam: Camera,
  worldH: number,
  palette: Palette,
): void {
  const pts = hole.points;
  if (pts.length === 0) return;

  const first = worldToScreen(cam, pts[0]!.x, pts[0]!.y);

  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  for (let i = 1; i < pts.length; i++) {
    const p = worldToScreen(cam, pts[i]!.x, pts[i]!.y);
    ctx.lineTo(p.x, p.y);
  }
  const last = worldToScreen(cam, pts[pts.length - 1]!.x, pts[pts.length - 1]!.y);
  ctx.lineTo(last.x, worldH + 10);
  ctx.lineTo(first.x, worldH + 10);
  ctx.closePath();
  ctx.fillStyle = palette.sandFill;
  ctx.fill();

  // ── Sand texture (clipped to terrain polygon) ─────────────────────────────
  // After ctx.fill() the path is still active; ctx.clip() uses it.
  ctx.save();
  ctx.clip();

  // Depth gradient: pale highlight at terrain surface, subtle darkening deeper
  const depthGrad = ctx.createLinearGradient(0, 0, 0, cam.viewH);
  depthGrad.addColorStop(0.0, "rgba(255,248,200,0.07)");
  depthGrad.addColorStop(0.28, "rgba(0,0,0,0)");
  depthGrad.addColorStop(1.0, "rgba(0,0,0,0.09)");
  ctx.fillStyle = depthGrad;
  ctx.fillRect(0, 0, cam.viewW, cam.viewH);

  // Stipple dots: staggered hex-packing grid in world-unit space.
  // Limits to visible area so dot count stays well under ~1 000 per frame.
  const STEP = 30; // world units between dots
  const xStart = Math.floor(cam.x / STEP) * STEP;
  const xEnd = cam.x + cam.viewW + STEP;
  const yStart = Math.floor(cam.y / STEP) * STEP;
  const yEnd = cam.y + cam.viewH + STEP;
  ctx.fillStyle = "rgba(255,255,255,0.055)";
  for (let wx = xStart; wx < xEnd; wx += STEP) {
    const stagger = (Math.floor(wx / STEP) & 1) * (STEP * 0.5);
    for (let wy = yStart + stagger; wy < yEnd; wy += STEP) {
      const s = worldToScreen(cam, wx, wy);
      ctx.fillRect(s.x - 1, s.y - 1, 2, 2);
    }
  }

  ctx.restore();
  // ─────────────────────────────────────────────────────────────────────────

  // Surface highlight line
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  for (let i = 1; i < pts.length; i++) {
    const p = worldToScreen(cam, pts[i]!.x, pts[i]!.y);
    ctx.lineTo(p.x, p.y);
  }
  ctx.strokeStyle = palette.sandStroke;
  ctx.lineWidth = 2;
  ctx.stroke();
}

/**
 * Draw decorations (cacti + rocks) that sit on the terrain surface.
 * Call inside the ctx.scale transform, after drawTerrain.
 */
export function drawDecorations(
  ctx: CanvasRenderingContext2D,
  decorations: readonly Decoration[],
  cam: Camera,
): void {
  for (const dec of decorations) {
    const s = worldToScreen(cam, dec.x, dec.y);
    // Skip anything well outside the viewport
    if (s.x < -150 || s.x > cam.viewW + 150) continue;
    if (dec.kind === "cactus") {
      drawCactus(ctx, s.x, s.y, dec.scale, dec.variant);
    } else {
      drawRock(ctx, s.x, s.y, dec.scale, dec.variant);
    }
  }
}

/**
 * Draw a projected ground shadow for the ball on the terrain surface.
 * Call inside the ctx.scale transform, before drawBall.
 * Shadow shrinks and fades as the ball rises — invisible above 280 world units.
 */
export function drawBallShadow(
  ctx: CanvasRenderingContext2D,
  ball: BallState,
  hole: HoleData,
  cam: Camera,
): void {
  const groundY = terrainYAtX(hole.points, ball.pos.x);
  const heightAbove = ball.pos.y - groundY; // negative = underground
  if (heightAbove > 280 || heightAbove < -20) return;

  const t = Math.max(0, 1 - Math.max(0, heightAbove) / 280);
  const s = worldToScreen(cam, ball.pos.x, groundY);
  const rx = ball.radius * (0.55 + t * 0.85);
  const ry = ball.radius * 0.27;
  const alpha = t * 0.38;

  ctx.beginPath();
  ctx.ellipse(s.x, s.y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(0,0,0,${alpha.toFixed(2)})`;
  ctx.fill();
}

/** Draw the cup (physical trapezoid depression into terrain) and animated flag. */
export function drawCup(
  ctx: CanvasRenderingContext2D,
  cup: Vec2,
  cam: Camera,
  palette: Palette,
  time: number,
): void {
  // Physical cup depression — trapezoid matching the carved terrain shape.
  const rimLeft   = worldToScreen(cam, cup.x - CUP_RADIUS,        cup.y);
  const rimRight  = worldToScreen(cam, cup.x + CUP_RADIUS,        cup.y);
  const wallLeft  = worldToScreen(cam, cup.x - CUP_INNER_HALF_W,  cup.y + CUP_DEPTH);
  const wallRight = worldToScreen(cam, cup.x + CUP_INNER_HALF_W,  cup.y + CUP_DEPTH);

  ctx.beginPath();
  ctx.moveTo(rimLeft.x,   rimLeft.y);
  ctx.lineTo(wallLeft.x,  wallLeft.y);
  ctx.lineTo(wallRight.x, wallRight.y);
  ctx.lineTo(rimRight.x,  rimRight.y);
  ctx.closePath();
  ctx.fillStyle = CUP_COLOR;
  ctx.fill();

  // Flag pole at cup centre standing from rim level.
  const s  = worldToScreen(cam, cup.x, cup.y);
  const px = s.x + 2;
  const py = s.y;
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.lineTo(px, py - 40);
  ctx.strokeStyle = FLAG_POLE;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Waving banner — 6-vertex path; mid and tip vertices oscillate
  const w1 = Math.sin(time * 3.8) * 3.0;
  const w2 = Math.sin(time * 3.8 + 0.9) * 3.0;
  ctx.beginPath();
  ctx.moveTo(px, py - 40); // pole top (fixed)
  ctx.lineTo(px + 10 + w1, py - 36); // mid-top
  ctx.lineTo(px + 22 + w2, py - 31); // tip top
  ctx.lineTo(px + 20 + w2, py - 24); // tip bottom
  ctx.lineTo(px + 8 + w1, py - 28); // mid-bottom
  ctx.lineTo(px, py - 24); // pole bottom (fixed)
  ctx.closePath();
  ctx.fillStyle = palette.accent;
  ctx.fill();
}

/** Draw the tee marker. */
export function drawTee(
  ctx: CanvasRenderingContext2D,
  tee: Vec2,
  cam: Camera,
): void {
  const s = worldToScreen(cam, tee.x, tee.y);
  ctx.beginPath();
  ctx.moveTo(s.x - 12, s.y + 4);
  ctx.lineTo(s.x + 12, s.y + 4);
  ctx.lineTo(s.x, s.y - 6);
  ctx.closePath();
  ctx.fillStyle = "#a8d060";
  ctx.fill();
}

/** Draw the golf ball (no shadow — use drawBallShadow for the ground projection). */
export function drawBall(
  ctx: CanvasRenderingContext2D,
  ball: BallState,
  cam: Camera,
  palette: Palette,
): void {
  const s = worldToScreen(cam, ball.pos.x, ball.pos.y);

  // Ball body
  ctx.beginPath();
  ctx.arc(s.x, s.y, ball.radius, 0, Math.PI * 2);
  ctx.fillStyle = palette.ballColor;
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.15)";
  ctx.lineWidth = 1;
  ctx.stroke();
}

/** Draw the drag aim line and power arc. */
export function drawAimLine(
  ctx: CanvasRenderingContext2D,
  ball: BallState,
  aim: AimState,
  cam: Camera,
): void {
  if (!aim.isDragging || aim.dragVec === null) return;

  const origin = worldToScreen(cam, ball.pos.x, ball.pos.y);
  const drag = aim.dragVec;

  // drag is in canvas px; divide by cam.scale to get world units (we're inside
  // the ctx.scale(cam.scale) transform when this is called).
  const inv = cam.scale > 0 ? 1 / cam.scale : 1;
  const shotDx = -drag.x * inv;
  const shotDy = -drag.y * inv;
  const mag = Math.sqrt(shotDx * shotDx + shotDy * shotDy);
  if (mag < 1) return;

  // Dashed shot line
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(origin.x, origin.y);
  ctx.lineTo(origin.x + shotDx, origin.y + shotDy);
  ctx.strokeStyle = AIM_LINE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.setLineDash([]);

  // Power arc — ratio uses raw canvas-px magnitude so it's scale-invariant
  const rawMag = Math.sqrt(drag.x * drag.x + drag.y * drag.y);
  const powerNorm = Math.min(1, rawMag / aim.maxDragLen);
  ctx.beginPath();
  ctx.arc(
    origin.x,
    origin.y,
    ball.radius + 6,
    -Math.PI * 0.5,
    -Math.PI * 0.5 + Math.PI * 2 * powerNorm,
  );
  ctx.strokeStyle = AIM_POWER;
  ctx.lineWidth = 3;
  ctx.stroke();
}

/**
 * Draw sand impact particles.
 * Must be called inside the ctx.scale(cam.scale) transform so world coords work.
 */
export function drawParticles(
  ctx: CanvasRenderingContext2D,
  particles: readonly Particle[],
  cam: Camera,
): void {
  if (particles.length === 0) return;

  ctx.save();
  for (const p of particles) {
    const alpha = (p.life / p.maxLife) * 0.85;
    const s = worldToScreen(cam, p.x, p.y);
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(s.x, s.y, p.r, 0, Math.PI * 2);
    ctx.fillStyle = p.color;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

/** Draw debug overlays (normals, velocity, sleep ring). */
export function drawDebug(
  ctx: CanvasRenderingContext2D,
  ball: BallState,
  hole: HoleData,
  cam: Camera,
  settings: DebugSettings,
): void {
  if (!settings.showDebug) return;

  // Terrain segment normals (rotate segment tangent 90° CW in Y-down space)
  if (settings.showNormals) {
    ctx.strokeStyle = DEBUG_NORMAL;
    ctx.lineWidth = 1;
    for (const seg of hole.segments) {
      const mx = (seg.a.x + seg.b.x) / 2;
      const my = (seg.a.y + seg.b.y) / 2;
      const dx = seg.b.x - seg.a.x;
      const dy = seg.b.y - seg.a.y;
      const len = Math.sqrt(dx * dx + dy * dy);
      if (len === 0) continue;
      const nx = dy / len;
      const ny = -dx / len;
      const sm = worldToScreen(cam, mx, my);
      ctx.beginPath();
      ctx.moveTo(sm.x, sm.y);
      ctx.lineTo(sm.x + nx * 18, sm.y + ny * 18);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sm.x + nx * 18, sm.y + ny * 18, 2, 0, Math.PI * 2);
      ctx.fillStyle = DEBUG_NORMAL;
      ctx.fill();
    }
  }

  // Velocity vector
  if (settings.showVelocity) {
    const sb = worldToScreen(cam, ball.pos.x, ball.pos.y);
    const sc = 0.06;
    ctx.beginPath();
    ctx.moveTo(sb.x, sb.y);
    ctx.lineTo(sb.x + ball.vel.x * sc, sb.y + ball.vel.y * sc);
    ctx.strokeStyle = DEBUG_VEL;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(sb.x + ball.vel.x * sc, sb.y + ball.vel.y * sc, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = DEBUG_VEL;
    ctx.fill();
  }

  // Sleep-state ring
  if (settings.showSleepIndicator) {
    const sb = worldToScreen(cam, ball.pos.x, ball.pos.y);
    const ringColor = ball.sleeping
      ? DEBUG_RING_SLEEP
      : ball.grounded
        ? DEBUG_RING_GROUNDED
        : DEBUG_RING_AIR;

    ctx.beginPath();
    ctx.arc(sb.x, sb.y, ball.radius + 5, 0, Math.PI * 2);
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 2;
    ctx.stroke();

    if (!ball.sleeping && ball.grounded && ball.sleepFrames > 0) {
      const progress = ball.sleepFrames / 60;
      ctx.beginPath();
      ctx.arc(
        sb.x,
        sb.y,
        ball.radius + 5,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * progress,
      );
      ctx.strokeStyle = DEBUG_RING_SLEEP;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    if (ball.sleeping) {
      ctx.fillStyle = DEBUG_SLEEP_ZZZ;
      ctx.font = `bold ${ball.radius + 4}px monospace`;
      ctx.textAlign = "left";
      ctx.fillText("z", sb.x + ball.radius + 8, sb.y - ball.radius - 2);
    }
  }
}
