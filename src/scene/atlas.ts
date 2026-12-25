import type { ActorId } from '../core/types';

/** Une image de quatre carrés : un par personnage habillé par le jeu, et un pour les pièces communes. */
export const TILE = 1024;
export const ATLAS = 2 * TILE;

export type Dressed = Exclude<ActorId, 'duelist'>;
export type ClothPart = 'robe' | 'mantle' | 'sleeve' | 'lining';
export type SharedPart = 'mail' | 'hood' | 'felt';

export interface Region {
  x: number;
  y: number;
  width: number;
  height: number;
}

const PARTS: Record<ClothPart, { y: number; height: number }> = {
  robe: { y: 4, height: 606 },
  mantle: { y: 618, height: 252 },
  sleeve: { y: 878, height: 116 },
  /** L'envers du tissu, dans l'ombre. */
  lining: { y: 1002, height: 18 },
};
const SHARED: Record<SharedPart, { y: number; height: number }> = {
  mail: { y: 4, height: 252 },
  hood: { y: 264, height: 372 },
  felt: { y: 644, height: 372 },
};
const TILES: readonly Dressed[] = ['colossus', 'mage', 'boss'];

const place = (index: number, { y, height }: { y: number; height: number }): Region => ({ x: (index % 2) * TILE, y: Math.floor(index / 2) * TILE + y, width: TILE, height });

export const clothRegion = (actor: Dressed, part: ClothPart): Region => place(TILES.indexOf(actor), PARTS[part]);
export const sharedRegion = (part: SharedPart): Region => place(3, SHARED[part]);

/** Point d'une zone de l'image : `u` va de gauche à droite, `v` descend. Reste à deux points du bord, pour ne pas baver. */
export function regionUv({ x, y, width, height }: Region, u: number, v: number): [number, number] {
  return [(x + 2 + u * (width - 4)) / ATLAS, 1 - (y + v * height) / ATLAS];
}
