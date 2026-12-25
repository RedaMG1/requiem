import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mark, MarkId } from '../types';

/** Le plan de la maison et de la cour, en unités. L'origine est au milieu de la pièce, au sol ; la cour est vers -z. */

/** Faces intérieures des murs. */
export const ROOM = { x: 4.7, z: 3.6 } as const;
/** Épaisseur du mur : soubassement de pierre, puis torchis plus mince. */
export const WALL = { base: 0.62, upper: 0.44, ledge: 1.15 } as const;
/** Haut des murs, sous le toit. */
export const EAVE = 3.5;
/** Pente du toit : hauteur gagnée par unité vers le milieu. */
export const PITCH = 0.95;
/** Débord du toit au-delà de la face intérieure du mur. */
export const OVERHANG = 1.25;
/** Hauteur du faîte, sous les ardoises. */
export const RIDGE = EAVE + (ROOM.z + WALL.base) * PITCH;
/** Hauteur du dessous du toit au-dessus d'une profondeur donnée. */
export const roofAt = (z: number) => RIDGE - Math.abs(z) * PITCH;

/** Ouvertures du mur nord. */
export const WINDOW = { x: -1.05, half: 0.76, bottom: 1.32, top: 2.72 } as const;
export const DOOR = { x: 2.75, half: 0.7, top: 2.92 } as const;
/** Fermes : une poutre d'un mur à l'autre. */
export const TIES = [-3.05, 0, 3.05] as const;

export const TABLE = { x: 0, z: -0.65, halfX: 1.05, halfZ: 0.62, top: 1.09 } as const;
/** Là où la table finit la nuit, renversée contre le mur ouest. */
export const WRECK = { x: -3.55, z: -1.5 } as const;
export const SEAT = 0.65;
/** Bougie de la table : pied de la flamme. */
export const CANDLE = new Vector3(0.16, 1.56, -0.62);
export const HEARTH = { x: 3.82, z: 0.35, half: 1.15 } as const;
/** La nuit, l'âtre se renverse là : des braises et un feu bas, au pied du mur est. */
export const SPILL = { x: 3.62, z: 1.72, radius: 0.42 } as const;
/** Lit d'enfant : centre, demi-tailles, hauteur du matelas. La tête est au sud. */
export const BED = { x: -4.05, z: 2.15, halfX: 0.58, halfZ: 1.12, top: 0.72 } as const;
export const CHEST = { x: 0.55, z: 3.2, halfX: 0.78, halfZ: 0.36, top: 0.86 } as const;
export const BENCH = { x: -4.28, z: -1.55, halfX: 0.4, halfZ: 1.15, top: 1.16 } as const;

/** La cour, d'un mur à l'autre : les maisons voisines à l'ouest et à l'est, le mur bas au nord. */
export const YARD = { x: 13.5, north: -20.5 } as const;
export const GATE = { x: 2.6, half: 1.15 } as const;
/** Le pommier, dans son cercle de pierres. */
export const TREE = { x: -7.1, z: -14.6, ring: 1.15 } as const;
/** Tertre de l'aube : son centre. La pierre est au nord, la bougie est posée dessus. */
export const GRAVE = { x: -4.3, z: -12.3, half: 1.25 } as const;
export const BLOCK = { x: 5.4, z: -7.4 } as const;
export const DRYING = { x: 5.1, z: -16.4 } as const;
/** La cathédrale, au loin. */
export const MINSTER = { x: -7, y: -7.5, z: -232 } as const;

const mark = (x: number, z: number, facing: number): Mark => ({ position: new Vector3(x, 0, z), facing });
/** Regards : 0 vers le sud (+z), un demi-tour vers la cour. */
const NORTH = Math.PI, SOUTH = 0, EAST = Math.PI / 2, WEST = -Math.PI / 2;

export function createMarks(): Record<MarkId, Mark> {
  return {
    door: mark(DOOR.x, -5.3, SOUTH),
    lessonBrother: mark(0.35, -9.9, NORTH + 0.1),
    lessonSister: mark(0.05, -12.88, 0.1),
    tableBrother: mark(-1.52, -0.65, EAST),
    tableSister: mark(1.52, -0.65, WEST),
    tableMother: mark(0.05, -1.72, SOUTH),
    window: mark(WINDOW.x, -2.85, NORTH),
    bed: mark(-2.9, 1.95, WEST),
    nightBrother: mark(0, 0.6, NORTH),
    nightSister: mark(-2.5, 2.3, NORTH - 0.3),
    nightMother: mark(2.5, 2.3, NORTH + 0.3),
    nightWatcher: mark(0, -5.9, SOUTH),
    dawnBrother: mark(0.75, 1.05, NORTH + 0.25),
    dawnMother: mark(2.75, 1.0, EAST),
    grave: mark(-4.3, -10.3, NORTH),
    stick: mark(0.45, -0.35, EAST + 0.5),
    road: mark(2.55, -17.6, NORTH),
  };
}

/** Emprise au sol de ce qui se dresse là. `when` : pendant quelles scènes. */
export interface Footprint {
  readonly name: string;
  readonly x: number;
  readonly z: number;
  readonly halfX: number;
  readonly halfZ: number;
  readonly when: 'always' | 'before' | 'after';
}
/** `before` : avant que le toit parte. `after` : dans les ruines. */
export const FOOTPRINTS: readonly Footprint[] = [
  { name: 'mur nord, ouest', x: -4.2, z: -3.9, halfX: 0.9, halfZ: 0.32, when: 'always' },
  { name: 'mur nord, milieu', x: -0.8, z: -3.9, halfX: 2.8, halfZ: 0.32, when: 'before' },
  { name: 'mur nord, est', x: 4.1, z: -3.9, halfX: 0.65, halfZ: 0.32, when: 'always' },
  { name: 'mur sud', x: 0, z: 3.92, halfX: 5.3, halfZ: 0.32, when: 'always' },
  { name: 'mur ouest', x: -5.02, z: 0, halfX: 0.32, halfZ: 4.2, when: 'always' },
  { name: 'mur est', x: 5.02, z: 0, halfX: 0.32, halfZ: 4.2, when: 'always' },
  { name: 'âtre', x: 4.28, z: HEARTH.z, halfX: 0.5, halfZ: HEARTH.half, when: 'always' },
  { name: 'lit', x: BED.x, z: BED.z, halfX: BED.halfX, halfZ: BED.halfZ, when: 'always' },
  { name: 'coffre', x: CHEST.x, z: CHEST.z, halfX: CHEST.halfX, halfZ: CHEST.halfZ, when: 'always' },
  { name: 'établi', x: BENCH.x, z: BENCH.z, halfX: BENCH.halfX, halfZ: BENCH.halfZ, when: 'always' },
  { name: 'table', x: TABLE.x, z: TABLE.z, halfX: TABLE.halfX, halfZ: TABLE.halfZ, when: 'before' },
  { name: 'table renversée', x: WRECK.x, z: WRECK.z, halfX: 0.75, halfZ: 1.1, when: 'after' },
  { name: 'feu renversé', x: SPILL.x, z: SPILL.z, halfX: SPILL.radius, halfZ: SPILL.radius, when: 'after' },
  { name: 'pommier', x: TREE.x, z: TREE.z, halfX: TREE.ring, halfZ: TREE.ring, when: 'always' },
  { name: 'maisons de l’ouest', x: -YARD.x - 2, z: -12, halfX: 2, halfZ: 9, when: 'always' },
  { name: 'maisons de l’est', x: YARD.x + 2, z: -12, halfX: 2, halfZ: 9, when: 'always' },
  { name: 'mur de la ruelle, ouest', x: -9.4, z: -3.9, halfX: 4.4, halfZ: 0.32, when: 'always' },
  { name: 'mur de la ruelle, est', x: 9.4, z: -3.9, halfX: 4.4, halfZ: 0.32, when: 'always' },
  { name: 'billot', x: BLOCK.x, z: BLOCK.z, halfX: 0.55, halfZ: 0.55, when: 'always' },
  { name: 'séchoir', x: DRYING.x, z: DRYING.z, halfX: 1.6, halfZ: 0.6, when: 'always' },
  { name: 'tombe', x: GRAVE.x, z: GRAVE.z, halfX: 0.75, halfZ: GRAVE.half + 0.2, when: 'after' },
  { name: 'mur de la cour, nord-ouest', x: (GATE.x - GATE.half - YARD.x) / 2, z: YARD.north, halfX: (GATE.x - GATE.half + YARD.x) / 2, halfZ: 0.3, when: 'always' },
  { name: 'mur de la cour, nord-est', x: (GATE.x + GATE.half + YARD.x) / 2, z: YARD.north, halfX: (YARD.x - GATE.x - GATE.half) / 2, halfZ: 0.3, when: 'always' },
];
