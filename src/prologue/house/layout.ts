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
/** La porte de la chambre de leur mère, dans le mur sud. */
export const INNER = { x: 2.75, half: 0.62, top: 2.45 } as const;
export const CHEST = { x: 0.55, z: 3.2, halfX: 0.78, halfZ: 0.36, top: 0.86 } as const;
export const BENCH = { x: -4.28, z: -1.55, halfX: 0.4, halfZ: 1.15, top: 1.16 } as const;

/** La cour, d'un mur à l'autre : les maisons voisines à l'ouest et à l'est, le mur bas au nord. */
export const YARD = { x: 13.5, north: -20.5 } as const;
export const GATE = { x: 2.6, half: 1.15 } as const;
/** Le pommier, dans son cercle de pierres. */
export const TREE = { x: -7.1, z: -14.6, ring: 1.15 } as const;
export const BLOCK = { x: 5.4, z: -7.4 } as const;
export const DRYING = { x: 5.1, z: -16.4 } as const;
/** Le village, passé le portail : une rue qui descend, et la vieille cathédrale au bout. Tout le prologue s'y passe (Reda, 26/12). */
export const STREET = { half: 3.3, south: YARD.north, north: -76 } as const;
/** Chez le vieux voisin : la première maison à gauche. On y entre. `front` : le plan de sa façade, qui regarde la rue. */
export const NEIGHBOUR = { front: -3.4, back: -9.6, south: -27, north: -35, y: -0.86, door: { z: -29.6, half: 0.78, top: 2.8 }, high: 3.05, wall: 0.5 } as const;
/** Sa clôture, le long de la rue. `panel` : le pan tombé, qu'Arthas recloue. */
export const FENCE = { x: -0.95, south: -25.2, north: -35.4, gap: [-30.7, -28.4], panel: [-34.4, -31.9] } as const;
/** Le puits, au bord de la rue. */
export const WELL = { x: 8.4, z: -38.6, radius: 1.15 } as const;
/** La vieille cathédrale du village, vue de la place. `z` : sa façade. */
export const PORCH = { x: 9.32, z: -80, half: 6.2, door: 1.15 } as const;
/**
 * L'intérieur de la vieille cathédrale est bâti à part, loin de la maison : `x` est son milieu. On y entre par le sud, l'autel est au nord.
 * Derrière l'autel, un escalier descend à une chambre, puis un second à une cave plus basse.
 */
export const NAVE = { x: 120, half: 5.2, south: 12.5, north: -12, high: 7.4, aisle: 3.55 } as const;
export const ALTAR = { z: -7.4, halfX: 1.25, halfZ: 0.5, top: 1.35 } as const;
export const STAIR = { half: 1.05, top: -9.2, bottom: -15.4 } as const;
export const CHAMBER = { half: 4.6, south: STAIR.bottom, north: -25.4, y: -4.3, high: 3.5 } as const;
export const LADDER = { half: 0.95, top: CHAMBER.north, bottom: -28.8 } as const;
export const CELL = { half: 3.3, south: LADDER.bottom, north: -35, y: -6.3, high: 3 } as const;
/** Colonnes et bancs de la nef : `row` compte depuis la porte. */
export const PILLARS = [8.6, 4.2, -0.2, -4.6] as const;
export const PEWS = [9.4, 7.6, 5.8, 4, 2.2, 0.4, -1.4] as const;
export const PEW = { from: 0.95, to: 3.05, halfZ: 0.27, top: 0.66 } as const;
/** Quatre piliers bas, dans la chambre d'en bas. */
export const STUMPS = [[-2.7, -18.2], [2.7, -18.2], [-2.7, -22.6], [2.7, -22.6]] as const;

/** La cathédrale, au loin. */
export const MINSTER = { x: -7, y: -7.5, z: -232 } as const;

const mark = (x: number, z: number, facing: number): Mark => ({ position: new Vector3(x, 0, z), facing });
/** Regards : 0 vers le sud (+z), un demi-tour vers la cour. */
const NORTH = Math.PI, SOUTH = 0, EAST = Math.PI / 2, WEST = -Math.PI / 2;

export function createMarks(): Record<MarkId, Mark> {
  return {
    door: mark(DOOR.x, -5.3, SOUTH),
    // Le soir, derrière la maison : Arthas entre l'inconnu et la petite.
    duelBrother: mark(1.1, -13.2, SOUTH - 0.12),
    duelStranger: mark(0.75, -9.9, NORTH - 0.12),
    gate: mark(GATE.x, YARD.north - 1.2, NORTH),
    /** Le clou où pend l'épée, à droite de la porte, dehors. */
    peg: mark(4.2, -5.1, SOUTH),
    tableBrother: mark(-1.52, -0.65, EAST),
    tableSister: mark(1.52, -0.65, WEST),
    tableMother: mark(0.05, -1.72, SOUTH),
    window: mark(WINDOW.x, -2.85, NORTH),
    bed: mark(-2.9, 1.95, WEST),
    hearth: mark(2.8, 0.75, EAST),
    chest: mark(CHEST.x, 2.05, SOUTH),
    boots: mark(1.3, -2.5, NORTH),
    inner: mark(INNER.x, 2.5, SOUTH),
    fence: mark(FENCE.x + 1.15, (FENCE.panel[0] + FENCE.panel[1]) / 2, WEST),
    neighbour: mark(NEIGHBOUR.front + 1.5, NEIGHBOUR.door.z, WEST),
    well: mark(WELL.x - 1.75, WELL.z, EAST),
    porch: mark(PORCH.x, PORCH.z + 2.6, NORTH),
    altar: mark(NAVE.x + 0.35, ALTAR.z + 1.15, NORTH),
    steps: mark(NAVE.x, STAIR.top + 0.5, NORTH),
    grate: mark(NAVE.x, LADDER.bottom + 0.75, NORTH),
    cellMother: mark(NAVE.x + 1.7, -33.2, SOUTH + 0.35),
    cellSister: mark(NAVE.x - 1.5, -33.4, SOUTH),
  };
}

/** Emprise au sol de ce qui se dresse là. `when` : pendant quelles scènes. */
export interface Footprint {
  readonly name: string;
  readonly x: number;
  readonly z: number;
  readonly halfX: number;
  readonly halfZ: number;
  readonly when: 'always' | 'before' | 'after' | 'closed' | 'open';
}
/** `before` : avant que le toit s'effondre. `after` : dans les ruines. `closed`, `open` : selon la porte de la maison. */
export const FOOTPRINTS: readonly Footprint[] = [
  { name: 'mur nord, ouest', x: -4.2, z: -3.9, halfX: 0.9, halfZ: 0.32, when: 'always' },
  { name: 'mur nord, milieu', x: -0.65, z: -3.9, halfX: 2.68, halfZ: 0.32, when: 'before' },
  { name: 'porte', x: DOOR.x, z: -3.9, halfX: 0.75, halfZ: 0.32, when: 'closed' },
  { name: 'battant ouvert', x: DOOR.x + 0.95, z: -2.9, halfX: 0.24, halfZ: 0.62, when: 'open' },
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
  { name: 'mur de la cour, nord-ouest', x: (GATE.x - GATE.half - YARD.x) / 2, z: YARD.north, halfX: (GATE.x - GATE.half + YARD.x) / 2, halfZ: 0.3, when: 'always' },
  { name: 'mur de la cour, nord-est', x: (GATE.x + GATE.half + YARD.x) / 2, z: YARD.north, halfX: (YARD.x - GATE.x - GATE.half) / 2, halfZ: 0.3, when: 'always' },
  // La rue, passé le portail.
  { name: 'clôture, sud', x: FENCE.x, z: (FENCE.south + FENCE.gap[1]) / 2, halfX: 0.1, halfZ: (FENCE.south - FENCE.gap[1]) / 2, when: 'always' },
  { name: 'clôture, nord', x: FENCE.x, z: (FENCE.gap[0] + FENCE.north) / 2, halfX: 0.1, halfZ: (FENCE.gap[0] - FENCE.north) / 2, when: 'always' },
  { name: 'voisin, façade au sud', x: NEIGHBOUR.front + 0.25, z: (NEIGHBOUR.door.z + NEIGHBOUR.door.half + NEIGHBOUR.south) / 2, halfX: 0.25, halfZ: (NEIGHBOUR.south - NEIGHBOUR.door.z - NEIGHBOUR.door.half) / 2, when: 'always' },
  { name: 'voisin, façade au nord', x: NEIGHBOUR.front + 0.25, z: (NEIGHBOUR.north + NEIGHBOUR.door.z - NEIGHBOUR.door.half) / 2, halfX: 0.25, halfZ: (NEIGHBOUR.door.z - NEIGHBOUR.door.half - NEIGHBOUR.north) / 2, when: 'always' },
  { name: 'voisin, table et chaise', x: -6.15, z: -31.75, halfX: 0.8, halfZ: 1.15, when: 'always' },
  { name: 'voisin, lit', x: -8.45, z: -34.3, halfX: 1.1, halfZ: 0.6, when: 'always' },
  { name: 'puits', x: WELL.x, z: WELL.z, halfX: WELL.radius - 0.1, halfZ: WELL.radius - 0.1, when: 'always' },
];
/** Dans la vieille cathédrale. */
export const CHURCH_FOOTPRINTS: readonly Omit<Footprint, 'when' | 'name'>[] = [
  { x: NAVE.x, z: ALTAR.z, halfX: ALTAR.halfX + 0.12, halfZ: ALTAR.halfZ + 0.1 },
  ...PILLARS.flatMap(z => [-1, 1].map(e => ({ x: NAVE.x + e * NAVE.aisle, z, halfX: 0.4, halfZ: 0.4 }))),
  ...PEWS.flatMap(z => [-1, 1].map(e => ({ x: NAVE.x + (e * (PEW.from + PEW.to)) / 2, z: z + 0.06, halfX: (PEW.to - PEW.from) / 2, halfZ: PEW.halfZ }))),
  ...[-1, 1].map(e => ({ x: NAVE.x + e * (STAIR.half + 0.12), z: (NAVE.north + STAIR.top) / 2, halfX: 0.12, halfZ: (STAIR.top - NAVE.north) / 2 })),
  ...STUMPS.map(([x, z]) => ({ x: NAVE.x + x, z, halfX: 0.45, halfZ: 0.45 })),
];
