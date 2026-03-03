import type { Vec2 } from "../physics/collide.js";
import { MAX_LAUNCH_SPEED } from "../physics/materials.js";

export interface AimState {
  isDragging: boolean;
  /** Start position of drag in screen coords. */
  dragStart: Vec2 | null;
  /** Current drag offset (screen coords; drag end - start). */
  dragVec: Vec2 | null;
  /** Maximum drag length in pixels for full power. */
  maxDragLen: number;
}

export function createAimState(): AimState {
  return {
    isDragging: false,
    dragStart: null,
    dragVec: null,
    // maxDragLen is in canvas pixels. Canvas is sized at clientWidth * dpr,
    // so multiplying by dpr keeps the full-power drag at a consistent 200 CSS
    // pixels (~5 cm) regardless of screen density.
    maxDragLen: 200 * (window.devicePixelRatio || 1),
  };
}

/** Register all pointer events on the canvas. */
export function registerInputHandlers(
  canvas: HTMLCanvasElement,
  aim: AimState,
  onShoot: (vx: number, vy: number) => void,
  canShoot: () => boolean,
): void {
  function getPos(e: PointerEvent): Vec2 {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    aim.isDragging = true;
    aim.dragStart = getPos(e);
    aim.dragVec = { x: 0, y: 0 };
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!aim.isDragging || aim.dragStart === null) return;
    e.preventDefault();
    const cur = getPos(e);
    aim.dragVec = {
      x: cur.x - aim.dragStart.x,
      y: cur.y - aim.dragStart.y,
    };
  });

  canvas.addEventListener("pointerup", (e) => {
    e.preventDefault();
    if (!aim.isDragging || aim.dragVec === null) {
      aim.isDragging = false;
      aim.dragStart = null;
      aim.dragVec = null;
      return;
    }

    if (canShoot()) {
      const drag = aim.dragVec;
      const mag = Math.sqrt(drag.x * drag.x + drag.y * drag.y);

      if (mag > 4) {
        // Shot direction is opposite to drag
        const powerNorm = Math.min(1, mag / aim.maxDragLen);
        const speed = powerNorm * MAX_LAUNCH_SPEED;
        const vx = (-drag.x / mag) * speed;
        const vy = (-drag.y / mag) * speed;
        onShoot(vx, vy);
      }
    }

    aim.isDragging = false;
    aim.dragStart = null;
    aim.dragVec = null;
  });

  canvas.addEventListener("pointercancel", () => {
    aim.isDragging = false;
    aim.dragStart = null;
    aim.dragVec = null;
  });
}
