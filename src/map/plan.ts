/** Le plan du lieu, en mètres. C'est lui que suivent à la fois la carte de dev, les collisions, les rondes et le décor. */
export interface Zone { x0: number; x1: number; z0: number; z1: number; name?: string }
export interface Round { x: number; z: number; r: number }
const zone = (x0: number, x1: number, z0: number, z1: number, name?: string): Zone => ({ x0, x1, z0, z1, name });

/** Là où l'on marche. Deux zones voisines se recouvrent d'au moins 1,3 m, sinon le corps ne passe pas de l'une à l'autre. */
export const ZONES: Zone[] = [
  zone(-2.3, 2.3, 11, 47, 'La jetée'),
  zone(-12, 12, 1, 14, 'Le quai'),
  zone(-6.4, -1.6, -13, 3, 'La ruelle'),
  zone(-6.4, 2.4, -16.4, -11.6),
  zone(-2.4, 2.4, -32, -12),
  zone(-24, -11, -46.4, -41.6),
  zone(-46, -22, -56, -32, 'Le cloître'),
  zone(11, 24, -46.4, -41.6),
  zone(22, 46, -58, -30, 'Le cimetière'),
  zone(-5, 5, -67, -55),
  zone(-6, 6, -87, -65, 'Le grand escalier'),
  zone(-16, 16, -98, -85, 'La cathédrale'),
  // À l'ouest : du quai au cloître, par le port et les halles.
  zone(-46, -10, 1, 14, 'Le port'),
  zone(-38.4, -35.6, 12, 27, 'Le port'),
  zone(-35, -31, -11, 3),
  zone(-45, -21, -27, -9, 'Les halles'),
  zone(-35, -31, -34, -25),
  // À l'est : du quai au cimetière, par les deux rives du canal.
  zone(10, 25, 1, 9, 'Le canal'),
  zone(18, 25, -27, 3, 'Le canal'),
  zone(33, 48, -27, 1, 'Le canal'),
  zone(23, 35, -9.6, -6, 'Le canal'),
  zone(23, 35, -25.4, -23, 'Le canal'),
  zone(37, 41, -32, -25.5),
  // Les deux bouts de la ville : derrière le cloître, derrière le cimetière.
  zone(-50.5, -44.5, -38.4, -35.2),
  zone(-71, -49, -55, -33, 'Le verger'),
  zone(44.5, 50, -46, -42),
  zone(48, 72, -56, -34, 'La chapelle en ruine'),
];
export const PLACE = { x: 0, z: -44, r: 14, name: 'La place' };

/** Ce qu'on contourne, mais par-dessus quoi l'on voit : le jardin du cloître, l'eau du canal. */
export const GARDEN = zone(-39.5, -28.5, -49.5, -38.5);
export const CANAL = zone(25, 33, -27.5, 14);
const LOW: Zone[] = [GARDEN, CANAL];
export const TREE = { x: 0, z: -44, r: 1.9 };
export const GATE_Z = -61;
export const STAIRS = { z0: -65, z1: -86, top: 9, steps: 24 };

/** Les flammes à allumer pour ouvrir la grille, et comment on les nomme. En ajouter une ici suffit. */
export const ALTARS = [
  { x: -43.6, z: -44, where: 'au cloître' },
  { x: 41.5, z: -35, where: 'au cimetière' },
  { x: -68.4, z: -44, where: 'au verger' },
  { x: 68.8, z: -44, where: 'à la chapelle' },
];

/** Les deux ponts du canal : l'un de pierre, en dos d'âne, l'autre de planches. */
export const BRIDGES = [{ z0: -9.6, z1: -6, rise: 1.25 }, { z0: -25.4, z1: -23, rise: 0.3 }];

// Le mobilier de chaque lieu. Le décor se pose exactement là : rien ne se traverse.
/** Les travées des halles. Les poteaux des bords touchent les murs : aucun recoin où rester coincé. */
export const BAYS = [-26.8, -22.4, -18, -13.6, -9.2];
export const POSTS: Round[] = [-45, -37.5, -28.5, -21].flatMap(x => BAYS.map(z => ({ x, z, r: 0.34 })));
export const STALLS: Zone[] = [[-44.4, -42.4], [-23.6, -21.6]].flatMap(([x0, x1]) => [-24, -20, -16, -12].map(z => zone(x0!, x1!, z - 1.4, z + 1.4)));
export const CARGO: Zone[] = [zone(-44, -41, 2, 4.8), zone(-34.4, -31.8, 10.2, 12.4), zone(-16.2, -13.6, 2, 4.2)];
export const ORCHARD: Round[] = [-67.5, -62.5, -57.5, -52.5].flatMap(x => [-53, -47.5, -40.5, -35].map(z => ({ x, z, r: 0.45 })));
export const WELL: Round = { x: -60, z: -44, r: 1.25 };
export const COLUMNS: (Round & { h: number })[] = [[54, -50, 6.6], [60, -50, 2.3], [66, -50, 5.6], [54, -38, 1.3], [60, -38, 6.6], [66, -38, 3.4]].map(([x, z, h]) => ({ x: x!, z: z!, h: h!, r: 0.66 }));
/** Pans de mur encore debout : on peut s'y cacher. */
export const RUINS: Zone[] = [zone(56.4, 57.6, -48.2, -44.8), zone(63, 64.2, -43, -39.6)];

const BLOCKS: Zone[] = [...STALLS, ...CARGO, ...RUINS];
const ROUNDS: Round[] = [TREE, WELL, ...POSTS, ...ORCHARD, ...COLUMNS, ...ALTARS.map(({ x, z }) => ({ x, z, r: 0.9 }))];

/** Les décors de combat, et leur centre. Le nord est toujours derrière l'adversaire. */
export const GROUNDS = {
  // Un peu à côté de l'arbre, pour que l'adversaire ait la place de tomber.
  square: { x: 4, z: -37.2 },
  cloister: { x: -34, z: -44.6 },
  graves: { x: 34, z: -43.5 },
  port: { x: -24, z: 8 },
  halls: { x: -33, z: -19.5 },
  canal: { x: 39.5, z: -13.5 },
  orchard: { x: -60, z: -43 },
  chapel: { x: 58.5, z: -44 },
} as const;
export type Ground = keyof typeof GROUNDS;

/**
 * Un veilleur errant sur la carte. Même rang que dans `data/foes.ts`, qui dit comment il se bat.
 * `home` : là où il poursuit, au-delà il renonce. `ground` : où l'on se bat. `safe` : où l'on se relève après avoir perdu ou fui, et vers où l'on regarde.
 */
export interface Haunt { path: [number, number][]; home: Zone; ground: Ground; safe: [number, number, number] }
const NORTH = Math.PI, EAST = Math.PI / 2, WEST = -Math.PI / 2;
const HALLS = { home: zone(-45, -21, -27, -9), ground: 'halls', safe: [-33, -2, NORTH] } satisfies Omit<Haunt, 'path'>;
export const FOES: Haunt[] = [
  { path: [[0, -20], [0, -30]], home: zone(-6.4, 2.4, -32, -8), ground: 'square', safe: [-4, -3, NORTH] },
  { path: [[-41.5, -35.5], [-25.5, -35.5], [-25.5, -52.5], [-41.5, -52.5]], home: zone(-46, -20, -56, -32), ground: 'cloister', safe: [-14, -44, WEST] },
  { path: [[27, -50], [40, -53], [41, -42], [29, -38]], home: zone(20, 46, -58, -30), ground: 'graves', safe: [14, -44, EAST] },
  { path: [[-39, 7.5], [-17, 9.5], [-17, 6.5], [-39, 5.5]], home: zone(-46, -12, 1, 14), ground: 'port', safe: [-7, 7, WEST] },
  { path: [[-33, -24.5], [-33, -11]], ...HALLS },
  { path: [[-26, -24.2], [-40, -24.2], [-40, -11.8], [-26, -11.8]], ...HALLS },
  { path: [[22, -24.2], [35.8, -24.2], [35.8, -7.8], [22, -7.8]], home: zone(18, 48, -27, 3), ground: 'canal', safe: [14, 5, EAST] },
  { path: [[-65, -50.2], [-55, -50.2], [-55, -37.8], [-65, -37.8]], home: zone(-71, -49, -55, -33), ground: 'orchard', safe: [-47.4, -36.8, WEST] },
  { path: [[70.6, -53], [51, -53], [51, -35.8], [70.6, -35.8]], home: zone(48, 72, -56, -34), ground: 'chapel', safe: [47, -44, EAST] },
];

const inside = ({ x0, x1, z0, z1 }: Zone, x: number, z: number, r: number) => x > x0 + r && x < x1 - r && z > z0 + r && z < z1 - r;
const within = (area: Zone, x: number, z: number, r: number) => inside(area, x, z, -r);
/** Par-dessus l'eau et les jardins, la caméra et le regard passent. */
export const isLow = (x: number, z: number) => LOW.some(area => inside(area, x, z, 0));

/** Vrai si rien de haut ne se dresse ici : ni mur, ni arbre de la place, ni pan de ruine. Les étals et les poteaux ne cachent rien. */
export function walkable(x: number, z: number, r: number, gateOpen: boolean): boolean {
  if (within(GARDEN, x, z, r)) return false;
  if (Math.hypot(x - TREE.x, z - TREE.z) < TREE.r + r) return false;
  if (RUINS.some(area => within(area, x, z, r))) return false;
  if (!gateOpen && Math.abs(x) < 6 && Math.abs(z - GATE_Z) < 0.4 + r) return false;
  return Math.hypot(x - PLACE.x, z - PLACE.z) < PLACE.r - r || ZONES.some(area => inside(area, x, z, r));
}

/** Vrai si rien ne coupe la ligne entre deux points. */
export function sightline(x0: number, z0: number, x1: number, z1: number, gateOpen: boolean): boolean {
  const steps = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.4);
  for (let i = 1; i < steps; i++) {
    const x = x0 + ((x1 - x0) * i) / steps, z = z0 + ((z1 - z0) * i) / steps;
    if (!walkable(x, z, 0.05, gateOpen) && !isLow(x, z)) return false;
  }
  return true;
}

/** Longueur d'un pont, un peu plus que le canal : il part de la berge sans marche. */
const SPAN = { x0: CANAL.x0 - 1.6, x1: CANAL.x1 + 1.6 };
export function groundAt(x: number, z: number): number {
  if (z > STAIRS.z0) {
    if (x > SPAN.x0 && x < SPAN.x1) for (const { z0, z1, rise } of BRIDGES) if (z > z0 && z < z1) return rise * (0.5 - 0.5 * Math.cos((Math.PI * 2 * (x - SPAN.x0)) / (SPAN.x1 - SPAN.x0)));
    return 0;
  }
  return Math.min(1, (STAIRS.z0 - z) / (STAIRS.z0 - STAIRS.z1)) * STAIRS.top;
}

/** Le dessus exact de ce qu'on foule. `groundAt` monte l'escalier comme une rampe, pour le corps et la caméra ; un pied, lui, se pose sur une marche. */
export function treadAt(x: number, z: number): number {
  const { z0, z1, top, steps } = STAIRS;
  return z >= z0 || z <= z1 ? groundAt(x, z) : (Math.ceil(((z0 - z) / (z0 - z1)) * steps) * top) / steps;
}

/** Hauteur sous la charpente des halles. Ailleurs, le ciel. */
export const HALL = { x: -33, x0: -45.6, x1: -20.4, z0: -27.6, z1: -8.4, eaves: 4.2, ridge: 10.7 };
export function ceilingAt(x: number, z: number): number {
  if (x < HALL.x0 || x > HALL.x1 || z < HALL.z0 || z > HALL.z1) return Infinity;
  return Math.min(6.1, HALL.ridge - (Math.abs(x - HALL.x) / (HALL.x - HALL.x0)) * (HALL.ridge - HALL.eaves) - 0.5);
}

/** Distance au mobilier : arbres, poteaux, étals, colonnes. */
function obstacle(x: number, z: number): number {
  let best = Infinity;
  for (const round of ROUNDS) best = Math.min(best, Math.hypot(x - round.x, z - round.z) - round.r);
  for (const block of BLOCKS) best = Math.min(best, outside(block, x, z));
  return best;
}
/** Distance qu'il reste avant le bord le plus proche. Négative : on est dans un mur. */
export function room(x: number, z: number, gateOpen: boolean): number {
  let best = PLACE.r - Math.hypot(x - PLACE.x, z - PLACE.z);
  for (const { x0, x1, z0, z1 } of ZONES) best = Math.max(best, Math.min(x - x0, x1 - x, z - z0, z1 - z));
  best = Math.min(best, obstacle(x, z), outside(GARDEN, x, z));
  if (!gateOpen) best = Math.min(best, outside(GATE, x, z));
  return best;
}
const GATE = zone(-6, 6, GATE_Z - 0.4, GATE_Z + 0.4);
/** Distance à un bloc vu de l'extérieur, coins arrondis compris. */
function outside({ x0, x1, z0, z1 }: Zone, x: number, z: number): number {
  const dx = Math.max(x0 - x, x - x1), dz = Math.max(z0 - z, z - z1);
  return dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz);
}

export interface Body { x: number; z: number; vx: number; vz: number }

/** Écarte le corps des murs, et ne lui retire que la vitesse qui poussait dedans : il glisse le long, sans jamais coller. */
export function slide(body: Body, radius: number, gateOpen: boolean): void {
  const h = 0.02;
  for (let i = 0; i < 4; i++) {
    const missing = radius - room(body.x, body.z, gateOpen);
    if (missing <= 0) return;
    let nx = room(body.x + h, body.z, gateOpen) - room(body.x - h, body.z, gateOpen);
    let nz = room(body.x, body.z + h, gateOpen) - room(body.x, body.z - h, gateOpen);
    const length = Math.hypot(nx, nz);
    if (length < 1e-6) return;
    nx /= length; nz /= length;
    body.x += nx * missing; body.z += nz * missing;
    const into = body.vx * nx + body.vz * nz;
    if (into >= 0) continue;
    body.vx -= nx * into; body.vz -= nz * into;
    // Pile en face d'un arbre ou d'un étal, rien ne le pousse d'un côté plutôt que de l'autre : on choisit pour lui.
    if (Math.hypot(body.vx, body.vz) < -into * 0.3 && obstacle(body.x, body.z) < radius + 0.1) {
      const way = body.vz * nx - body.vx * nz > 1e-3 ? -1 : 1;
      body.vx -= nz * into * 0.5 * way; body.vz += nx * into * 0.5 * way;
      body.x += nz * missing * way; body.z -= nx * missing * way;
    }
  }
}

const bank = (x: number) => (x < CANAL.x0 ? -1 : x > CANAL.x1 ? 1 : 0);
/** Par où aller pour rejoindre un point : droit devant, ou par un pont si l'eau du canal les sépare. */
export function route(x: number, z: number, tx: number, tz: number, out: { x: number; z: number }): void {
  out.x = tx; out.z = tz;
  if (x < 14 || z < CANAL.z0 || tx < 14 || tz < CANAL.z0) return;
  const here = bank(x), there = bank(tx);
  if (here === there) return;
  let best = Infinity, over = 0;
  for (const { z0, z1 } of BRIDGES) {
    const middle = (z0 + z1) / 2, way = Math.abs(z - middle) + Math.abs(tz - middle);
    if (way < best) { best = way; over = middle; }
  }
  const lined = Math.abs(z - over) < 0.6;
  if (lined && there === 0) return;
  out.x = lined ? (there < 0 ? SPAN.x0 : SPAN.x1) : here < 0 ? SPAN.x0 : SPAN.x1;
  out.z = over;
}
