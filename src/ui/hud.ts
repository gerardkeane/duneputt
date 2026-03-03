export interface HudState {
  holeNumber: number;
  strokesThisHole: number;
  totalStrokes: number;
}

export function createHud(): HudState {
  return { holeNumber: 1, strokesThisHole: 0, totalStrokes: 0 };
}

/**
 * Draw the minimal HUD in the top-left corner of the canvas.
 * Sizes are multiplied by devicePixelRatio so text is legible on retina
 * displays (the canvas is rendered at physical pixel resolution but the
 * HUD is drawn after the world scale-transform is restored).
 */
export function drawHud(
  ctx: CanvasRenderingContext2D,
  hud: HudState,
  ballReady: boolean,
  debugSeed?: number,
  clipboardFlash?: number,
): void {
  const dpr = window.devicePixelRatio;
  const pad = Math.round(12 * dpr);
  const panelW = Math.round(180 * dpr);
  const lineH = Math.round(18 * dpr);
  const rows = debugSeed !== undefined ? 4 : 3;
  const panelH = Math.round((rows * lineH) + pad);
  const r = Math.round(6 * dpr);

  ctx.save();

  // Backing panel
  ctx.fillStyle = "rgba(20,12,4,0.6)";
  ctx.beginPath();
  ctx.roundRect(pad, pad, panelW, panelH, r);
  ctx.fill();

  ctx.fillStyle = "#e8d4a0";
  ctx.font = `bold ${Math.round(13 * dpr)}px monospace`;
  const x = pad + Math.round(12 * dpr);
  ctx.fillText(`HOLE  ${String(hud.holeNumber).padStart(3)}`, x, pad + lineH);
  ctx.fillText(`STROKES  ${String(hud.strokesThisHole).padStart(2)}`, x, pad + lineH * 2);
  ctx.fillText(`TOTAL    ${String(hud.totalStrokes).padStart(3)}`, x, pad + lineH * 3);

  if (debugSeed !== undefined) {
    if (clipboardFlash !== undefined && clipboardFlash > 0) {
      ctx.fillStyle = "rgba(100,255,150,0.95)";
      ctx.font = `bold ${Math.round(10 * dpr)}px monospace`;
      ctx.fillText("SEED COPIED", x, pad + lineH * 4);
    } else {
      ctx.fillStyle = "rgba(140,200,140,0.8)";
      ctx.font = `${Math.round(10 * dpr)}px monospace`;
      ctx.fillText(`seed: 0x${debugSeed.toString(16)}`, x, pad + lineH * 4);
    }
  }

  // Status indicator (top-right)
  ctx.font = `${Math.round(11 * dpr)}px monospace`;
  const rightEdge = ctx.canvas.width - pad;
  ctx.textAlign = "right";
  if (ballReady) {
    ctx.fillStyle = "rgba(120,220,255,0.9)";
    ctx.fillText("● READY", rightEdge, pad + lineH);
  } else {
    ctx.fillStyle = "rgba(255,200,80,0.8)";
    ctx.fillText("● IN MOTION", rightEdge, pad + lineH);
  }
  ctx.textAlign = "left";

  ctx.restore();
}
