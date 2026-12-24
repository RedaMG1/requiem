export interface Level {
  name: string;
  /** Points par côté en moins : 1 est la pleine résolution. */
  scale: number;
  /** Anticrénelage par la carte graphique. Sinon, un lissage plus léger après coup. */
  samples: 1 | 4;
  reflections: boolean;
  mist: boolean;
  /** Trame du tissu, en relief. */
  weave: boolean;
  /** Taille de l'image des ombres. */
  shadows: 512 | 1024;
}

/** Du plus beau au plus léger. On ne change qu'un cran à la fois. */
export const LEVELS: readonly Level[] = [
  { name: 'haute', scale: 1, samples: 4, reflections: true, mist: true, weave: true, shadows: 1024 },
  { name: 'moyenne', scale: 1, samples: 1, reflections: true, mist: true, weave: true, shadows: 1024 },
  { name: 'légère', scale: 1.25, samples: 1, reflections: false, mist: true, weave: false, shadows: 512 },
  { name: 'basse', scale: 1.6, samples: 1, reflections: false, mist: true, weave: false, shadows: 512 },
  { name: 'minimale', scale: 2.1, samples: 1, reflections: false, mist: false, weave: false, shadows: 512 },
];

export const startLevel = (touch: boolean) => (touch ? 1 : 0);

/** Sous ce rythme pendant ce temps, on allège. */
const SLOW = { fps: 56, afterMs: 2000 };
/** Au-dessus, sur un écran rapide, on a de la marge : on tente mieux assez vite. */
const FAST = { fps: 90, afterMs: 12_000 };
/** Sinon, après une longue période sans accroc, on redonne sa chance au niveau quitté. */
const STEADY_MS = 60_000;
/** Un niveau qui a ramé deux fois n'est plus proposé. */
const MAX_FAILURES = 2;
/** Au-delà, ce n'est pas une image lente mais une absence : onglet caché, veille. */
const GAP_MS = 1000;
/** Le navigateur s'installe : au début, au retour d'une absence, et quand la fenêtre change de taille. */
const SETTLE_MS = 3000;
/** Le temps que la carte graphique refasse ses images après un changement de niveau. */
const CHANGE_MS = 1000;
const USEFUL_GAIN = 1.12;
/** Rien n'aidait, puis le rythme change nettement pendant ce temps : la cause a changé, on peut de nouveau s'adapter. */
const SHIFT = { ratio: 1.25, afterMs: 2000 };

export interface Quality {
  /** Rang dans `LEVELS`. */
  readonly level: number;
  /** Images par seconde, sur la dernière seconde mesurée. */
  readonly fps: number;
  /** À appeler à chaque image. Rend vrai si le niveau vient de changer. `calm` : rien ne se joue à cet instant. */
  frame(realNow: number, calm: boolean): boolean;
  /** Oublie les mesures en cours, et laisse l'image se stabiliser. */
  settle(): void;
}

/** Mesure la fluidité par tranches d'une seconde, et allège l'image quand elle ne suit pas. */
export function createQuality(start: number): Quality {
  let level = start;
  let failures = LEVELS.map(() => 0);
  /** Rythme au premier ralentissement, pour savoir si alléger a servi. */
  let before: number | null = null;
  /** Rythme au moment où l'on a constaté qu'alléger ne servait à rien. */
  let lockedFps: number | null = null;
  let shiftedMs = 0;
  let last: number | null = null;
  let windowMs = 0;
  let frames = 0;
  let trend: 'slow' | 'steady' | 'fast' = 'steady';
  /** Durée de la tendance en cours. Un rythme rapide est aussi sans accroc. */
  let trendMs = 0;
  let steadyMs = 0;
  let fps = 0;
  let quietMs = 0;
  const restart = (quiet: number) => {
    windowMs = frames = trendMs = steadyMs = 0;
    trend = 'steady';
    quietMs = quiet;
  };
  restart(SETTLE_MS);

  const unlockIfShifted = (elapsed: number) => {
    if (lockedFps === null) return;
    const shifted = Math.max(fps / lockedFps, lockedFps / fps) >= SHIFT.ratio;
    shiftedMs = shifted ? shiftedMs + elapsed : 0;
    if (shiftedMs < SHIFT.afterMs) return;
    lockedFps = before = null;
    failures = LEVELS.map(() => 0);
  };
  const wanted = (): number => {
    if (lockedFps !== null) return level;
    if (trend === 'slow' && trendMs >= SLOW.afterMs) {
      if (level < LEVELS.length - 1) return level + 1;
      // Au plus léger et toujours aussi lent : c'est l'écran ou le processeur qui limite. Autant garder la belle image.
      if (before !== null && fps < before * USEFUL_GAIN) return start;
    }
    const failed = failures[level - 1] ?? MAX_FAILURES;
    // Un écran à 60 images par seconde ne dit rien de la marge : là, on ne tente pas un niveau jamais essayé.
    const roomy = (trend === 'fast' && trendMs >= FAST.afterMs) || (steadyMs >= STEADY_MS && failed > 0);
    return roomy && failed < MAX_FAILURES ? level - 1 : level;
  };
  return {
    get level() {
      return level;
    },
    get fps() {
      return fps;
    },
    settle: () => restart(SETTLE_MS),
    frame(realNow, calm) {
      const elapsed = last === null ? 0 : realNow - last;
      last = realNow;
      if (elapsed > GAP_MS) restart(SETTLE_MS);
      if (elapsed <= 0 || elapsed > GAP_MS) return false;
      windowMs += elapsed;
      frames += 1;
      if (windowMs >= 1000) {
        fps = (1000 * frames) / windowMs;
        if (quietMs > 0) quietMs -= windowMs;
        else {
          const now = fps < SLOW.fps ? 'slow' : fps > FAST.fps ? 'fast' : 'steady';
          trendMs = now === trend ? trendMs + windowMs : windowMs;
          steadyMs = now === 'slow' ? 0 : steadyMs + windowMs;
          trend = now;
          unlockIfShifted(windowMs);
        }
        windowMs = frames = 0;
      }
      const next = wanted();
      if (next === level || !calm) return false;
      if (next > level) {
        failures[level]! += 1;
        before ??= fps;
      } else if (trend === 'slow') lockedFps = fps;
      level = next;
      restart(CHANGE_MS);
      return true;
    },
  };
}
