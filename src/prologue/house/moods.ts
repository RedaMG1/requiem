import type { Mood } from '../types';
import type { P3 } from './shape';

/** Une heure du jour. Les intensités sont réglées pour la chaîne d'image du jeu, à son exposition d'origine. */
export interface Hour {
  /** Soleil ou lune : direction vers l'astre, couleur, force, et ce que cadre son ombre. */
  readonly star: { readonly aim: P3; readonly color: P3; readonly force: number; readonly target: P3; readonly reach: number; readonly darkness: number };
  readonly ambient: { readonly sky: P3; readonly ground: P3; readonly force: number };
  /** Reflets et lumière diffuse du lieu, photographiés à cet endroit. */
  readonly surroundings: { readonly at: P3; readonly force: number };
  /** Ce que donnent les braises. */
  readonly hearth: number;
  readonly fog: { readonly color: P3; readonly density: number };
  readonly sky: { readonly top: P3; readonly low: P3; readonly halo: P3; readonly lit: P3; readonly dark: P3; readonly disc: readonly [number, number, number, number]; readonly cloud: readonly [number, number, number, number]; readonly aim?: P3 };
  /** Le lointain a son propre soleil : la façade de la cathédrale regarde la maison, elle doit prendre la lumière. */
  readonly far: { readonly aim?: P3; readonly sun: P3; readonly sky: P3; readonly bounce: P3; readonly haze: P3; readonly hazeSun: P3; readonly veil: readonly [number, number, number, number]; readonly glow: readonly [number, number] };
  readonly air: { readonly amount: readonly [number, number, number, number]; readonly more: readonly [number, number, number, number]; readonly zone: readonly [number, number, number, number]; readonly sunlit: P3; readonly fogged: P3 };
  readonly wind: number;
}

export const HOURS: Record<Mood, Hour> = {
  day: {
    star: { aim: [0.8, 0.5, -0.12], color: [1, 0.76, 0.47], force: 13, target: [0, 0.8, -11], reach: 11, darkness: 0.05 },
    ambient: { sky: [0.5, 0.6, 0.78], ground: [0.34, 0.27, 0.17], force: 0.9 },
    surroundings: { at: [0.2, 1.8, -11], force: 1 },
    hearth: 0,
    fog: { color: [0.82, 0.86, 0.86], density: 0.003 },
    sky: { top: [0.13, 0.33, 0.78], low: [0.86, 1.0, 1.06], halo: [1.7, 1.3, 0.8], lit: [2.3, 2.05, 1.7], dark: [0.86, 0.9, 1.0], disc: [0.9994, 0.0003, 9, 0], cloud: [0.49, 0.13, 0.95, 0.62] },
    far: { aim: [0.72, 0.5, 0.48], sun: [5, 3.9, 2.6], sky: [0.95, 1.1, 1.35], bounce: [0.4, 0.34, 0.24], haze: [0.66, 0.82, 0.96], hazeSun: [1.5, 1.25, 0.9], veil: [0.0017, 0.0012, -14, 0.09], glow: [0.08, 0.22] },
    air: { amount: [0.8, 1, 0, 0], more: [0, 0, 0, 1], zone: [0, 2.2, -11, 13], sunlit: [1.5, 1.2, 0.8], fogged: [0.5, 0.52, 0.55] },
    wind: 1,
  },
  evening: {
    star: { aim: [0, 1, 0], color: [1, 0.56, 0.24], force: 26, target: [0, 0, 0], reach: 0, darkness: 0.12 },
    ambient: { sky: [0.2, 0.2, 0.3], ground: [0.22, 0.14, 0.08], force: 0.42 },
    surroundings: { at: [0, 1.9, 0.4], force: 1 },
    hearth: 13,
    fog: { color: [0.03, 0.045, 0.085], density: 0.008 },
    sky: { top: [0.014, 0.026, 0.07], low: [0.07, 0.105, 0.19], halo: [0.16, 0.14, 0.17], lit: [0.075, 0.09, 0.14], dark: [0.03, 0.043, 0.08], disc: [2, 0.1, 0, 0.5], cloud: [0.46, 0.18, 0.8, 0.5], aim: [-0.8, 0.02, -0.6] },
    far: { sun: [0.02, 0.025, 0.05], sky: [0.09, 0.13, 0.24], bounce: [0.02, 0.025, 0.04], haze: [0.05, 0.075, 0.14], hazeSun: [0.08, 0.085, 0.13], veil: [0.0024, 0.0022, -14, 0.09], glow: [1.6, 0.55] },
    air: { amount: [0.7, 0, 0, 0], more: [0, 0, 1, 0], zone: [0, 1.8, -0.6, 5.5], sunlit: [0.01, 0.012, 0.02], fogged: [0.16, 0.14, 0.13] },
    wind: 0.5,
  },
  night: {
    star: { aim: [-0.36, 0.5, -0.82], color: [0.5, 0.68, 1], force: 4.6, target: [0, 0.8, -1.6], reach: 9.5, darkness: 0.04 },
    ambient: { sky: [0.14, 0.2, 0.36], ground: [0.05, 0.055, 0.08], force: 0.6 },
    surroundings: { at: [0, 2, 0.4], force: 1 },
    hearth: 3,
    fog: { color: [0.018, 0.028, 0.05], density: 0.014 },
    sky: { top: [0.005, 0.009, 0.022], low: [0.03, 0.045, 0.078], halo: [0.42, 0.56, 0.82], lit: [0.09, 0.12, 0.18], dark: [0.012, 0.018, 0.032], disc: [0.9982, 0.0003, 3.4, 0.9], cloud: [0.46, 0.2, 0.9, 0.5] },
    far: { sun: [0.1, 0.14, 0.23], sky: [0.035, 0.055, 0.1], bounce: [0.006, 0.008, 0.014], haze: [0.028, 0.043, 0.078], hazeSun: [0.05, 0.07, 0.11], veil: [0.0026, 0.003, -14, 0.09], glow: [0.35, 0.95] },
    air: { amount: [0.35, 0, 0, 0.16], more: [0, 0, 0.7, 0], zone: [0, 2.4, -1.5, 9], sunlit: [0.16, 0.22, 0.34], fogged: [0.09, 0.115, 0.16] },
    wind: 0.8,
  },
  dawn: {
    star: { aim: [0.8, 0.27, -0.56], color: [1, 0.58, 0.38], force: 11, target: [0, 0.6, -4.5], reach: 13, darkness: 0.05 },
    ambient: { sky: [0.42, 0.44, 0.56], ground: [0.2, 0.17, 0.17], force: 0.85 },
    surroundings: { at: [0, 2, -1.5], force: 1.25 },
    hearth: 0,
    fog: { color: [0.62, 0.48, 0.46], density: 0.0065 },
    sky: { top: [0.13, 0.2, 0.4], low: [1.1, 0.7, 0.52], halo: [1.7, 0.9, 0.55], lit: [2.0, 1.05, 0.74], dark: [0.52, 0.42, 0.48], disc: [0.9992, 0.0004, 4, 0], cloud: [0.5, 0.16, 0.85, 0.5] },
    far: { aim: [0.72, 0.3, 0.62], sun: [10, 5, 2.9], sky: [0.5, 0.52, 0.7], bounce: [0.22, 0.17, 0.17], haze: [0.84, 0.58, 0.5], hazeSun: [1.5, 0.84, 0.56], veil: [0.0016, 0.0034, -13, 0.13], glow: [0.1, 0.8] },
    air: { amount: [0.5, 0, 0.12, 1], more: [0, 1, 0, 0], zone: [0, 1.8, -4, 12], sunlit: [0.9, 0.55, 0.42], fogged: [0.4, 0.34, 0.37] },
    wind: 0.45,
  },
};
