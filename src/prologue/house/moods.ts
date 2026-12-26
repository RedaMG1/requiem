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
  /** On va loin dans ce moment-là : les ombres et ce qui flotte suivent le joueur. */
  readonly roams?: true;
  /** Éclat des fenêtres du village : 1 la nuit. */
  readonly panes: number;
}

export const HOURS: Record<Mood, Hour> = {
  // Un matin d'automne, comme l'image de Reda : un soleil bas et doré, des ombres longues, la brume au fond de la rue.
  morning: {
    star: { aim: [0.3, 0.5, -0.82], color: [1, 0.7, 0.36], force: 10.5, target: [0, 0.8, -8.5], reach: 14, darkness: 0.03 },
    ambient: { sky: [0.56, 0.62, 0.76], ground: [0.38, 0.3, 0.22], force: 1.05 },
    surroundings: { at: [0.6, 1.9, -7], force: 1.05 },
    hearth: 9,
    fog: { color: [0.66, 0.48, 0.29], density: 0.0072 },
    sky: { top: [0.16, 0.3, 0.56], low: [0.95, 0.68, 0.42], halo: [1.5, 0.95, 0.5], lit: [1.1, 0.86, 0.66], dark: [0.42, 0.46, 0.56], disc: [0.9992, 0.0004, 5, 0.9], cloud: [0.5, 0.24, 0.6, 1] },
    far: { sun: [2.5, 1.75, 1.05], sky: [0.34, 0.42, 0.56], bounce: [0.12, 0.1, 0.07], haze: [0.66, 0.54, 0.42], hazeSun: [1.05, 0.76, 0.48], veil: [0.0024, 0.0034, -13, 0.1], glow: [0, 0.4] },
    air: { amount: [0.75, 1, 0, 0.18], more: [0, 0, 0.5, 0.7], zone: [0, 1.8, -3, 11], sunlit: [0.85, 0.6, 0.3], fogged: [0.52, 0.42, 0.32] },
    panes: 0.16,
    wind: 0.8, roams: true,
  },
  // Le soir tombe : la lune se lève, il reste une lueur froide au fond de la vallée. Même ciel et même lune que la ville.
  dusk: {
    star: { aim: [-0.3, 0.62, -0.72], color: [0.52, 0.7, 0.95], force: 3.1, target: [0, 0.8, -11], reach: 11.5, darkness: 0.05 },
    ambient: { sky: [0.34, 0.42, 0.58], ground: [0.1, 0.085, 0.09], force: 1.28 },
    surroundings: { at: [0.2, 1.8, -11], force: 1.1 },
    hearth: 16,
    fog: { color: [0.05, 0.07, 0.105], density: 0.0062 },
    sky: { top: [0.018, 0.034, 0.085], low: [0.16, 0.215, 0.31], halo: [0.3, 0.36, 0.46], lit: [0.16, 0.2, 0.28], dark: [0.035, 0.05, 0.085], disc: [0.99955, 0.0002, 2.2, 0.7], cloud: [0.47, 0.17, 0.85, 0.6] },
    far: { sun: [0.16, 0.21, 0.32], sky: [0.07, 0.1, 0.17], bounce: [0.012, 0.015, 0.025], haze: [0.1, 0.135, 0.2], hazeSun: [0.14, 0.18, 0.25], veil: [0.0024, 0.0024, -14, 0.09], glow: [1.3, 0.7] },
    air: { amount: [0.35, 0, 0, 0.1], more: [0, 0, 0, 0.6], zone: [0, 2.2, -11, 13], sunlit: [0.16, 0.21, 0.3], fogged: [0.1, 0.13, 0.18] },
    panes: 1,
    wind: 0.7,
  },
  evening: {
    star: { aim: [0, 1, 0], color: [1, 0.56, 0.24], force: 26, target: [0, 0, 0], reach: 0, darkness: 0.12 },
    ambient: { sky: [0.3, 0.25, 0.27], ground: [0.32, 0.2, 0.11], force: 0.85 },
    surroundings: { at: [0, 1.9, 0.4], force: 1.35 },
    hearth: 19,
    fog: { color: [0.03, 0.045, 0.085], density: 0.008 },
    sky: { top: [0.02, 0.036, 0.09], low: [0.12, 0.165, 0.25], halo: [0.12, 0.13, 0.17], lit: [0.12, 0.15, 0.22], dark: [0.04, 0.055, 0.095], disc: [2, 0.1, 0, 0.6], cloud: [0.46, 0.18, 0.8, 0.5], aim: [-0.8, 0.02, -0.6] },
    far: { sun: [0.02, 0.025, 0.05], sky: [0.09, 0.13, 0.24], bounce: [0.02, 0.025, 0.04], haze: [0.11, 0.17, 0.32], hazeSun: [0.17, 0.19, 0.3], veil: [0.0024, 0.0022, -14, 0.09], glow: [1.6, 0.55] },
    air: { amount: [0.7, 0, 0, 0], more: [0, 0, 1, 0], zone: [0, 1.8, -0.6, 5.5], sunlit: [0.01, 0.012, 0.02], fogged: [0.16, 0.14, 0.13] },
    panes: 1,
    wind: 0.5,
  },
  // Le feu, au milieu de la nuit : la lune derrière la fumée, et tout ce qui brûle éclaire d'en bas.
  fire: {
    star: { aim: [-0.42, 0.55, -0.72], color: [0.46, 0.6, 0.95], force: 1.9, target: [0, 0.8, -8], reach: 12.5, darkness: 0.08 },
    ambient: { sky: [0.32, 0.2, 0.2], ground: [0.38, 0.15, 0.06], force: 1.15 },
    surroundings: { at: [0, 2, 0.4], force: 0.95 },
    hearth: 40,
    fog: { color: [0.105, 0.044, 0.022], density: 0.021 },
    sky: { top: [0.022, 0.016, 0.024], low: [0.24, 0.085, 0.034], halo: [0.34, 0.3, 0.34], lit: [0.34, 0.13, 0.055], dark: [0.035, 0.022, 0.026], disc: [0.99925, 0.0004, 1.2, 0.5], cloud: [0.36, 0.3, 0.95, 1.5] },
    far: { sun: [0.1, 0.07, 0.07], sky: [0.06, 0.035, 0.035], bounce: [0.03, 0.012, 0.006], haze: [0.11, 0.045, 0.024], hazeSun: [0.2, 0.08, 0.035], veil: [0.0032, 0.0034, -14, 0.09], glow: [0, 0.6] },
    air: { amount: [0.6, 0, 0, 0.2], more: [0, 0, 1, 0], zone: [0, 1.9, -0.5, 9], sunlit: [0.7, 0.26, 0.07], fogged: [0.15, 0.065, 0.035] },
    panes: 0.8,
    wind: 1.3, roams: true,
  },
  dawn: {
    // Avant le soleil : tout est encore bleu, avec un seul trait de lumière au bas du ciel.
    star: { aim: [0.8, 0.27, -0.56], color: [1, 0.6, 0.44], force: 4.6, target: [0, 0.6, -4.5], reach: 13, darkness: 0.05 },
    ambient: { sky: [0.24, 0.29, 0.44], ground: [0.12, 0.115, 0.14], force: 1.05 },
    surroundings: { at: [0, 2, -1.5], force: 1.35 },
    hearth: 0,
    fog: { color: [0.2, 0.2, 0.26], density: 0.0065 },
    sky: { top: [0.028, 0.048, 0.115], low: [0.5, 0.33, 0.31], halo: [1.15, 0.5, 0.28], lit: [0.62, 0.36, 0.34], dark: [0.1, 0.11, 0.17], disc: [2, 0.0004, 4, 0], cloud: [0.44, 0.3, 0.75, 1.1] },
    far: { aim: [0.8, 0.3, 0.45], sun: [3, 1.5, 0.95], sky: [0.2, 0.24, 0.37], bounce: [0.08, 0.075, 0.09], haze: [0.3, 0.25, 0.3], hazeSun: [0.72, 0.4, 0.3], veil: [0.0016, 0.0034, -13, 0.13], glow: [0.1, 0.8] },
    air: { amount: [0.5, 0, 0.12, 1], more: [0, 1, 0, 0], zone: [0, 1.8, -4, 12], sunlit: [0.4, 0.27, 0.23], fogged: [0.15, 0.16, 0.22] },
    panes: 0.3,
    wind: 0.45, roams: true,
  },
  // La vieille cathédrale, avant le jour : un peu de lune par les fenêtres hautes, et la bougie qu'on porte.
  church: {
    star: { aim: [0.8, 0.62, 0.12], color: [0.56, 0.7, 1], force: 13, target: [120, 0.6, 2], reach: 13, darkness: 0.02 },
    ambient: { sky: [0.24, 0.29, 0.42], ground: [0.14, 0.12, 0.13], force: 1.35 },
    surroundings: { at: [120, 2.4, 2], force: 1.6 },
    hearth: 0,
    fog: { color: [0.016, 0.02, 0.03], density: 0.02 },
    sky: { top: [0.008, 0.013, 0.03], low: [0.05, 0.065, 0.1], halo: [0.3, 0.38, 0.54], lit: [0.1, 0.12, 0.17], dark: [0.016, 0.022, 0.035], disc: [0.9988, 0.0003, 2, 0.8], cloud: [0.46, 0.2, 0.9, 0.5] },
    far: { sun: [0, 0, 0], sky: [0, 0, 0], bounce: [0, 0, 0], haze: [0, 0, 0], hazeSun: [0, 0, 0], veil: [0.0026, 0.003, -14, 0.09], glow: [0, 0] },
    air: { amount: [0.9, 0, 0, 0], more: [0, 0, 0, 0], zone: [120, 2.2, 2, 9], sunlit: [0.2, 0.25, 0.36], fogged: [0.08, 0.09, 0.12] },
    panes: 1,
    wind: 0, roams: true,
  },
};
