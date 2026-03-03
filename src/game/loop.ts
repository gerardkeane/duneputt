/** Fixed-timestep game loop with interpolation support. */

export interface LoopCallbacks {
  /** Called once per fixed physics step. */
  fixedUpdate(dt: number): void;
  /** Called once per animation frame; alpha = interpolation factor [0,1]. */
  render(alpha: number): void;
}

const FIXED_DT = 1 / 120; // 120 Hz physics
const MAX_ACCUMULATOR = 0.2; // cap to avoid spiral of death

export function startLoop(callbacks: LoopCallbacks): () => void {
  let lastTime: number | null = null;
  let accumulator = 0;
  let rafId = 0;
  let running = true;

  function tick(now: number): void {
    if (!running) return;

    if (lastTime === null) {
      lastTime = now;
      rafId = requestAnimationFrame(tick);
      return;
    }

    const elapsed = Math.min((now - lastTime) / 1000, MAX_ACCUMULATOR);
    lastTime = now;
    accumulator += elapsed;

    while (accumulator >= FIXED_DT) {
      callbacks.fixedUpdate(FIXED_DT);
      accumulator -= FIXED_DT;
    }

    const alpha = accumulator / FIXED_DT;
    callbacks.render(alpha);

    rafId = requestAnimationFrame(tick);
  }

  rafId = requestAnimationFrame(tick);

  return (): void => {
    running = false;
    cancelAnimationFrame(rafId);
  };
}
