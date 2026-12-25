import { ALTARS, GARDEN, GATE_Z, PLACE, STAIRS, TREE } from '../map/plan';
import { type Block, type Ground, type Lane, type Rect, rect } from './ground';
import { BRIDGE, brookZ, CART, CHAIR, GATE, grassAt, HAMLET, LOOKOUT, OAK, onBridge, TOMBS, TRAIL, verge, walkAt, wayX, WELL } from './land';
import type { Link } from './streamer';
import type { ZoneId } from './types';

/** Ce qu'on a sous les pieds : le bruit des pas en dépend. */
export type Footing = 'grass' | 'earth' | 'stone' | 'wood' | 'sand';

/** Les bruits d'un lieu. Des forces de 0 à 1 ; `water` et `trees` disent d'où ils viennent. */
export interface Ambience {
  readonly wind: number;
  readonly birds: number;
  readonly crickets: number;
  readonly leaves: number;
  /** L'eau qu'on entend, et d'où. */
  readonly water?: { readonly x: number; readonly z: number; readonly reach: number; readonly lapping: boolean };
  /** Bois qui craque de loin en loin : pontons, charpentes ouvertes au vent. */
  readonly creaks: number;
  /** La cloche au loin. */
  readonly bell: number;
}

/**
 * Une zone, décrite par des données. Tout ce qui est ici reste en mémoire, et ne pèse rien.
 * Son décor, lui, est une recette (`recipes.ts`), fabriquée quand on approche et libérée quand on s'éloigne.
 */
export interface ZoneSpec extends Link<ZoneId>, Ground {
  readonly id: ZoneId;
  /** Le nom qui s'affiche en entrant. */
  readonly name: string;
  /** Où l'on est dans cette zone. */
  readonly bounds: readonly Rect[];
  /** Ce qu'on dessine d'ici, en plus d'elle-même. Le reste est caché par des murs. */
  readonly shows: readonly ZoneId[];
  /** Les zones qui projettent des ombres ici, en plus d'elle-même. */
  readonly casts: readonly ZoneId[];
  /** Le reflet de l'eau vaut le coup d'être calculé. */
  readonly mirror: boolean;
  readonly ambience: Ambience;
}

/** Le chemin, en tronçons de quelques mètres, larges comme les bas-côtés le permettent. */
function lanes(from: number, to: number): Lane[] {
  const out: Lane[] = [], at = (z: number) => { const w = verge(z, -1), e = verge(z, 1); return { x: wayX(z) + (e - w) / 2, r: (w + e) / 2 }; };
  for (let z = from; z > to; z -= 5) {
    const next = Math.max(to, z - 5), a = at(z), b = at(next);
    out.push({ ax: a.x, az: z, ar: a.r, bx: b.x, bz: next, br: b.r });
  }
  return out;
}
const trail: Lane[] = TRAIL.slice(1).map(([bx, bz], i) => ({ ax: TRAIL[i]![0], az: TRAIL[i]![1], ar: 1.6, bx, bz, br: i === TRAIL.length - 2 ? 3 : 1.7 }));
const tombs: Block[] = [-1, 0, 1].map(k => ({ x: TOMBS.x + 1.6, z: TOMBS.z + k * 2.5, r: 0.75, low: true }));
const homes: Block[] = HAMLET.map(({ x, z }) => ({ x, z, r: 5.4 }));

const COUNTRY = { creaks: 0, bell: 0 } as const, CITY = { birds: 0, crickets: 0, leaves: 0.1 } as const;
const zone = (spec: ZoneSpec) => spec;

export const ZONES: Readonly<Record<ZoneId, ZoneSpec>> = {
  orchard: zone({
    id: 'orchard', name: 'La vallée',
    bounds: [rect(-200, 200, 222, 420)],
    neighbours: ['hollow'], sees: [], shows: ['hollow'], casts: [], mirror: false,
    // On ne rentre pas dans le jardin : le portillon est refermé.
    areas: [...lanes(GATE.z - 1.2, 216), { x: LOOKOUT.x, z: LOOKOUT.z, r: LOOKOUT.r }, { ax: wayX(271), az: 271, ar: 4, bx: LOOKOUT.x, bz: LOOKOUT.z, br: 4 }, ...trail, { x: TOMBS.x, z: TOMBS.z, r: 4.6 }],
    blocks: tombs, air: [rect(-200, 200, 216, 420)],
    ambience: { ...COUNTRY, wind: 0.75, birds: 0.8, crickets: 0, leaves: 0.7 },
  }),
  hollow: zone({
    id: 'hollow', name: 'La vallée',
    bounds: [rect(-200, 200, 128, 222)],
    neighbours: ['orchard', 'shore'], sees: ['minster'], shows: ['orchard', 'shore'], casts: [], mirror: false,
    areas: lanes(226, 122), blocks: [...homes, { ...WELL, r: 1.15, low: true }, { ...CART, r: 1.2, low: true }, { ...CHAIR, r: 0.45, low: true }], air: [rect(-200, 200, 122, 226)],
    ambience: { ...COUNTRY, wind: 0.55, birds: 0.3, crickets: 0.15, leaves: 0.4, creaks: 0.6, water: { x: BRIDGE.x, z: brookZ(BRIDGE.x), reach: 34, lapping: false } },
  }),
  shore: zone({
    id: 'shore', name: 'La vallée',
    bounds: [rect(-200, 200, 47, 128)],
    neighbours: ['hollow', 'jetty'], sees: ['minster', 'town', 'alley'], shows: ['hollow', 'jetty', 'minster', 'town', 'alley'], casts: ['jetty'], mirror: true,
    areas: lanes(132, 44), blocks: [{ x: OAK.x, z: OAK.z, r: 1.3 }], air: [rect(-200, 200, 44, 132)],
    ambience: { ...COUNTRY, wind: 0.6, birds: 0, crickets: 0.7, leaves: 0.2, bell: 0.5, water: { x: 0, z: 46, reach: 60, lapping: true } },
  }),
  jetty: zone({
    id: 'jetty', name: 'La jetée',
    bounds: [rect(-60, 60, 0, 47)],
    neighbours: ['shore', 'alley'], sees: ['minster', 'town'], shows: ['shore', 'alley', 'minster', 'town'], casts: ['alley'], mirror: true,
    areas: [rect(-2.3, 2.3, 11, 50), rect(-12, 12, 1, 14)], blocks: [], air: [rect(-90, 90, 12, 60)],
    ambience: { ...CITY, wind: 0.6, creaks: 0.5, bell: 1, water: { x: 0, z: 26, reach: 40, lapping: true } },
  }),
  alley: zone({
    id: 'alley', name: 'La ruelle',
    bounds: [rect(-17, 17, -31, 0)],
    neighbours: ['jetty', 'square'], sees: ['minster', 'town'], shows: ['jetty', 'square', 'minster', 'town'], casts: ['jetty'], mirror: true,
    areas: [rect(-6.4, -1.6, -13, 3), rect(-6.4, 2.4, -16.4, -11.6), rect(-2.4, 2.4, -32, -12)], blocks: [], air: [],
    ambience: { ...CITY, wind: 0.35, creaks: 0.3, bell: 1, water: { x: 0, z: 14, reach: 30, lapping: true } },
  }),
  square: zone({
    id: 'square', name: 'La place',
    bounds: [rect(-17, 17, -61, -31)],
    neighbours: ['alley', 'cloister', 'graveyard', 'forecourt'], sees: ['minster', 'town'], shows: ['alley', 'cloister', 'graveyard', 'forecourt', 'minster', 'town'], casts: ['forecourt'], mirror: false,
    areas: [{ x: PLACE.x, z: PLACE.z, r: PLACE.r }, rect(-5, 5, -67, -55)], blocks: [{ ...TREE }, { ...rect(-6, 6, GATE_Z - 0.4, GATE_Z + 0.4), gate: true, low: true }], air: [],
    ambience: { ...CITY, wind: 0.45, creaks: 0.15, bell: 1 },
  }),
  cloister: zone({
    id: 'cloister', name: 'Le cloître',
    bounds: [rect(-60, -17, -61, -31)],
    neighbours: ['square'], sees: ['minster', 'town'], shows: ['square', 'minster', 'town'], casts: [], mirror: false,
    areas: [rect(-24, -11, -46.4, -41.6), rect(-46, -22, -56, -32)], blocks: [{ ...GARDEN, low: true }, { ...ALTARS[0]!, r: 0.9, low: true }], air: [],
    ambience: { ...CITY, wind: 0.25, creaks: 0, bell: 0.7 },
  }),
  graveyard: zone({
    id: 'graveyard', name: 'Le cimetière',
    bounds: [rect(17, 60, -61, -31)],
    neighbours: ['square'], sees: ['minster', 'town', 'forecourt'], shows: ['square', 'minster', 'town', 'forecourt'], casts: [], mirror: false,
    areas: [rect(11, 24, -46.4, -41.6), rect(22, 46, -58, -30)], blocks: [{ ...ALTARS[1]!, r: 0.9, low: true }], air: [],
    ambience: { ...CITY, wind: 0.6, crickets: 0.25, creaks: 0, bell: 1 },
  }),
  forecourt: zone({
    id: 'forecourt', name: 'Le grand escalier',
    bounds: [rect(-60, 60, -130, -61)],
    neighbours: ['square'], sees: ['minster', 'town', 'graveyard', 'alley'], shows: ['square', 'minster', 'town', 'graveyard', 'alley'], casts: [], mirror: true,
    areas: [rect(-6, 6, -87, -65), rect(-16, 16, -98, -85)], blocks: [], air: [],
    ambience: { ...CITY, wind: 0.8, creaks: 0, bell: 1 },
  }),
  // Un décor qu'on voit sans y aller : il n'a ni aire, ni voisines.
  minster: zone({ id: 'minster', name: 'La cathédrale', bounds: [], neighbours: [], sees: [], shows: [], casts: [], mirror: false, areas: [], blocks: [], air: [], ambience: { ...CITY, wind: 0, creaks: 0, bell: 0 } }),
  town: zone({ id: 'town', name: 'La ville', bounds: [], neighbours: [], sees: [], shows: [], casts: [], mirror: false, areas: [], blocks: [], air: [], ambience: { ...CITY, wind: 0, creaks: 0, bell: 0 } }),
};

/** Marge avant de changer de zone : sur la frontière, on ne fait pas l'aller et retour à chaque pas. */
const MARGIN = 1.2;
const holds = (id: ZoneId, x: number, z: number, margin = 0) => ZONES[id].bounds.some(b => x >= b.x0 - margin && x <= b.x1 + margin && z >= b.z0 - margin && z <= b.z1 + margin);

/** La zone où l'on est, en gardant l'actuelle tant qu'on ne l'a pas franchement quittée. */
export function zoneAt(x: number, z: number, now: ZoneId | null = null): ZoneId {
  if (now && holds(now, x, z, MARGIN)) return now;
  if (now) for (const id of ZONES[now].neighbours) if (holds(id, x, z)) return id;
  for (const id of Object.keys(ZONES) as ZoneId[]) if (holds(id, x, z)) return id;
  return now ?? 'jetty';
}

/** Ce qu'on a sous les pieds, ici. */
export function footingAt(x: number, z: number): Footing {
  if (z < 50) return z < -30 && ((x > 23 && z > -58) || (x > GARDEN.x0 && x < GARDEN.x1 && z > GARDEN.z0 && z < GARDEN.z1)) ? 'grass' : 'stone';
  const { along, side } = onBridge(x, z);
  if (Math.abs(along) < BRIDGE.reach && Math.abs(side) < 2.2) return 'stone';
  if (z < 57) return 'sand';
  return grassAt(x, z) > 0.55 ? 'grass' : 'earth';
}

/** Part de musique : la vallée n'a que le vent, la ville a la sienne. */
export const MUSIC: Readonly<Partial<Record<ZoneId, number>>> = { orchard: 0, hollow: 0, shore: 0.3 };

/** Hauteur du sol, partout. */
export function groundAt(x: number, z: number): number {
  if (z > 47) return z < 51 ? Math.max(0, walkAt(x, z)) : walkAt(x, z);
  if (z > STAIRS.z0) return 0;
  return Math.min(1, (STAIRS.z0 - z) / (STAIRS.z0 - STAIRS.z1)) * STAIRS.top;
}
