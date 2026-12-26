/**
 * Les veilleuses : une petite niche de pierre cachée dans chaque lieu, à allumer soi-même.
 * Chacune rallume les fenêtres des maisons les plus proches ; les dix, toute la ville. Rien d'obligatoire pour avancer.
 * En ajouter une, c'est une ligne ici : posée juste derrière le bord d'une zone de `plan.ts`, elle ne gêne pas la marche.
 */
export interface Nightlight {
  readonly x: number;
  readonly z: number;
  /** Vers où elle s'ouvre : 0 au sud, un quart de tour vers l'est. */
  readonly a: number;
  /** Le groupe du décor qui la porte : elle apparaît et disparaît avec lui. */
  readonly group: string;
}
const EAST = Math.PI / 2, WEST = -Math.PI / 2, NORTH = Math.PI, SOUTH = 0;
export const NIGHTLIGHTS: readonly Nightlight[] = [
  { x: 0, z: 47.05, a: NORTH, group: 'quay' },
  { x: -5.6, z: -16.85, a: SOUTH, group: 'alley' },
  { x: -46.25, z: 12.4, a: EAST, group: 'port' },
  { x: -41.4, z: -27.1, a: SOUTH, group: 'halls' },
  { x: 21.6, z: -27.05, a: SOUTH, group: 'canal' },
  { x: -46.05, z: -49, a: EAST, group: 'cloister' },
  { x: 46.05, z: -55, a: WEST, group: 'graves' },
  { x: -71.05, z: -37.6, a: EAST, group: 'orchard' },
  { x: 70.5, z: -56.05, a: SOUTH, group: 'chapel' },
  { x: -16.15, z: -96.4, a: EAST, group: 'stairs' },
];
/** Distance à laquelle on peut l'allumer. */
export const REACH = 2.1;

/** Une de ses trois bougies est tombée. Hauteur et épaisseur, en mètres : elle doit tenir dans une main. */
export const FALLEN = { tall: 0.27, wide: 0.42 } as const;
type Spot = { readonly x: number; readonly y: number; readonly z: number };
/** Sa place dans la niche, là où elle est tombée, et vers où pointe sa mèche. `y` : le sol à cet endroit. */
export function fallen({ x, z, a }: Pick<Nightlight, 'x' | 'z' | 'a'>, y: number): { home: Spot; lies: Spot; along: Spot } {
  const c = Math.cos(a), s = Math.sin(a), at = (u: number, out: number, up: number): Spot => ({ x: x + u * c + out * s, y: y + up, z: z - u * s + out * c });
  const turn = a + 0.35;
  return { home: at(0.17, 0.08, 0.9), lies: at(0.37, 0.85, 0.038), along: { x: -Math.sin(turn), y: 0, z: -Math.cos(turn) } };
}

/** Rang de la veilleuse la plus proche d'un point. */
export function nearest(x: number, z: number): number {
  let best = 0, near = Infinity;
  NIGHTLIGHTS.forEach((n, i) => { const d = Math.hypot(n.x - x, n.z - z); if (d < near) { near = d; best = i; } });
  return best;
}

/** Ce qu'on lit en l'allumant. */
export function tally(lit: number, total = NIGHTLIGHTS.length): string {
  if (lit >= total) return 'Toutes les veilleuses brûlent. La ville entière est éclairée.';
  return lit === 1 ? `Une veilleuse brûle. Il y en a ${total} dans la ville.` : `${lit} veilleuses sur ${total}.`;
}
