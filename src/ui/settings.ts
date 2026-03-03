export interface DebugSettings {
  showDebug: boolean;
  showNormals: boolean;
  showVelocity: boolean;
  /** Highlight the ball with a coloured ring showing its physics state. */
  showSleepIndicator: boolean;
}

export function createDebugSettings(): DebugSettings {
  return {
    showDebug: false,
    showNormals: true,
    showVelocity: true,
    showSleepIndicator: true,
  };
}

/** Toggle debug overlay with the D key. */
export function handleDebugKey(
  e: KeyboardEvent,
  settings: DebugSettings,
): void {
  if (e.key === "d" || e.key === "D") {
    settings.showDebug = !settings.showDebug;
  }
}
