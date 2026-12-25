/**
 * La planche des petites matières de la ville : bois, fer, verre, toile, sur une seule image et donc en un seul dessin.
 * Chaque bande se répète dans la longueur ; `metres` dit la largeur qu'elle couvre. C'est `art/paint/town.ts` qui les peint.
 * Ajouter une matière, c'est ajouter une bande : rien à changer dans le moteur, et aucun dessin de plus.
 */
export const SHEET = 1024;
/** Longueur couverte par toute la planche, en mètres. */
export const SHEET_METRES = 4;
export interface Band { readonly top: number; readonly tall: number; readonly metres: number }
export const BANDS = {
  /** Une poutre équarrie à la hache. */
  beam: { top: 0, tall: 128, metres: 0.5 },
  /** Cinq planches côte à côte, leurs fentes et leurs clous. */
  plank: { top: 128, tall: 256, metres: 1 },
  /** Vitrage éteint : losanges de verre sertis de plomb. */
  glass: { top: 384, tall: 160, metres: 0.9 },
  /** Toile écrue. */
  linen: { top: 544, tall: 128, metres: 0.9 },
  /** Toile de sac, corde. */
  sack: { top: 672, tall: 64, metres: 0.4 },
  iron: { top: 736, tall: 64, metres: 0.4 },
  /** Pierre de taille : encadrements, chaînes d'angle, seuils. Plus lisse que le mur, un joint tous les deux mètres. */
  stone: { top: 800, tall: 160, metres: 0.62 },
  /** Uni : ce qui reste dans le noir. */
  plain: { top: 960, tall: 64, metres: 1 },
} as const satisfies Record<string, Band>;
export type BandName = keyof typeof BANDS;

/** Marge laissée au bord d'une bande : de loin, l'image réduite ne bave pas sur la voisine. */
const MARGIN = 5;
/** Hauteur dans l'image d'un point de la bande. `across` va de 0 à 1 dans sa largeur. */
export const bandV = (name: BandName, across: number): number => {
  const { top, tall } = BANDS[name];
  return 1 - (top + MARGIN + across * (tall - MARGIN * 2)) / SHEET;
};

/** Les fenêtres éclairées : huit vues de l'intérieur, sur quatre colonnes et deux rangs. */
export const PANES = { columns: 4, rows: 2, width: 1024, height: 512 } as const;
