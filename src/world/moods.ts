import { HOURS } from '../prologue/house/moods';

/**
 * La lumière du voyage. On quitte la maison à l'aube grise, on arrive en ville au soir bleu :
 * tout glisse d'une heure à l'autre au fil du chemin. Que des nombres, donc rien à recompiler.
 */
type List = readonly number[];
export interface Mood {
  /** Astre : d'où il vient, sa couleur, sa force, et ce qu'il reste de lumière dans son ombre. */
  readonly aim: List;
  readonly star: List;
  readonly shade: List;
  /** Lumière du ciel et du sol. */
  readonly above: List;
  readonly below: List;
  /** Reflets et lumière diffuse, comparés à un ciel gris moyen. */
  readonly glint: List;
  /** Brume : couleur, puis densité. */
  readonly fog: List;
  readonly top: List;
  readonly low: List;
  readonly halo: List;
  readonly lit: List;
  readonly dark: List;
  readonly disc: List;
  readonly cloud: List;
  /** Où luit le ciel : l'astre, ou la rosace la nuit. */
  readonly glow: List;
  /** Le lointain, qui a son propre calcul de lumière. */
  readonly farAim: List;
  readonly farSun: List;
  readonly farSky: List;
  readonly farBounce: List;
  readonly farHaze: List;
  readonly farHazeSun: List;
  readonly veil: List;
  readonly lamps: List;
  /** Brume basse, et sa part. */
  readonly mist: List;
  /** Exposition, vignettage, vent, lanterne. */
  readonly image: List;
}

const { dawn } = HOURS;
export const DAWN: Mood = {
  aim: dawn.star.aim, star: dawn.star.color.map(c => c * dawn.star.force), shade: [dawn.star.darkness],
  above: dawn.ambient.sky.map(c => c * dawn.ambient.force), below: dawn.ambient.ground.map(c => c * dawn.ambient.force), glint: [0.92, 0.72, 0.7],
  fog: [0.52, 0.375, 0.345, 0.0046], ...pick(dawn.sky), glow: dawn.star.aim,
  farAim: dawn.far.aim!, farSun: dawn.far.sun, farSky: dawn.far.sky, farBounce: dawn.far.bounce, farHaze: dawn.far.haze, farHazeSun: dawn.far.hazeSun, veil: [0.00135, 0.0022, 6, 0.09], lamps: dawn.far.glow,
  mist: [0.44, 0.36, 0.38, 1], image: [1.45, 3.2, 0.45, 0],
};
function pick({ top, low, halo, lit, dark, disc, cloud }: (typeof HOURS)['dawn']['sky']) {
  return { top, low, halo, lit, dark, disc, cloud };
}

/** Le matin s'est voilé : plus de soleil franc, une lumière égale. */
const VEILED: Mood = {
  aim: [0.62, 0.62, -0.42], star: [4.6, 4.1, 3.7], shade: [0.3],
  above: [0.62, 0.66, 0.74], below: [0.3, 0.27, 0.22], glint: [0.78, 0.8, 0.86],
  fog: [0.47, 0.47, 0.5, 0.0044], top: [0.3, 0.36, 0.46], low: [0.78, 0.76, 0.76], halo: [0.75, 0.66, 0.58], lit: [1.05, 0.98, 0.94], dark: [0.42, 0.43, 0.48], disc: [2, 0.1, 0, 0], cloud: [0.34, 0.34, 0.95, 0.85],
  glow: [0.62, 0.62, -0.42], farAim: [0.62, 0.62, 0.42], farSun: [2.5, 2.3, 2.1], farSky: [0.62, 0.66, 0.74], farBounce: [0.24, 0.22, 0.19], farHaze: [0.62, 0.62, 0.65], farHazeSun: [0.74, 0.7, 0.68], veil: [0.0014, 0.0018, 2, 0.1], lamps: [0.1, 0.5],
  mist: [0.4, 0.4, 0.43, 0.6], image: [1.5, 3, 0.8, 0],
};
/** Fin d'après-midi : un reste de jour rasant, à l'ouest, sous des nuages bas. */
const WANING: Mood = {
  aim: [-0.84, 0.3, -0.36], star: [5.6, 3.5, 2.15], shade: [0.16],
  above: [0.36, 0.39, 0.5], below: [0.2, 0.165, 0.13], glint: [0.52, 0.47, 0.5],
  fog: [0.25, 0.225, 0.245, 0.005], top: [0.12, 0.16, 0.27], low: [0.46, 0.39, 0.38], halo: [0.95, 0.52, 0.3], lit: [0.82, 0.56, 0.44], dark: [0.2, 0.2, 0.26], disc: [2, 0.1, 0, 0], cloud: [0.36, 0.3, 0.92, 0.8],
  glow: [-0.84, 0.14, -0.36], farAim: [-0.8, 0.34, 0.4], farSun: [2, 1.15, 0.7], farSky: [0.27, 0.3, 0.4], farBounce: [0.1, 0.085, 0.08], farHaze: [0.34, 0.3, 0.33], farHazeSun: [0.62, 0.42, 0.32], veil: [0.0017, 0.0024, 0, 0.1], lamps: [0.7, 0.85],
  mist: [0.21, 0.2, 0.23, 0.75], image: [1.6, 2.9, 0.6, 0.45],
};
/** L'heure bleue : le ciel éclaire encore, les fenêtres d'en face aussi. */
const DUSK: Mood = {
  aim: [-0.55, 0.42, -0.72], star: [0.85, 1.05, 1.5], shade: [0.2],
  above: [0.25, 0.32, 0.47], below: [0.11, 0.105, 0.12], glint: [0.24, 0.29, 0.4],
  fog: [0.07, 0.095, 0.145, 0.0056], top: [0.026, 0.045, 0.105], low: [0.14, 0.185, 0.28], halo: [0.22, 0.2, 0.24], lit: [0.17, 0.19, 0.27], dark: [0.05, 0.066, 0.108], disc: [2, 0.1, 0, 0.35], cloud: [0.42, 0.24, 0.9, 0.62],
  glow: [-0.5, 0.1, -0.86], farAim: [-0.3, 0.4, 0.6], farSun: [0.12, 0.15, 0.24], farSky: [0.085, 0.11, 0.175], farBounce: [0.02, 0.022, 0.032], farHaze: [0.095, 0.13, 0.2], farHazeSun: [0.15, 0.17, 0.25], veil: [0.0021, 0.0028, -2, 0.12], lamps: [2.2, 1.5],
  mist: [0.075, 0.1, 0.15, 0.85], image: [1.78, 2.7, 0.5, 1],
};
/** La nuit de la ville : la rosace luit derrière tout le reste. */
export const NIGHT: Mood = {
  aim: [-0.16, 0.5, -1], star: [1.2, 1.61, 2.18], shade: [0.25],
  above: [0.323, 0.4, 0.55], below: [0.095, 0.08, 0.085], glint: [0.15, 0.185, 0.25],
  fog: [0.022, 0.031, 0.048, 0.0062], top: [0.006, 0.009, 0.018], low: [0.034, 0.047, 0.07], halo: [0.115, 0.155, 0.215], lit: [0.1, 0.13, 0.18], dark: [0.016, 0.021, 0.03], disc: [2, 0.1, 0, 0.9], cloud: [0.44, 0.22, 0.92, 0.5],
  glow: [0, 0.26, -1], farAim: [0, 0.3, 0.8], farSun: [0.035, 0.048, 0.075], farSky: [0.03, 0.04, 0.062], farBounce: [0.01, 0.011, 0.015], farHaze: [0.034, 0.047, 0.07], farHazeSun: [0.05, 0.066, 0.095], veil: [0.0024, 0.0034, -4, 0.12], lamps: [2.6, 1.7],
  mist: [0.034, 0.046, 0.068, 0.9], image: [1.95, 2.6, 0.35, 1],
};

/** Le fil du voyage : où commence chaque heure, en part du chemin. */
export const JOURNEY: readonly (readonly [number, Mood])[] = [[0, DAWN], [0.12, DAWN], [0.34, VEILED], [0.5, VEILED], [0.68, WANING], [0.86, DUSK], [1, NIGHT]];

export type MoodKey = keyof Mood;
export const MOOD_KEYS = Object.keys(NIGHT) as MoodKey[];

/** L'heure qu'il est, mise à jour sur place : rien n'est jeté à chaque image. */
export class Weather {
  readonly now = Object.fromEntries(MOOD_KEYS.map(k => [k, new Float32Array(NIGHT[k])])) as Record<MoodKey, Float32Array>;
  #at = -1;

  /** Rend vrai si quelque chose a changé. */
  set(progress: number): boolean {
    if (Math.abs(progress - this.#at) < 1e-5) return false;
    this.#at = progress;
    let k = 0;
    while (k + 2 < JOURNEY.length && progress > JOURNEY[k + 1]![0]) k++;
    const [t0, a] = JOURNEY[k]!, [t1, b] = JOURNEY[k + 1]!, raw = Math.min(1, Math.max(0, (progress - t0) / (t1 - t0))), t = raw * raw * (3 - 2 * raw);
    for (const key of MOOD_KEYS) {
      const from = a[key], to = b[key], out = this.now[key];
      for (let i = 0; i < out.length; i++) out[i] = from[i]! + (to[i]! - from[i]!) * t;
    }
    // Les directions se mélangent, puis reprennent leur longueur.
    for (const key of ['aim', 'glow', 'farAim'] as const) {
      const v = this.now[key], l = Math.hypot(v[0]!, v[1]!, v[2]!);
      for (let i = 0; i < 3; i++) v[i]! /= l;
    }
    return true;
  }
}
