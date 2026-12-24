export interface Level {
  name: string;
  /** Points par côté en moins : 1 est la pleine résolution. */
  scale: number;
  /** Anticrénelage par la carte graphique. Sinon, un lissage plus léger après coup. */
  samples: 1 | 4;
  reflections: boolean;
  mist: boolean;
  /** Taille de l'image des ombres. */
  shadows: 512 | 1024;
}

/** Du plus beau au plus léger. On ne change qu'un cran à la fois. */
export const LEVELS: readonly Level[] = [
  { name: 'haute', scale: 1, samples: 4, reflections: true, mist: true, shadows: 1024 },
  { name: 'moyenne', scale: 1, samples: 1, reflections: true, mist: true, shadows: 1024 },
  { name: 'légère', scale: 1.25, samples: 1, reflections: false, mist: true, shadows: 512 },
  { name: 'basse', scale: 1.6, samples: 1, reflections: false, mist: false, shadows: 512 },
  { name: 'minimale', scale: 2.1, samples: 1, reflections: false, mist: false, shadows: 512 },
];

export const startLevel = (touch: boolean) => (touch ? 1 : 0);

/** Sous ce rythme pendant ce temps, on allège. */
const SLOW = { fps: 56, afterMs: 2000 };
/** Au-dessus, sur un écran rapide ou avec de la marge, on peut tenter mieux. */
const FAST = { fps: 90, afterMs: 12000 };
/** Au-delà, ce n'est pas une image lente mais une absence : onglet caché, veille. */
const GAP_MS = 1000;
const USEFUL_GAIN = 1.12;

export interface Quality {
  /** Rang dans `LEVELS`. */
  readonly level: number;
  /** Images par seconde, sur la dernière seconde mesurée. */
  readonly fps: number;
  /** À appeler à chaque image. Rend vrai si le niveau vient de changer. `calm` : rien ne se joue à cet instant. */
  frame(realNow: number, calm: boolean): boolean;
}

/** Mesure la fluidité par tranches d'une seconde, et allège l'image quand elle ne suit pas. */
export function createQuality(start: number): Quality {
  let level = start;
  /** Meilleur niveau encore permis : un niveau qui a ramé n'est plus jamais réessayé. */
  let best = 0;
  /** Rythme au premier ralentissement, pour savoir si alléger a servi. */
  let before: number | null = null;
  let locked = false;
  let last: number | null = null;
  let windowMs = 0;
  let frames = 0;
  let trend: 'slow' | 'fast' | null = null;
  let stableMs = 0;
  let fps = 0;
  const restart = () => {
    windowMs = frames = stableMs = 0;
    trend = null;
  };
  const wanted = (): number => {
    if (locked) return level;
    if (trend === 'slow' && stableMs >= SLOW.afterMs) {
      if (level < LEVELS.length - 1) return level + 1;
      // Au plus léger et toujours aussi lent : c'est l'écran ou le processeur qui limite. Autant garder la belle image.
      if (before !== null && fps < before * USEFUL_GAIN) return start;
    }
    if (trend === 'fast' && stableMs >= FAST.afterMs) return Math.max(best, level - 1);
    return level;
  };
  return {
    get level() {
      return level;
    },
    get fps() {
      return fps;
    },
    frame(realNow, calm) {
      const elapsed = last === null ? 0 : realNow - last;
      last = realNow;
      if (elapsed > GAP_MS) restart();
      if (elapsed <= 0 || elapsed > GAP_MS) return false;
      windowMs += elapsed;
      frames += 1;
      if (windowMs >= 1000) {
        fps = (1000 * frames) / windowMs;
        const now = fps < SLOW.fps ? 'slow' : fps > FAST.fps ? 'fast' : null;
        stableMs = now === trend ? stableMs + windowMs : windowMs;
        trend = now;
        windowMs = frames = 0;
      }
      const next = wanted();
      if (next === level || !calm) return false;
      if (next > level) {
        best = level + 1;
        before ??= fps;
      } else if (trend === 'slow') locked = true;
      level = next;
      restart();
      return true;
    },
  };
}
