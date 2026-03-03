import { createBall, stepBall, launchBall, resetBall } from "../physics/ball.js";
import type { BallState } from "../physics/ball.js";
import { generateHole, isOutOfBounds, isInCup, terrainYAtX } from "../world/holeGen.js";
import type { HoleData } from "../world/holeGen.js";
import { validateHole } from "../world/validate.js";
import { loadSave, writeSave, clearSave } from "../world/persist.js";
import { createRng, deriveSeed } from "../world/rng.js";
import { createCamera, updateCamera, WORLD_VIEW_H } from "../render/camera.js";
import type { Camera } from "../render/camera.js";
import {
  drawBackground,
  drawCelestialBody,
  drawParallax,
  drawTerrain,
  drawDecorations,
  drawBallShadow,
  drawCup,
  drawTee,
  drawBall,
  drawAimLine,
  drawParticles,
  drawDebug,
} from "../render/draw.js";
import type { Star, ParallaxLayer, CelestialBody, Decoration } from "../render/draw.js";
import { getPalette, lerpPalette } from "../render/palette.js";
import type { Palette } from "../render/palette.js";
import {
  createImpactParticles,
  createDustParticles,
  stepParticles,
  capParticles,
} from "../render/particles.js";
import type { Particle } from "../render/particles.js";
import { drawHud } from "../ui/hud.js";
import type { HudState } from "../ui/hud.js";
import { createHud } from "../ui/hud.js";
import { createAimState, registerInputHandlers } from "./input.js";
import type { AimState } from "./input.js";
import { createDebugSettings, handleDebugKey } from "../ui/settings.js";
import type { DebugSettings } from "../ui/settings.js";
import { startLoop } from "./loop.js";

/** Seconds the "HOLE IN!" overlay is shown before auto-advancing. */
const HOLE_COMPLETE_DELAY = 2.5;

/** Minimum impact speed (world units/s) required to spawn particles. */
const IMPACT_PARTICLE_THRESHOLD = 60;

type GamePhase = "aiming" | "ball_moving" | "hole_complete";

export interface GameState {
  phase: GamePhase;
  ball: BallState;
  hole: HoleData;
  hud: HudState;
  aim: AimState;
  camera: Camera;
  debug: DebugSettings;
  /** Seconds elapsed since hole was completed. */
  holeCompleteTimer: number;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  /** Master seed for the current run. */
  seed: number;
  /** Live cosmetic particles. */
  particles: Particle[];
  /** Whether the ball was grounded at the end of the previous step. */
  wasGrounded: boolean;
  /** Palette being transitioned away from. */
  paletteFrom: Palette;
  /** Palette being transitioned toward (next hole's palette). */
  paletteTo: Palette;
  /** 0 → 1 interpolation progress between paletteFrom and paletteTo. */
  paletteT: number;
  /** Countdown (seconds) for the "SEED COPIED" HUD flash. */
  clipboardFlash: number;
  /** Seeded star positions for the current hole's skyfield. */
  stars: Star[];
  /** Three parallax dune silhouette layers (back → front). */
  parallaxLayers: ParallaxLayer[];
  /** Moon disc position and crescent angle for this hole. */
  celestialBody: CelestialBody;
  /** Seeded cacti and rock decorations placed on the terrain. */
  decorations: Decoration[];
  /** Decaying screen-shake magnitude in CSS pixels. */
  shakeAmount: number;
  /** Cooldown timer (seconds) between rolling-dust particle emissions. */
  dustEmitTimer: number;
  /** Accumulated time (seconds) for animations (flag wave, etc.). */
  time: number;
}

/**
 * Attempt up to 8 seed offsets to find a solvable hole layout.
 * Falls back to offset 0 if none pass validation.
 */
function generateValidHole(
  holeNumber: number,
  seed: number,
  startY?: number,
): HoleData {
  const sy = startY ?? WORLD_VIEW_H * 0.52;
  for (let attempt = 0; attempt < 8; attempt++) {
    const tryKey = (seed ^ (attempt * 0x9e3779b9)) >>> 0;
    const hole = generateHole(holeNumber, tryKey, sy);
    if (validateHole(hole).valid) return hole;
  }
  return generateHole(holeNumber, seed, sy);
}

/**
 * Generate 120 deterministic star positions for a given seed + hole number.
 * Stars are in normalized [0,1] canvas space so they stay fixed as the
 * camera scrolls (skybox effect). Terrain painting covers any stars that
 * fall below the terrain surface.
 */
function generateStars(seed: number, holeNumber: number): Star[] {
  const dpr = window.devicePixelRatio || 1;
  const rng = createRng(deriveSeed(seed, holeNumber * 7919));
  const stars: Star[] = [];
  for (let i = 0; i < 120; i++) {
    stars.push({
      nx: rng.next(),
      ny: rng.next(),
      // Scale to canvas pixels so stars look consistent across screen densities
      r: (0.6 + rng.next() * 1.4) * dpr,
      alpha: 0.35 + rng.next() * 0.65,
    });
  }
  return stars;
}

/**
 * Generate 3 parallax dune silhouette layers (back → front) for a hole.
 * Each layer has a unique scroll speed, wave shape, and blend toward sand.
 */
function generateParallax(seed: number, holeNumber: number): ParallaxLayer[] {
  const rng = createRng(deriveSeed(seed, holeNumber * 4999));
  const configs = [
    { scrollFactor: 0.15, yBase: 0.48, yRange: 0.06, amp: 0.055, ampRange: 0.020, freq: 2.0, freqRange: 1.0 },
    { scrollFactor: 0.30, yBase: 0.57, yRange: 0.05, amp: 0.040, ampRange: 0.015, freq: 3.0, freqRange: 1.0 },
    { scrollFactor: 0.50, yBase: 0.64, yRange: 0.04, amp: 0.028, ampRange: 0.012, freq: 4.0, freqRange: 1.5 },
  ] as const;
  return configs.map((c) => ({
    scrollFactor: c.scrollFactor,
    yBaseFraction: c.yBase + rng.next() * c.yRange,
    amplitudeFraction: c.amp + rng.next() * c.ampRange,
    frequency: c.freq + rng.next() * c.freqRange,
    phase: rng.next() * Math.PI * 2,
  }));
}

/**
 * Generate a seeded moon position and crescent angle for a hole.
 */
function generateCelestialBody(seed: number, holeNumber: number): CelestialBody {
  const rng = createRng(deriveSeed(seed, holeNumber * 3571));
  return {
    nx: 0.12 + rng.next() * 0.76,
    ny: 0.04 + rng.next() * 0.20,
    radiusFraction: 0.022 + rng.next() * 0.016,
    crescentAngle: rng.next() * Math.PI * 2,
  };
}

/**
 * Scatter cacti and rocks along the terrain, avoiding tee and cup zones.
 */
function generateDecorations(seed: number, holeNumber: number, hole: HoleData): Decoration[] {
  const rng = createRng(deriveSeed(seed, holeNumber * 6271));
  const count = 5 + rng.nextInt(0, 4);
  const TEE_CLEAR = 160;
  const CUP_CLEAR = 130;
  const decorations: Decoration[] = [];

  for (let i = 0; i < count; i++) {
    const wx = rng.nextFloat(TEE_CLEAR, hole.width - TEE_CLEAR);
    if (Math.abs(wx - hole.cup.x) < CUP_CLEAR) continue;
    decorations.push({
      x: wx,
      y: terrainYAtX(hole.points, wx),
      kind: rng.next() < 0.55 ? "cactus" : "rock",
      scale: 0.65 + rng.next() * 0.85,
      variant: rng.next(),
    });
  }
  return decorations;
}

export function createGame(canvas: HTMLCanvasElement): () => void {
  const ctx = canvas.getContext("2d");
  if (ctx === null) throw new Error("Could not get 2D rendering context");

  const saved = loadSave();
  const seed = saved?.seed ?? Math.floor(Math.random() * 0x100000000);

  const hud = createHud();
  hud.holeNumber = saved?.holeNumber ?? 1;
  hud.totalStrokes = saved?.totalStrokes ?? 0;

  const hole = generateValidHole(hud.holeNumber, seed);
  const ball = createBall(hole.tee.x, hole.tee.y);
  const aim = createAimState();
  const camera = createCamera(canvas.width, canvas.height);
  const debug = createDebugSettings();

  const state: GameState = {
    phase: "aiming",
    ball,
    hole,
    hud,
    aim,
    camera,
    debug,
    holeCompleteTimer: 0,
    canvas,
    ctx,
    seed,
    particles: [],
    wasGrounded: false,
    paletteFrom: getPalette(hud.holeNumber),
    paletteTo: getPalette(hud.holeNumber + 1),
    paletteT: 0,
    clipboardFlash: 0,
    stars: generateStars(seed, hud.holeNumber),
    parallaxLayers: generateParallax(seed, hud.holeNumber),
    celestialBody: generateCelestialBody(seed, hud.holeNumber),
    decorations: generateDecorations(seed, hud.holeNumber, hole),
    shakeAmount: 0,
    dustEmitTimer: 0,
    time: 0,
  };

  function shoot(vx: number, vy: number): void {
    if (state.phase !== "aiming") return;
    launchBall(state.ball, vx, vy);
    state.hud.strokesThisHole++;
    state.hud.totalStrokes++;
    state.wasGrounded = false;
    state.phase = "ball_moving";
    writeSave({
      seed: state.seed,
      holeNumber: state.hud.holeNumber,
      totalStrokes: state.hud.totalStrokes,
    });
  }

  function canShoot(): boolean {
    return state.phase === "aiming";
  }

  registerInputHandlers(canvas, aim, shoot, canShoot);

  // Tap during hole_complete → immediately advance
  canvas.addEventListener("pointerup", () => {
    if (state.phase === "hole_complete") advanceToNextHole(state);
  });

  window.addEventListener("keydown", (e) => {
    handleDebugKey(e, debug);

    if (state.phase === "hole_complete" && e.key === " ") {
      advanceToNextHole(state);
      return;
    }

    // R — reset run with a fresh random seed
    if (e.key === "r" || e.key === "R") {
      clearSave();
      const newSeed = Math.floor(Math.random() * 0x100000000);
      state.seed = newSeed;
      state.hud.holeNumber = 1;
      state.hud.strokesThisHole = 0;
      state.hud.totalStrokes = 0;
      state.paletteFrom = getPalette(1);
      state.paletteTo = getPalette(2);
      state.paletteT = 0;
      state.particles = [];
      loadHole(state, generateValidHole(1, newSeed));
    }

    // C (debug only) — copy seed + hole to clipboard
    if ((e.key === "c" || e.key === "C") && state.debug.showDebug) {
      const text = `seed=0x${state.seed.toString(16)} hole=${state.hud.holeNumber}`;
      navigator.clipboard.writeText(text).catch(() => {
        /* clipboard unavailable in some contexts */
      });
      state.clipboardFlash = 2;
    }
  });

  function resizeCanvas(): void {
    canvas.width = Math.round(canvas.clientWidth * window.devicePixelRatio);
    canvas.height = Math.round(canvas.clientHeight * window.devicePixelRatio);
    const scale = canvas.height / WORLD_VIEW_H;
    state.camera.scale = scale;
    state.camera.viewW = scale > 0 ? canvas.width / scale : canvas.width;
    state.camera.viewH = WORLD_VIEW_H;
  }
  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();

  const stop = startLoop({
    fixedUpdate(dt) {
      fixedUpdate(state, dt);
    },
    render(_alpha) {
      render(state);
    },
  });

  return (): void => {
    stop();
    window.removeEventListener("resize", resizeCanvas);
  };
}

function fixedUpdate(state: GameState, dt: number): void {
  // Advance animation clock and decay shake every step
  state.time += dt;
  if (state.shakeAmount > 0) {
    state.shakeAmount = Math.max(0, state.shakeAmount - 28 * dt);
  }

  if (state.phase === "ball_moving") {
    const prevGrounded = state.wasGrounded;
    stepBall(state.ball, state.hole.segments, dt);
    state.wasGrounded = state.ball.grounded;

    const speed = Math.sqrt(
      state.ball.vel.x * state.ball.vel.x + state.ball.vel.y * state.ball.vel.y,
    );

    // Impact: first ground contact after being airborne
    if (!prevGrounded && state.ball.grounded) {
      if (speed > IMPACT_PARTICLE_THRESHOLD) {
        const pal = lerpPalette(state.paletteFrom, state.paletteTo, state.paletteT);
        const newParts = createImpactParticles(
          state.ball.pos,
          state.ball.contactNormal,
          speed,
          pal.sandFill,
        );
        state.particles.push(...newParts);
        capParticles(state.particles);
      }
      // Screen shake — proportional to impact speed above threshold
      const SHAKE_THRESHOLD = 180;
      if (speed > SHAKE_THRESHOLD) {
        state.shakeAmount = Math.min(9, (speed - SHAKE_THRESHOLD) / 320 * 9);
      }
    }

    // Rolling dust — emit while grounded and moving above min speed
    if (state.ball.grounded && !state.ball.sleeping && speed > 22) {
      state.dustEmitTimer -= dt;
      if (state.dustEmitTimer <= 0) {
        const pal = lerpPalette(state.paletteFrom, state.paletteTo, state.paletteT);
        const dust = createDustParticles(state.ball.pos, speed, pal.sandStroke);
        state.particles.push(...dust);
        capParticles(state.particles);
        state.dustEmitTimer = 0.08;
      }
    } else {
      state.dustEmitTimer = 0;
    }

    if (isOutOfBounds(state.ball.pos, state.hole.width)) {
      resetToTee(state);
    } else if (isInCup(state.ball.pos, state.hole.cup)) {
      state.phase = "hole_complete";
      state.holeCompleteTimer = 0;
    } else if (state.ball.sleeping) {
      state.phase = "aiming";
    }
  }

  if (state.phase === "hole_complete") {
    state.holeCompleteTimer += dt;
    state.paletteT = Math.min(1, state.holeCompleteTimer / HOLE_COMPLETE_DELAY);
    if (state.holeCompleteTimer >= HOLE_COMPLETE_DELAY) {
      advanceToNextHole(state);
    }
  }

  // Always step particles and update camera regardless of phase
  stepParticles(state.particles, dt);
  updateCamera(state.camera, state.ball.pos, state.hole.width, dt);

  if (state.clipboardFlash > 0) {
    state.clipboardFlash = Math.max(0, state.clipboardFlash - dt);
  }
}

function render(state: GameState): void {
  const { ctx, canvas, hole, ball, camera: cam, aim, hud, debug } = state;
  const cw = canvas.width;
  const ch = canvas.height;

  const activePalette = lerpPalette(
    state.paletteFrom,
    state.paletteTo,
    state.paletteT,
  );

  // Screen shake: translate the entire world (not HUD) by a random offset
  // that decays over ~0.3 s after a hard impact.
  const dpr = window.devicePixelRatio || 1;
  const shakePx = state.shakeAmount * dpr;
  const shakeX = shakePx > 0 ? (Math.random() - 0.5) * 2 * shakePx : 0;
  const shakeY = shakePx > 0 ? (Math.random() - 0.5) * 2 * shakePx : 0;

  ctx.save(); // ── shake wrapper ──────────────────────────────────────────
  if (shakePx > 0) ctx.translate(shakeX, shakeY);

  // Background + sky elements (canvas-pixel space, outside scale transform)
  drawBackground(ctx, cw, ch, activePalette, state.stars);
  drawCelestialBody(ctx, cw, ch, state.celestialBody, activePalette);
  drawParallax(ctx, cw, ch, state.parallaxLayers, cam, activePalette);

  // World content (inside ctx.scale transform)
  ctx.save(); // ── scale wrapper ───────────────────────────────────────────
  ctx.scale(cam.scale, cam.scale);

  drawTerrain(ctx, hole, cam, cam.viewH, activePalette);
  drawDecorations(ctx, state.decorations, cam);
  drawBallShadow(ctx, ball, hole, cam);
  drawCup(ctx, hole.cup, cam, activePalette, state.time);
  drawTee(ctx, hole.tee, cam);
  drawBall(ctx, ball, cam, activePalette);

  if (aim.isDragging) {
    drawAimLine(ctx, ball, aim, cam);
  }

  drawParticles(ctx, state.particles, cam);
  drawDebug(ctx, ball, hole, cam, debug);

  ctx.restore(); // ── end scale ───────────────────────────────────────────
  ctx.restore(); // ── end shake ───────────────────────────────────────────

  // HUD is drawn in stable canvas-pixel space (no shake)
  const ballReady = ball.sleeping || state.phase === "aiming";
  drawHud(
    ctx,
    hud,
    ballReady,
    debug.showDebug ? state.seed : undefined,
    state.clipboardFlash > 0 ? state.clipboardFlash : undefined,
  );

  if (state.phase === "hole_complete") {
    drawHoleComplete(ctx, cw, ch, hud.strokesThisHole, state.holeCompleteTimer);
  }
}

function drawHoleComplete(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  strokes: number,
  timer: number,
): void {
  const alpha = Math.min(1, timer / 0.3) * 0.65;
  ctx.save();
  ctx.fillStyle = `rgba(10,6,2,${alpha.toFixed(2)})`;
  ctx.fillRect(0, 0, w, h);

  ctx.globalAlpha = Math.min(1, timer / 0.3);
  ctx.textAlign = "center";
  ctx.fillStyle = "#f0e0b0";
  ctx.font = `bold ${Math.round(w / 18)}px monospace`;
  ctx.fillText("HOLE IN!", w / 2, h / 2 - Math.round(h * 0.04));

  ctx.font = `${Math.round(w / 28)}px monospace`;
  ctx.fillStyle = "#c8b080";
  ctx.fillText(
    `${strokes} stroke${strokes !== 1 ? "s" : ""}`,
    w / 2,
    h / 2 + Math.round(h * 0.04),
  );

  ctx.font = `${Math.round(w / 40)}px monospace`;
  ctx.fillStyle = "rgba(180,160,100,0.7)";
  ctx.fillText("tap or press space to continue", w / 2, h / 2 + Math.round(h * 0.1));

  ctx.restore();
}

function advanceToNextHole(state: GameState): void {
  const startY = state.hole.cup.y; // tee of next hole starts at previous cup height
  state.hud.holeNumber++;
  state.hud.strokesThisHole = 0;
  state.stars = generateStars(state.seed, state.hud.holeNumber);
  state.parallaxLayers = generateParallax(state.seed, state.hud.holeNumber);
  state.celestialBody = generateCelestialBody(state.seed, state.hud.holeNumber);
  // decorations are regenerated in loadHole after hole is set
  // Snap to the arrived palette, pre-load the next one
  state.paletteFrom = state.paletteTo;
  state.paletteTo = getPalette(state.hud.holeNumber + 1);
  state.paletteT = 0;
  const hole = generateValidHole(state.hud.holeNumber, state.seed, startY);
  writeSave({
    seed: state.seed,
    holeNumber: state.hud.holeNumber,
    totalStrokes: state.hud.totalStrokes,
  });
  loadHole(state, hole);
}

function loadHole(state: GameState, hole: HoleData): void {
  state.hole = hole;
  state.decorations = generateDecorations(state.seed, state.hud.holeNumber, hole);
  resetBall(state.ball, hole.tee.x, hole.tee.y);
  state.wasGrounded = false;
  state.particles = [];
  state.camera.x = 0;
  state.camera.y = 0;
  state.phase = "aiming";
  state.holeCompleteTimer = 0;
}

function resetToTee(state: GameState): void {
  resetBall(state.ball, state.hole.tee.x, state.hole.tee.y);
  state.wasGrounded = false;
  state.phase = "aiming";
}
