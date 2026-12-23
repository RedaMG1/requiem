export interface Clock {
  /** À appeler une fois par image. Rend le temps de jeu écoulé, en ms. */
  tick(realNow: number): number;
  /** Convertit l'heure réelle d'un appui en temps de jeu. */
  toGame(realMs: number): number;
  readonly now: number;
  readonly scale: number;
  setScale(scale: number): void;
  pause(): void;
  resume(realNow: number): void;
  readonly paused: boolean;
}

/** Au-delà, l'image a été bloquée : on n'avance pas le combat sans le joueur. */
const MAX_FRAME_MS = 100;

export function createClock(): Clock {
  let now = 0;
  let lastReal: number | null = null;
  let scale = 1;
  let paused = false;
  return {
    get now() {
      return now;
    },
    get scale() {
      return scale;
    },
    get paused() {
      return paused;
    },
    tick(realNow) {
      const elapsed = lastReal === null ? 0 : realNow - lastReal;
      lastReal = realNow;
      if (paused) return 0;
      const dt = Math.min(MAX_FRAME_MS, Math.max(0, elapsed)) * scale;
      now += dt;
      return dt;
    },
    toGame(realMs) {
      if (paused || lastReal === null) return now;
      return now + Math.min(MAX_FRAME_MS, Math.max(0, realMs - lastReal)) * scale;
    },
    setScale(value) {
      scale = value;
    },
    pause() {
      paused = true;
    },
    resume(realNow) {
      paused = false;
      lastReal = realNow;
    },
  };
}
