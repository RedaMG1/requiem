import { clamp, lerp, type P2, smooth, wobble } from '../prologue/house/shape';

/**
 * La forme de la vallée, en mètres. Tout la suit : le sol qu'on voit, celui où l'on marche, et les bords du chemin.
 * Le nord est vers -z, comme en ville : on descend de la maison (z = 332) à la jetée (z = 47).
 */

/** Où se pose la maison du prologue : l'origine de son plan, dans le monde. */
export const HOME = { x: 13.4, y: 26, z: 332.5 } as const;
/** Portillon du jardin. */
export const GATE = { x: HOME.x + 2.6, z: HOME.z - 20.5 } as const;

/** Le chemin, du portillon à la jetée. Il descend toujours vers le nord : une seule largeur pour chaque profondeur. */
const WAY: readonly P2[] = [[2.75, 330], [15.7, 321], [16, 312], [14.5, 300], [7, 286], [-4, 272], [-15, 258], [-21, 243], [-18, 228], [-8, 214], [2, 201], [7.5, 190], [11, 178], [17, 165], [20, 152], [15, 138], [5, 124], [-6, 111], [-13, 98], [-12, 85], [-6, 72], [-1.5, 60], [0, 50], [0, 40]];
const FROM = 40, TO = 330;

/** Une courbe douce entre des points donnés, lue tous les mètres. */
function table(points: readonly P2[], key: 0 | 1): Float32Array {
  const sorted = [...points].sort((a, b) => a[1] - b[1]);
  return Float32Array.from({ length: TO - FROM + 1 }, (_, i) => {
    const z = FROM + i;
    let k = sorted.findIndex(p => p[1] > z) - 1;
    if (k < 0) k = sorted.length - 2;
    const at = (n: number) => sorted[clamp(n, 0, sorted.length - 1)]!;
    const [p0, p1, p2, p3] = [at(k - 1), at(k), at(k + 1), at(k + 2)], t = clamp((z - p1[1]) / (p2[1] - p1[1]));
    const m1 = ((p2[key] - p0[key]) / (p2[1] - p0[1] || 1)) * (p2[1] - p1[1]), m2 = ((p3[key] - p1[key]) / (p3[1] - p1[1] || 1)) * (p2[1] - p1[1]);
    return (2 * t ** 3 - 3 * t ** 2 + 1) * p1[key] + (t ** 3 - 2 * t ** 2 + t) * m1 + (-2 * t ** 3 + 3 * t ** 2) * p2[key] + (t ** 3 - t ** 2) * m2;
  });
}
const X = table(WAY, 0);
const read = (list: Float32Array, z: number) => {
  const t = clamp(z - FROM, 0, TO - FROM), i = Math.min(list.length - 2, Math.floor(t));
  return lerp(list[i]!, list[i + 1]!, t - i);
};
/** Milieu du chemin à cette profondeur. */
export const wayX = (z: number) => read(X, z);
/** Direction du chemin : de combien il se décale par mètre. */
const wayLean = (z: number) => wayX(z + 1) - wayX(z - 1);
/** Distance au milieu du chemin, négative à l'ouest. */
export const offWay = (x: number, z: number) => (x - wayX(z)) / Math.hypot(1, wayLean(z) * 0.5);

/** Longueur marchée depuis le portillon, à chaque mètre. */
const WALKED = (() => {
  const out = new Float32Array(TO - FROM + 1);
  for (let i = out.length - 2; i >= 0; i--) out[i] = out[i + 1]! + Math.hypot(1, X[i + 1]! - X[i]!);
  return out;
})();
const START = read(WALKED, GATE.z), END = read(WALKED, 47);
/** Longueur du chemin, en mètres. */
export const WAY_LENGTH = END - START;
/** Où l'on en est du voyage : 0 au portillon, 1 à la jetée. */
export const progressAt = (z: number) => clamp((read(WALKED, z) - START) / WAY_LENGTH);

/** Hauteur du fond de la vallée, du lac à la maison. */
const FLOOR: readonly P2[] = [[-3.2, 40], [-1.7, 45], [0.05, 49], [0.3, 56], [0.7, 66], [1.6, 80], [3.2, 96], [5, 112], [6.4, 130], [7.3, 150], [7.9, 170], [8.3, 184], [9, 196], [11.4, 208], [14.6, 224], [18.2, 242], [22, 260], [24.6, 277], [25.6, 292], [26, 308], [26, 330]];
const H = table(FLOOR, 0);

/** Le ruisseau : sa ligne, d'est en ouest. */
export const brookZ = (x: number) => 190.5 + Math.sin(x * 0.055 + 0.6) * 5.5 - x * 0.05;
export const BROOK = { half: 2.1, drop: 2.5 } as const;
/** Le pont, là où le chemin passe l'eau. */
export const BRIDGE = (() => {
  let z = 190;
  for (let i = 0; i < 20; i++) z = brookZ(wayX(z));
  return { x: wayX(z), z, half: 1.75, reach: 6.4, turn: Math.atan(wayLean(z) * 0.5) } as const;
})();
/** Hauteur du tablier : il monte un peu au milieu. */
const DECK = read(H, BRIDGE.z) + 0.5;

/** Le promontoire : une avancée d'herbe à l'ouest du chemin, d'où l'on voit tout. */
export const LOOKOUT = { x: -21.5, z: 268, r: 5.4 } as const;
/** Le détour : trois tertres sous un arbre, derrière la haie, à l'est. */
export const TOMBS = { x: 30, z: 224, r: 6 } as const;

/** Les maisons vidées du hameau : même toit arraché que chez lui. `turn` : la porte regarde le chemin. */
export const HAMLET = [
  { x: 6.2, z: 160.5, turn: -1.42 },
  { x: 33.4, z: 146, turn: 1.95 },
] as const;
/** Ce qui traîne dans le hameau, et qu'on contourne. */
export const WELL = { x: 9.4, z: 142.5 } as const, CART = { x: 26.4, z: 153.5 } as const, CHAIR = { x: 13.1, z: 157.6 } as const;
/** Le grand chêne mort, au bord du chemin. */
export const OAK = { x: 11.8, z: 119.5 } as const;

/** La grève où l'on se bat : plate, assez large pour deux. */
export const STRAND = { x: -9, z: 78, r: 8.5 } as const;

/** Relief sans le chemin ni le ruisseau : pentes, bosses. */
function wild(x: number, z: number): number {
  const base = read(H, z), axis = wayX(clamp(z, 60, 300)), away = Math.abs(x - axis * 0.6), upper = smooth(262, 300, z), shore = smooth(45, 96, z);
  // En haut, la maison est sur une crête : les côtés tombent. Plus bas, ils remontent et tiennent le regard dans la vallée.
  const rise = smooth(9, 74, away) * (13 + wobble(x * 0.016, 2, z * 0.016) * 6) * shore * (1 - upper) - (Math.max(0, away - 15) ** 1.35 * 0.045) * upper;
  const bump = wobble(x * 0.085, 1, z * 0.085) * 0.85 * smooth(4, 16, away) + wobble(x * 0.33, 4, z * 0.33) * 0.16;
  return base + rise + bump * shore;
}

/** Hauteur du sol naturel : ce que montre le terrain. */
export function landAt(x: number, z: number): number {
  let y = wild(x, z);
  // Autour de la maison, le sol du prologue. Il est plat où l'on a joué.
  const yard = 1 - smooth(20, 34, Math.hypot(x - HOME.x, (z - (HOME.z - 8)) * 0.9));
  if (yard > 0) y = lerp(y, HOME.y - 0.03 + wobble(x * 0.35, 1, z * 0.35) * 0.12, yard);
  for (const { x: cx, z: cz, r } of [LOOKOUT, TOMBS]) {
    const near = 1 - smooth(r * 0.75, r * 2, Math.hypot(x - cx, z - cz));
    if (near > 0) y = lerp(y, wild(cx, cz) + (cx < 0 ? 1.1 : 0.4) + wobble(x * 0.4, 1, z * 0.4) * 0.07, near);
  }
  for (const { x: cx, z: cz } of HAMLET) {
    const near = 1 - smooth(6.6, 12, Math.hypot(x - cx, z - cz));
    if (near > 0) y = lerp(y, read(H, cz) + 0.25, near);
  }
  const strand = 1 - smooth(STRAND.r, STRAND.r + 7, Math.hypot(x - STRAND.x, z - STRAND.z));
  // Les pas ont creusé le chemin.
  const d = Math.abs(offWay(x, z)), path = 1 - smooth(1.2, 4.2, d);
  if (path > 0) y = lerp(y, read(H, z) - 0.09 + Math.min(1, d) * 0.05, path * (1 - yard * 0.5));
  if (strand > 0) y = lerp(y, read(H, STRAND.z) + wobble(x * 0.5, 2, z * 0.5) * 0.05, strand);
  const bank = Math.abs(z - brookZ(x)) + wobble(x * 0.5, 7, z * 0.2) * 0.45;
  if (bank < 9) y -= (1 - smooth(BROOK.half * 0.4, BROOK.half + 2.6 + Math.max(0, y - DECK) * 0.4, bank)) * (BROOK.drop + Math.max(0, y - DECK));
  return y;
}

/** Niveau de l'eau du ruisseau : il descend vers l'ouest. */
export const brookY = (x: number) => DECK - 1.75 + (x - BRIDGE.x) * 0.012;

/** Hauteur où l'on marche : le sol, ou le pont. */
export function walkAt(x: number, z: number): number {
  const ground = landAt(x, z), { along, side } = onBridge(x, z);
  if (Math.abs(side) > BRIDGE.half + 0.35 || Math.abs(along) > BRIDGE.reach) return ground;
  return Math.max(ground, deckAt(along));
}
/** Un point dans le repère du pont. */
export function onBridge(x: number, z: number): { along: number; side: number } {
  const c = Math.cos(BRIDGE.turn), s = Math.sin(BRIDGE.turn), dx = x - BRIDGE.x, dz = z - BRIDGE.z;
  return { along: dz * c + dx * s, side: dx * c - dz * s };
}
/** Le tablier part du sol d'une rive, bombe au milieu, et finit au sol de l'autre. */
export const deckAt = (along: number) => {
  const c = Math.cos(BRIDGE.turn), shore = (side: 1 | -1) => read(H, BRIDGE.z + side * BRIDGE.reach * c) - 0.06, t = along / BRIDGE.reach;
  return lerp(shore(-1), shore(1), (t + 1) / 2) + 0.95 * (1 - t * t);
};

/** Part d'herbe : la terre reste nue où l'on passe. */
export function grassAt(x: number, z: number): number {
  const d = Math.abs(offWay(x, z)), way = 1 - smooth(0.95, 2.0, d + wobble(x * 0.7, 3, z * 0.7) * 0.35);
  // Le sentier du détour, à peine marqué.
  const trail = 0.62 * (1 - smooth(0.25, 0.8, trailAt(x, z)));
  const sand = 1 - smooth(50, 60, z + wobble(x * 0.2, 1, z * 0.3) * 4), bank = 1 - smooth(1.6, 3.2, Math.abs(z - brookZ(x)));
  const ridge = 1 - 0.28 * (1 - smooth(0.25, 0.5, d)) * smooth(0.5, 0.7, way);
  return clamp(1 - Math.max(way * ridge, trail, sand, bank) + wobble(x * 0.8, 3, z * 0.8) * 0.25);
}

/** Le sentier : il quitte le chemin après le tournant, passe derrière la haie et rejoint les tertres. */
export const TRAIL: readonly P2[] = [[-13, 221], [-3, 226], [8, 230], [19, 229], [27, 225.5]];
export function trailAt(x: number, z: number): number {
  let best = Infinity;
  for (let i = 1; i < TRAIL.length; i++) best = Math.min(best, toSegment(x, z, TRAIL[i - 1]!, TRAIL[i]!));
  return best;
}
function toSegment(x: number, z: number, [ax, az]: P2, [bx, bz]: P2): number {
  const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}

/** Jusqu'où l'on peut s'écarter du chemin, de chaque côté : large où il y a à voir, serré sur le pont. */
export function verge(z: number, side: -1 | 1): number {
  const bridge = smooth(3, 11, Math.abs(z - BRIDGE.z)), gate = smooth(0, 8, GATE.z - z), jetty = smooth(47, 58, z);
  const wide = side < 0 ? 4.6 + 2.4 * smooth(150, 130, z) : 4.4 + 2.2 * smooth(170, 150, z) * smooth(120, 140, z);
  return lerp(1.5, wide, Math.min(bridge, gate, jetty));
}
