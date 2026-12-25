import type { Region } from './shape';

/** Seize cases sur une seule image : tout ce qui n'est ni mur, ni bois, ni chaume. */
const PROPS = ['wax', 'linen', 'blanket', 'crust', 'pottery', 'iron', 'wicker', 'crumb', 'rings', 'wool', 'apple', 'stone', 'coal', 'herbs', 'rope', 'soil'] as const;
export type Prop = (typeof PROPS)[number];
export const PROP_NAMES: readonly Prop[] = PROPS;

/** Huit cases découpées : herbes, feuillages et linge. */
const LEAVES = ['grassTall', 'grassShort', 'weeds', 'fern', 'foliageA', 'foliageB', 'sheet', 'dress'] as const;
export type Leaf = (typeof LEAVES)[number];
export const LEAF_NAMES: readonly Leaf[] = LEAVES;

/** Une marge évite que la case voisine déborde quand l'image rapetisse au loin. */
const cell = (index: number, columns: number, rows: number, margin: number): Region => {
  const w = 1 / columns, h = 1 / rows;
  return { u: (index % columns) * w + margin * w, v: 1 - (Math.floor(index / columns) + 1) * h + margin * h, w: w * (1 - margin * 2), h: h * (1 - margin * 2) };
};
export const prop = (name: Prop): Region => cell(PROPS.indexOf(name), 4, 4, 0.045);
export const leaf = (name: Leaf): Region => cell(LEAVES.indexOf(name), 4, 2, 0.01);
