const STEP = 0.25;
const WORST = 2;
const SLOW = { fps: 50, afterMs: 2000 };
const FAST = { fps: 58, afterMs: 10000 };
/** Au-delà, ce n'est pas une image lente mais une absence : onglet caché, veille. */
const GAP_MS = 1000;

/** Échelle de rendu suivante : 1 en pleine résolution, 2 pour deux fois moins de points par côté. */
export function nextScale(current: number, avgFps: number, stableMs: number): number {
  if (avgFps < SLOW.fps && stableMs >= SLOW.afterMs) return Math.min(WORST, current + STEP);
  if (avgFps > FAST.fps && stableMs >= FAST.afterMs) return Math.max(1, current - STEP);
  return current;
}

export interface Quality {
  readonly scale: number;
  /** À appeler à chaque image. Rend vrai si l'échelle vient de changer. */
  frame(realNow: number): boolean;
}

/** Mesure la fluidité par tranches d'une seconde et ajuste la résolution. */
export function createQuality(): Quality {
  let scale = 1;
  let last: number | null = null;
  let windowMs = 0;
  let frames = 0;
  let trend: 'slow' | 'fast' | null = null;
  let stableMs = 0;
  const restart = () => {
    windowMs = frames = stableMs = 0;
    trend = null;
  };
  return {
    get scale() {
      return scale;
    },
    frame(realNow) {
      const elapsed = last === null ? 0 : realNow - last;
      last = realNow;
      if (elapsed > GAP_MS) restart();
      if (elapsed <= 0 || elapsed > GAP_MS) return false;
      windowMs += elapsed;
      frames += 1;
      if (windowMs < 1000) return false;
      const fps = (1000 * frames) / windowMs;
      const now = fps < SLOW.fps ? 'slow' : fps > FAST.fps ? 'fast' : null;
      stableMs = now === trend ? stableMs + windowMs : windowMs;
      trend = now;
      windowMs = frames = 0;
      const next = nextScale(scale, fps, stableMs);
      if (next === scale) return false;
      scale = next;
      restart();
      return true;
    },
  };
}
