import { candle } from '../../prologue/house/furniture';
import { leaf, prop } from '../../prologue/house/atlas';
import { clamp, lerp, type P3, type Shape, smooth, within, wobble } from '../../prologue/house/shape';
import { rock } from '../../prologue/house/walls';
import { boulder, bush, dryWall, rail, tree, tuft } from '../flora';
import type { Kit } from '../kit';
import { BRIDGE, brookY, brookZ, CART, CHAIR, deckAt, GATE, grassAt, HAMLET, HOME, landAt, LOOKOUT, OAK, offWay, onBridge, TOMBS, verge, wayX, WELL } from '../land';
import { ruinedHouse } from '../ruin';

/** Largeur du sol détaillé, de part et d'autre. Au-delà, le lointain prend le relais. */
export const DETAIL = 64;
/** Tranches de décor : une trentaine de mètres. */
const SLICE = 32;
/** Le terrain de deux zones se recouvre un peu : pas de fente à la jointure. */
const SEAM = 0.6;

/** Le sol d'une zone, plus serré près du chemin. */
function ground(kit: Kit, z0: number, z1: number): void {
  const nu = 44, nv = Math.round((z0 - z1) / 1.7), reach = (t: number) => Math.sign(t - 0.5) * (Math.abs(t * 2 - 1) ** 2.1 * (DETAIL - 10) + Math.abs(t * 2 - 1) * 10);
  kit.on('ground', '', { casts: false }).patch(nu, nv, (u, v) => {
    const z = lerp(z0 + SEAM, z1 - SEAM, v), x = wayX(z) * (1 - Math.abs(u * 2 - 1)) + reach(u);
    return [x, landAt(x, z), z];
  }, (_, __, [x, , z]) => [x / 4 + wobble(x * 0.07, 1, z * 0.07) * 0.6, z / 4 + wobble(x * 0.07, 5, z * 0.07) * 0.6], (_, __, [x, , z]) => {
    const g = grassAt(x, z), dry = 0.5 + wobble(x * 0.13, 7, z * 0.13) * 0.55, wet = 1 - smooth(48, 56, z), soaked = Math.max(wet, 1 - smooth(1.4, 3, Math.abs(z - brookZ(x))));
    const soil: P3 = [1.02, 0.95, 0.86], turf: P3 = [lerp(0.5, 0.9, dry), lerp(0.76, 0.93, dry), lerp(0.36, 0.48, dry)], way = Math.abs(offWay(x, z));
    // Les ornières de la charrette : deux lignes plus sombres.
    const rut = 1 - 0.2 * Math.exp(-(((way - 0.62) / 0.17) ** 2)), k = (0.86 + wobble(x * 0.5, 9, z * 0.5) * 0.14 + wobble(x * 0.05, 3, z * 0.05) * 0.12) * rut * (1 - soaked * 0.45);
    return { tint: [lerp(soil[0], turf[0], g) * k, lerp(soil[1], turf[1], g) * k, lerp(soil[2], turf[2], g) * k] };
  });
}

const straw = (shape: Shape, x: number, z: number): P3 => {
  const dry = clamp(0.5 + wobble(x * 0.13, 7, z * 0.13) * 0.55 + shape.random(-0.25, 0.3));
  return [lerp(0.66, 1.08, dry), lerp(0.86, 0.95, dry), lerp(0.58, 0.68, dry)];
};

/**
 * L'herbe : rase sur les bas-côtés, haute là où l'on ne va pas. C'est elle qui dit où passer, sans mur.
 * Découpée en tranches : ce qui est dans le dos ne se dessine pas.
 */
function* meadow(kit: Kit, z0: number, z1: number, count: number, blocked: (x: number, z: number) => boolean = () => false): Generator<void> {
  const slices = Math.round((z0 - z1) / 24);
  for (let i = 0; i < count; i++) {
    if (i % 260 === 0) yield;
    const t = (i + 0.5) / count, slice = Math.min(slices - 1, Math.floor(t * slices)), shape = kit.on('foliage', `grass${slice}`, { casts: false });
    const z = lerp(z0, z1, t) + shape.random(-0.4, 0.4), side = shape.random() < 0.5 ? -1 : 1, edge = verge(z, side), far = shape.random() ** 2.2, d = 0.5 + shape.random() * 0.7 + far * 38, x = wayX(z) + side * d;
    const g = grassAt(x, z);
    if (d < 1.15 || shape.random() > g * 1.25 - 0.2 || blocked(x, z)) continue;
    const tall = smooth(edge - 1.4, edge + 1.6, d), clump = clamp(0.5 + wobble(x * 0.3, 2, z * 0.3)), pick = shape.random(), size = 1 + far * 0.9;
    const h = lerp(shape.random(0.07, 0.17), shape.random(0.26, 0.5) * (0.65 + 0.6 * clump), tall) * size, w = lerp(shape.random(0.26, 0.5), shape.random(0.42, 0.78), tall) * size;
    const kind = tall > 0.5 ? (pick < 0.2 * clump * 2 ? 'weeds' : 'grassTall') : pick < 0.07 ? 'fern' : 'grassShort';
    tuft(shape, x, landAt(x, z), z, h, w, kind, straw(shape, x, z));
  }
}

/** Cailloux du chemin et de ses bords. */
function pebbles(kit: Kit, z0: number, z1: number, count: number): void {
  const shape = kit.on('wall', '', {});
  for (let i = 0; i < count; i++) {
    const z = shape.random(z1, z0), side = shape.random() < 0.5 ? -1 : 1, d = shape.random() < 0.7 ? shape.random(0.9, 1.9) : shape.random(0, 1), x = wayX(z) + side * d, s = shape.random(0.07, 0.2) * (d > 1.1 ? 1.35 : 0.7), t = shape.random(0.7, 1.05);
    if (Math.abs(onBridge(x, z).along) < BRIDGE.reach + 0.5) continue;
    rock(shape, [x, landAt(x, z) + s * 0.08, z], [s * 1.4, s * 0.6, s], shape.random(0, 3.1), [t, t, t * 0.95], 0, shape.random(-0.2, 0.2), 0.4);
  }
}

/** Nappes de brume couchées dans les creux. */
function mist(kit: Kit, spots: readonly (readonly [x: number, z: number, y: number, size: number])[]): void {
  const shape = kit.on('mist', '', { casts: false, fight: 'never' });
  for (const [x, z, up, size] of spots) {
    const seed = shape.random(), y = landAt(x, z) + up, ids = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([i, j]) => shape.point([x, y, z], [i, j, seed * 2 - 1], (i + 1) / 2, (j + 1) / 2, { tint: size / 10 })) as [number, number, number, number];
    shape.quad(...ids);
  }
}

/** Une bougie que plus personne n'allumera : la cire coulée, la mèche noire. */
function dead(kit: Kit, [x, y, z]: P3, size: number): void {
  candle(kit.on('props'), [x, y, z], 0.2 * size, 0.045 * size, 0, false, [0.92, 0.88, 0.82]);
}

/** Un siège de paysan, là où on ne l'attend pas. */
function chair(kit: Kit, x: number, z: number, turn: number): void {
  const wood = kit.on('wood'), c = Math.cos(turn), s = Math.sin(turn), y0 = landAt(x, z), at = (lx: number, ly: number, lz: number): P3 => [x + lx * c + lz * s, y0 + ly, z - lx * s + lz * c];
  for (let i = 0; i < 3; i++) wood.beam(at(-0.29, 0.62, -0.2 + i * 0.2), at(0.29, 0.62, -0.2 + i * 0.2), 0.19, 0.06, { tint: 0.85 });
  for (const k of [-1, 1]) { wood.beam(at(k * 0.27, -0.05, 0.27), at(k * 0.24, 0.6, 0.24), 0.07, 0.07, { tint: 0.75 }); wood.beam(at(k * 0.27, -0.05, -0.3), at(k * 0.24, 1.5, -0.4), 0.07, 0.07, { tint: 0.75 }); }
  for (const y of [1.0, 1.36]) wood.beam(at(-0.24, y, -0.37), at(0.24, y, -0.37), 0.035, 0.13, { tint: 0.8 });
}

// --- Le haut : la sortie du jardin, le verger, le promontoire, et le détour ---
export function* orchard(kit: Kit): Generator<void, void> {
  kit.depth = SLICE;
  ground(kit, 372, 222);
  yield;
  const front = GATE.z, half = 1.15, wood = kit.on('wood');
  yield* ruinedHouse(kit, 'home', { x: HOME.x, y: HOME.y, z: HOME.z, turn: 0 });
  // La clôture du jardin. Le portillon, qu'il a refermé derrière lui.
  const west = HOME.x - 13.5, east = HOME.x + 13.5;
  rail(wood, [[west, front + 17], [west, front], [GATE.x - half, front]], landAt);
  rail(wood, [[GATE.x + half, front], [east, front], [east, front + 17]], landAt);
  const y = landAt(GATE.x, front);
  for (const h of [0.35, 1.05]) wood.beam([GATE.x - half + 0.1, y + h, front], [GATE.x + half - 0.1, y + h - 0.04, front], 0.05, 0.12, { rough: 0.012, tint: 0.95 });
  for (let i = 0; i < 5; i++) { const x = GATE.x - half + 0.2 + i * 0.47; wood.beam([x, y + 0.14, front], [x, y + 1.25, front], 0.1, 0.05, { rough: 0.01, parts: 1, tint: wood.random(0.8, 1.05), up: [1, 0, 0] }); }
  yield;
  // Le pommier de la cour, puis les vieux arbres du verger, de moins en moins nombreux.
  tree(kit, '', [HOME.x - 7.1, landAt(HOME.x - 7.1, HOME.z - 14.6), HOME.z - 14.6], { trunk: 2.3, girth: 0.27, leaves: 2.4, leafSize: 0.52, autumn: 0.35 });
  yield;
  for (const [x, z, k, autumn] of [[-1, 300, 1, 0.45], [27, 296, 1.1, 0.6], [23, 282, 0.95, 0.35], [31, 268, 1.05, 0.7], [14.5, 266, 0.9, 0.5]] as const) {
    tree(kit, '', [x, landAt(x, z), z], { trunk: 2.1 * k, girth: 0.25 * k, leaves: 1.7, leafSize: 0.62, autumn, lean: [wobble(x, 1, z) * 0.4, 0.12] });
    yield;
  }
  // Pommes tombées, que personne n'a ramassées.
  const props = kit.on('props');
  for (let i = 0; i < 26; i++) { const [cx, cz] = i % 2 ? [-1, 300] : [23, 282], a = props.random(0, 6.28), r = props.random(0.7, 2.9), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, s = 0.07; props.lathe([x, landAt(x, z) + 0.05, z], [[0, -s * 0.85], [s * 0.95, -s * 0.35], [s * 0.85, s * 0.55], [0, s * 0.62]], 6, { tint: [props.random(0.7, 1.05), props.random(0.6, 1), 0.75] }, prop('apple')); }

  // Le promontoire : un banc fait d'une dalle, face à la vallée. On n'y va que si l'on veut voir.
  const { x: lx, z: lz } = LOOKOUT;
  boulder(kit, lx - 2.6, lz - 4.6, landAt, [1.5, 0.85, 1.1], 0.4);
  boulder(kit, lx + 1.9, lz - 5.4, landAt, [0.95, 0.5, 0.75], 1.4);
  boulder(kit, lx - 5.2, lz - 1.2, landAt, [1.1, 1.2, 0.9], 2.2);
  const seat = kit.on('wall');
  for (const k of [-0.75, 0.75]) rock(seat, [lx + k, landAt(lx, lz) + 0.2, lz + 0.4], [0.42, 0.5, 0.5], 0.05, 0.85, 0, 0, 0.12);
  rock(seat, [lx, landAt(lx, lz) + 0.5, lz + 0.4], [2.1, 0.17, 0.62], 0.05, 0.98, 0, 0.02, 0.07);
  tree(kit, '', [lx - 5.6, landAt(lx - 5.6, lz + 4.5), lz + 4.5], { trunk: 3.1, girth: 0.33, leaves: 1.2, leafSize: 0.7, autumn: 0.75, lean: [0.28, -0.2] });
  yield;

  // Murets : ils tiennent les virages. Le regard les suit, et eux suivent le chemin.
  dryWall(kit, [[-10.5, 281], [-19, 274.5]], landAt, 0.85, 0.5);
  dryWall(kit, [[3.5, 277.5], [-5, 264], [-10.5, 253]], landAt, 0.95, 0.35);
  dryWall(kit, [[-28.5, 253], [-29.5, 240], [-26, 228], [-19.5, 219]], landAt, 1.0, 0.3);
  yield;
  // La haie qui cache le détour. Le sentier part par le trou.
  for (let i = 0; i < 11; i++) { const t = i / 10, x = lerp(-13.5, 12, t), z = lerp(231.5, 236, t) + wobble(i, 1, 2); if (i !== 2) bush(kit, '', x, z, landAt, 1.35, 1.7, 0.45, 15); }
  for (let i = 0; i < 8; i++) { const t = i / 7, x = lerp(-3.5, 23, t), z = lerp(219.5, 221, t) + wobble(i, 4, 2) * 1.3; bush(kit, '', x, z, landAt, 1.3, 1.55, 0.6, 14); }
  for (const [x, z] of [[27, 309], [31, 303], [-9, 296], [-13, 290], [36, 284], [3, 262]] as const) bush(kit, '', x, z, landAt, 1.5, 1.5, 0.5, 16);
  yield;

  // Le détour : trois tertres sous un arbre d'or, tournés vers la ville. Une bougie devant chacun.
  const { x: tx, z: tz } = TOMBS, soil = kit.on('ground', '', { casts: false });
  [-1, 0, 1].forEach(k => {
    const cz = tz + k * 2.5, cx = tx + 1.6, long = k === 0 ? 1.35 : k < 0 ? 1.15 : 0.72, wide = long * 0.52;
    soil.patch(8, 12, (u, v) => { const a = (u * 2 - 1) * long, b = (1 - v * 2) * wide, edge = Math.max(0, 1 - Math.max(Math.abs(u * 2 - 1) ** 3, Math.abs(v * 2 - 1) ** 2.4)); return [cx + a, landAt(cx + a, cz + b) - 0.05 + edge ** 0.6 * 0.32 + wobble(a * 4, k, b * 5) * 0.05, cz + b]; }, (u, v) => [u * 0.7, v * 0.4], (_, __, [x, , z]) => { const moss = 0.5 + wobble(x * 2, 1, z * 2) * 0.4; return { tint: [lerp(0.62, 0.42, moss), lerp(0.55, 0.52, moss), lerp(0.47, 0.3, moss)] }; });
    const stone = kit.on('props'), sx = cx + long + 0.28, sy = landAt(sx, cz), tall = k === 1 ? 0.6 : 0.98, w = k === 1 ? 0.3 : 0.4, tilt = k * 0.07;
    const face = (d: number) => (u: number, v: number): P3 => { const s = (u * 2 - 1) * w * (1 - 0.16 * v ** 3), round = 1 - 0.14 * Math.abs(u * 2 - 1) ** 2.2; return [sx + d * (0.1 - 0.02 * v) + v * tilt + wobble(u * 4, v * 4, d + k) * 0.02, sy - 0.12 + v * tall * round, cz - s * d]; };
    const region = prop('stone');
    for (const d of [-1, 1]) stone.patch(6, 6, face(d), (u, v) => within(region, u, v), (_, v) => ({ tint: 0.55 + 0.45 * smooth(0, 0.4, v) }));
    for (const e of [0, 1]) stone.patch(6, 1, (t, v) => face(v === e ? 1 : -1)(v === e ? e : 1 - e, t), (u, v) => within(region, u, v * 0.2), { tint: 0.8 });
    stone.patch(6, 1, (t, v) => face(v ? -1 : 1)(v ? 1 - t : t, 1), (u, v) => within(region, u, v * 0.2), { tint: 0.95 });
    kit.wick(cx - long - 0.25, landAt(cx - long - 0.25, cz), cz, 'path', 1.05);
  });
  tree(kit, '', [tx + 4.4, landAt(tx + 4.4, tz + 3.4), tz + 3.4], { trunk: 2.7, girth: 0.34, leaves: 2.6, leafSize: 0.7, autumn: 1, lean: [-0.25, -0.12] });
  dryWall(kit, [[tx - 1, tz - 5.6], [tx + 6.6, tz - 4.6], [tx + 7.6, tz + 5]], landAt, 0.7, 0.4);
  yield;

  pebbles(kit, 306, 224, 120);
  const inYard = (x: number, z: number) => z > front + 0.4 && Math.hypot(x - HOME.x, z - HOME.z) < 9 || (z > front - 0.5 && z < front + 0.7 && Math.abs(x - GATE.x) < 1.3) || Math.hypot(x - tx, z - tz) < 3.4 && x > tx - 1;
  yield* meadow(kit, 324, 222, 5600, inYard);
  // Autour des tertres, l'herbe a repoussé.
  const wild = kit.on('foliage', 'grass3', { casts: false });
  for (let i = 0; i < 420; i++) { const a = wild.random(0, 6.28), r = 3.2 + wild.random() ** 0.8 * 13, x = tx + Math.cos(a) * r, z = tz + Math.sin(a) * r; if (r < 5 && x < tx) continue; const h = wild.random(0.12, 0.3) * (r > 5.5 ? 1.5 : 0.8); tuft(wild, x, landAt(x, z), z, h, h * 1.5, wild.random() < 0.2 ? 'weeds' : r > 5.5 ? 'grassTall' : 'grassShort', straw(wild, x, z)); }
  // Au pied de la clôture, l'herbe n'a pas été coupée.
  const g = kit.on('foliage', 'grass0', { casts: false });
  for (let i = 0; i < 210; i++) { const x = g.random(west, east), z = front + g.random(-0.7, 0.6); if (Math.abs(x - GATE.x) > 1.5) tuft(g, x, landAt(x, z), z, g.random(0.2, 0.42), g.random(0.34, 0.6), g.random() < 0.25 ? 'weeds' : 'grassTall', straw(g, x, z)); }
  mist(kit, [[-34, 246, 0.7, 7], [42, 250, 0.9, 8], [-30, 226, 0.8, 7], [6, 240, 0.6, 5], [30, 238, 0.6, 5], [-12, 208, 0.7, 6], [14, 210, 0.8, 7], [48, 300, 0.6, 7], [-22, 306, 0.6, 7]]);
}

// --- Le creux : le ruisseau, le pont, et le hameau vidé ---
export function* hollow(kit: Kit): Generator<void, void> {
  kit.depth = SLICE;
  ground(kit, 222, 128);
  yield;
  brook(kit);
  bridge(kit);
  yield;
  // Saules au bord de l'eau : ils se penchent dessus, et cadrent le pont.
  for (const [x, z, lean] of [[-1.5, 195.5, 0.35], [17.5, 193, -0.4], [-13, 189, 0.3], [28, 183.5, -0.2]] as const) {
    tree(kit, '', [x, landAt(x, z), z], { trunk: 1.9, girth: 0.42, leaves: 1.7, leafSize: 0.62, autumn: 0.25, lean: [lean, wobble(x, 2, z) * 0.3], rise: [0.7, 1.4], weeping: 0.75 });
    yield;
  }
  const reeds = kit.on('foliage', 'grass0', { casts: false });
  for (let i = 0; i < 300; i++) { const x = BRIDGE.x + reeds.random(-34, 34), z = brookZ(x) + (reeds.random() < 0.5 ? -1 : 1) * reeds.random(1.2, 2.7); if (Math.abs(onBridge(x, z).side) < 2.4) continue; const h = reeds.random(0.32, 0.68); tuft(reeds, x, landAt(x, z), z, h, h * 0.8, reeds.random() < 0.35 ? 'weeds' : 'grassTall', [reeds.random(0.7, 1.2), reeds.random(0.9, 1.1), 0.7], 0.45); }
  yield;

  // Le hameau. Deux toits arrachés, du même côté, par la même main.
  yield* hamlet(kit);

  // Le chêne mort garde la descente vers le lac.
  tree(kit, '', [OAK.x, landAt(OAK.x, OAK.z), OAK.z], { trunk: 3.6, girth: 0.78, leaves: 0, tint: 0.5, lean: [-0.2, -0.05], rise: [0.25, 0.9] });
  yield;
  dryWall(kit, [[-3.5, 183.5], [-1.5, 172.5], [4.5, 167.8]], landAt, 0.95, 0.35);
  dryWall(kit, [[25.5, 178], [27, 165], [28.6, 157]], landAt, 1.0, 0.25);
  dryWall(kit, [[8.5, 146.5], [5, 137], [-3, 127]], landAt, 0.95, 0.45);
  yield;
  rail(kit.on('wood'), [[27, 137.5], [21, 130], [15.5, 125.5]], landAt, { gaps: 0.4 });
  for (const [x, z, r] of [[-16, 212, 1.7], [-22, 206, 1.9], [13.5, 207, 1.6], [19, 203, 1.8], [-9, 178, 1.5], [36, 170, 1.8], [-7, 150, 1.7], [-10, 142, 1.9], [31, 130, 1.7], [-12, 131, 1.6]] as const) bush(kit, '', x, z, landAt, r, r, 0.62, 17);
  yield;
  // Des arbres nus sur les pentes : la saison avance avec le jour.
  for (const [x, z, k] of [[-20, 168, 1.1], [42, 188, 1.2], [44, 160, 1], [-24, 140, 1.15], [40, 128, 1.1]] as const) { tree(kit, '', [x, landAt(x, z), z], { trunk: 3.3 * k, girth: 0.32 * k, leaves: 1.3, leafSize: 0.85, autumn: 0.95, tint: 0.55, depth: 2 }); yield; }
  pebbles(kit, 220, 130, 130);
  const inside = (x: number, z: number) => HAMLET.some(h => Math.hypot(x - h.x, z - h.z) < 5.8) || (Math.abs(onBridge(x, z).side) < 2.2 && Math.abs(onBridge(x, z).along) < 6) || Math.abs(z - brookZ(x)) < 1.7;
  yield* meadow(kit, 222, 128, 4300, inside);
  mist(kit, [[-24, 191, 0.3, 8], [-9, 190, 0.2, 6], [22, 188, 0.3, 7], [38, 188, 0.4, 8], [-30, 170, 0.8, 8], [46, 150, 0.8, 9], [-6, 168, 0.6, 5], [-18, 134, 0.7, 7], [30, 160, 0.5, 5], [6, 202, 0.5, 5], [36, 118, 0.7, 8]]);
}

function brook(kit: Kit): void {
  const water = kit.on('brook', '', { casts: false, fight: 'never' }), left = -62, right = 64;
  water.patch(64, 2, (u, v) => { const x = lerp(left, right, u), z = brookZ(x) + (1 - v * 2) * 2.5; return [x, brookY(x), z]; }, (u, v) => [u * 30, v]);
  const stones = kit.on('props');
  for (let i = 0; i < 34; i++) { const x = stones.random(-20, 36), z = brookZ(x) + stones.random(-2.1, 2.1), s = stones.random(0.16, 0.5); boulder(kit, x, z, () => brookY(x) - 0.12, [s, s * stones.random(0.5, 0.9), s * 0.8], stones.random(0, 3)); }
}

/** Le pont : deux culées, une arche basse de pierre, des parapets usés par les mains. */
function bridge(kit: Kit): void {
  const { x, z, half, reach, turn } = BRIDGE, c = Math.cos(turn), s = Math.sin(turn), at = (side: number, y: number, along: number): P3 => [x + side * c + along * s, y, z - side * s + along * c];
  const stone = kit.on('wall'), out = half + 0.32, water = brookY(x) - 0.5, spring = 2.35, crown = deckAt(0) - 0.42;
  const under = (along: number) => (Math.abs(along) >= spring ? water : water + (crown - water) * Math.sqrt(1 - (along / spring) ** 2));
  const parapet = (along: number) => deckAt(along) + 0.72 + wobble(along * 1.4, 2, 5) * 0.07;
  const shade = (y: number, along: number) => { const k = (0.55 + 0.45 * smooth(water, water + 1.6, y)) * (0.92 + wobble(along, y, 3) * 0.1), moss = Math.max(0, 0.32 * (1 - smooth(water + 0.3, water + 1.5, y)) + wobble(along * 1.3, y * 1.3, 1) * 0.16); return [k * (1 - moss), k * (1 - moss * 0.3), k * (1 - moss)] as P3; };
  const bands = 3;
  for (const side of [-1, 1]) {
    // Tympans : l'assise suit l'arche, par bandes d'une hauteur d'image.
    for (let b = 0; b < bands; b++) stone.patch(20, 2, (u, v) => {
      const along = lerp(-reach, reach, side > 0 ? 1 - u : u), low = under(along), high = parapet(along), t = (b + v) / bands;
      return at(side * (out + wobble(along * 1.7, t * 3, side) * 0.045), lerp(low, high, t), along);
    }, (u, v) => [(u * 12) / 5 + b * 0.31, v * 0.236], (_, __, p) => ({ tint: shade(p[1], p[2]) }));
    // Dedans du parapet, et son chaperon.
    stone.patch(12, 1, (u, v) => { const along = lerp(-reach, reach, side > 0 ? u : 1 - u); return at(side * (half + 0.02), lerp(deckAt(along) - 0.1, parapet(along), v), along); }, (u, v) => [(u * 12) / 5, v * 0.17], (_, v) => ({ tint: 0.6 + 0.35 * v }));
    for (let i = 0; i < 13; i++) { const along = lerp(-reach + 0.3, reach - 0.3, (i + 0.5) / 13), t = stone.random(0.82, 1.04); if (side > 0 && (i === 8 || i === 9)) continue; rock(stone, at(side * (half + 0.17), parapet(along) + 0.05, along), [0.52, 0.17, 0.98 + stone.random(-0.1, 0.05)], turn + stone.random(-0.05, 0.05), [t, t, t * 0.95], 0, stone.random(-0.03, 0.03), 0.09); }
  }
  // L'intrados, sombre et humide.
  stone.patch(14, 2, (u, v) => { const a = lerp(-Math.PI / 2, Math.PI / 2, u), along = Math.sin(a) * spring; return at((v * 2 - 1) * out, water + (crown - water) * Math.cos(a), along); }, (u, v) => [v * 0.8, u * 0.23], { tint: [0.4, 0.42, 0.36] });
  // Le tablier : la terre du chemin passe dessus, les pierres affleurent.
  kit.on('slab', '', { casts: false }).patch(5, 16, (u, v) => { const along = lerp(reach + 0.5, -reach - 0.5, v), side = (u * 2 - 1) * half; return at(side, deckAt(along) + wobble(side * 1.3, along * 1.1, 2) * 0.03, along); }, (u, v) => [u * 0.9, v * 2.9], (u) => ({ tint: 0.95 - 0.35 * Math.abs(u * 2 - 1) ** 3 }));
}

function* hamlet(kit: Kit): Generator<void> {
  for (const [i, { x, z, turn }] of HAMLET.entries()) {
    const y = landAt(x, z) - 0.02, c = Math.cos(turn), s = Math.sin(turn), mirror = i === 1, m = mirror ? -1 : 1, at = (lx: number, ly: number, lz: number): P3 => [x + lx * m * c + lz * s, y + ly, z - lx * m * s + lz * c];
    yield* ruinedHouse(kit, `home${i}`, { x, y, z, turn, mirror, ...(i ? {} : { without: 37 }) }, i ? 0.86 : 0.94);
    // Sur le seuil et les appuis : toutes les bougies qu'ils avaient. Elles n'ont servi à rien.
    const wax = kit.on('props');
    for (let k = 0; k < 15; k++) { const [lx, , lz] = [2.75 + wax.random(-1.5, 1.4), 0, -4.75 - wax.random(0, 1.1)], p = at(lx, 0, lz); dead(kit, [p[0], landAt(p[0], p[2]) - 0.01, p[2]], wax.random(0.7, 1.5)); }
    for (let k = 0; k < 5; k++) dead(kit, at(-4.4 + k * 0.2, 2.98 - k * 0.11, -3.95), wax.random(0.8, 1.2));
    yield;
  }
  // Une chaise dehors, tournée vers la porte. On attendait quelqu'un, ou on montait la garde.
  chair(kit, CHAIR.x, CHAIR.z, 1.7);
  // La charrette, chargée puis laissée là.
  cart(kit, CART.x, CART.z, 2.5);
  // Le puits.
  well(kit, WELL.x, WELL.z);
  // Des bougies jusqu'au bord du chemin, de moins en moins nombreuses, comme si quelqu'un avait marché en les posant.
  const props = kit.on('props');
  for (let k = 0; k < 22; k++) { const t = k / 22, px = lerp(12.6, 17.4, t ** 0.8) + props.random(-0.35, 0.35), pz = lerp(160.6, 141, t) + props.random(-0.4, 0.4); if (Math.abs(offWay(px, pz)) > 0.9) dead(kit, [px, landAt(px, pz) - 0.01, pz], props.random(0.7, 1.35)); }
}

function cart(kit: Kit, x: number, z: number, turn: number): void {
  const wood = kit.on('wood'), c = Math.cos(turn), s = Math.sin(turn), y0 = landAt(x, z), at = (lx: number, ly: number, lz: number): P3 => { const y = ly + lz * 0.17; return [x + lx * c + lz * s, y0 + y, z - lx * s + lz * c]; };
  for (let i = 0; i < 5; i++) wood.beam(at(-0.52 + i * 0.26, 0.66, -1.05), at(-0.52 + i * 0.26, 0.66, 1.1), 0.24, 0.05, { tint: wood.random(0.75, 1) });
  for (const k of [-1, 1]) {
    wood.beam(at(k * 0.62, 0.58, -1.1), at(k * 0.55, 0.52, 2.5), 0.09, 0.1, { tint: 0.8, parts: 2 });
    for (const h of [0.86, 1.1]) wood.beam(at(k * 0.7, h, -1.05), at(k * 0.7, h, 1.05), 0.04, 0.16, { tint: wood.random(0.75, 0.95) });
    for (const l of [-0.95, 0, 0.95]) wood.beam(at(k * 0.66, 0.6, l), at(k * 0.72, 1.2, l), 0.06, 0.07, { tint: 0.75 });
    // La roue : un cercle de bois et huit rayons. Celle de droite est tombée.
    const hub = k > 0 ? at(0.98, 0.52, -0.2) : ([x + (-1.5) * c - 0.4 * s, y0 + 0.12, z + 1.5 * s - 0.4 * c] as P3), flat = k < 0, rim = (a: number, r: number): P3 => { const u = Math.cos(a) * r, v = Math.sin(a) * r; return flat ? [hub[0] + u, hub[1] + 0.02 + wobble(a, 1, 1) * 0.03, hub[2] + v] : [hub[0] + v * s, hub[1] + u, hub[2] + v * c]; };
    wood.tube(Array.from({ length: 15 }, (_, i) => rim((i / 14) * 6.2832, 0.56)), () => 0.05, 5, { tint: 0.7 });
    for (let i = 0; i < 8; i++) wood.beam(rim((i / 8) * 6.2832, 0.05), rim((i / 8) * 6.2832, 0.54), 0.05, 0.05, { chamfer: 0, tint: 0.75 });
  }
  // Un drap, un panier : ce qu'on emporte quand on n'a pas le temps.
  const cloth = kit.on('foliage'), region = leaf('sheet');
  cloth.patch(8, 6, (u, v) => { const lx = lerp(-0.55, 1.02, u), lz = lerp(0.95, -0.55, v), heap = 0.35 * Math.exp(-(((u - 0.4) / 0.25) ** 2) - (((v - 0.5) / 0.3) ** 2)); return at(lx, (lx > 0.7 ? 1.22 - (lx - 0.7) * 2.1 : 0.74 + heap + smooth(0.45, 0.7, lx) * 0.5) + wobble(u * 5, v * 5, 1) * 0.04, lz); }, (u, v) => within(region, u, v), { tint: [0.8, 0.76, 0.7], sway: 0.01 });
  const [bx, by, bz] = at(-0.25, 0.7, 0.65);
  kit.on('props').lathe([bx, by, bz], [[0.2, 0], [0.27, 0.16], [0.31, 0.33], [0.33, 0.36], [0.28, 0.34], [0.24, 0.1], [0, 0.08]], 12, {}, prop('wicker'), { wild: 0.03 });
}

function well(kit: Kit, x: number, z: number): void {
  const stone = kit.on('wall'), wood = kit.on('wood'), y = landAt(x, z) - 0.1, r = 0.85, high = 0.95, ring = (radius: number, v: number) => (u: number): P3 => { const a = -u * 6.2832, k = radius + wobble(Math.cos(a) * 2, v * 3, Math.sin(a) * 2) * 0.05; return [x + Math.cos(a) * k, y + v * high, z + Math.sin(a) * k]; };
  stone.patch(16, 2, (u, v) => ring(r + 0.24, v)(u), (u, v) => [u * 1.4, v * 0.2], (_, v) => ({ tint: 0.6 + 0.35 * v }));
  stone.patch(16, 1, (u, v) => ring(r, 1 - v * 0.9)(u), (u, v) => [u, 0.2 - v * 0.18], (_, v) => ({ tint: 0.5 - 0.42 * v }));
  for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.2832; rock(stone, [x + Math.cos(a) * (r + 0.12), y + high + 0.04, z + Math.sin(a) * (r + 0.12)], [0.42, 0.16, 0.7], -a, stone.random(0.8, 1.02), 0, 0, 0.12); }
  for (const k of [-1, 1]) wood.beam([x + k * (r + 0.12), y + 0.2, z], [x + k * (r + 0.05), y + 2.35, z], 0.14, 0.14, { rough: 0.02, tint: 0.8 });
  wood.beam([x - r - 0.35, y + 2.3, z], [x + r + 0.35, y + 2.36, z], 0.15, 0.15, { rough: 0.02, tint: 0.85, parts: 2 });
  wood.tube([[x, y + 2.3, z], [x + 0.02, y + 1.6, z], [x, y + 0.95, z]], () => 0.018, 4, { tint: 1.3 });
}

// --- La rive : le soir est tombé, le lac, les roseaux, et la ville en face ---
export function* shore(kit: Kit): Generator<void, void> {
  kit.depth = SLICE;
  ground(kit, 128, 40);
  yield;
  const reeds = kit.on('foliage', 'reeds', { casts: false });
  for (let i = 0; i < 760; i++) {
    const x = (reeds.random() < 0.5 ? -1 : 1) * (3.6 + reeds.random() ** 1.6 * 42) + 0.5, z = reeds.random(46.2, 53.5) + wobble(x * 0.16, 1, 3) * 3;
    if (Math.abs(offWay(x, z)) < 3.4 || wobble(x * 0.22, 5, z * 0.1) < -0.28) continue;
    const h = reeds.random(0.42, 0.92);
    tuft(reeds, x, landAt(x, z), z, h, h * 0.62, reeds.random() < 0.45 ? 'weeds' : 'grassTall', [reeds.random(0.8, 1.25), reeds.random(0.85, 1.05), 0.7], 0.32);
  }
  yield;
  // Des arbres nus au bord de l'eau.
  for (const [x, z, k, leaves] of [[-21, 70, 1.15, 0], [-25, 92, 1, 0.4], [9.5, 82, 1.05, 0], [15, 101, 1.1, 0.5], [18, 63, 0.95, 0], [-20, 113, 1.1, 0.35]] as const) { tree(kit, '', [x, landAt(x, z), z], { trunk: 2.6 * k, girth: 0.3 * k, leaves, leafSize: 0.7, autumn: 0.9, tint: 0.5, lean: [wobble(x, 3, z) * 0.5, -0.1] }); yield; }
  for (const [x, z, r] of [[4, 108, 1.5], [7, 96, 1.7], [-22, 101, 1.6], [6.5, 74, 1.3], [-24, 80, 1.8]] as const) bush(kit, '', x, z, landAt, r, r * 0.95, 0.75, 16);
  // Une barque tirée au sec, et des perches à filets que plus personne ne relève.
  const wood = kit.on('wood');
  hull(wood, -9.2, landAt(-9.2, 55.5) + 0.28, 55.5, 0.75, 0.2);
  for (let i = 0; i < 6; i++) { const x = 9 + i * 2.1, z = 51.5 + wobble(i, 1, 1) * 0.8, y = landAt(x, z); wood.beam([x, y - 0.4, z], [x + wobble(i, 2, 4) * 0.35, y + 2.1 + wobble(i, 5, 2) * 0.3, z], 0.09, 0.09, { rough: 0.02, tint: 0.62, chamfer: 0.3 }); }
  const net = kit.on('props');
  for (let i = 0; i < 5; i++) { const x = 9 + i * 2.1, z = 51.5; net.tube(Array.from({ length: 6 }, (_, k): P3 => { const t = k / 5, px = lerp(x, x + 2.1, t); return [px, landAt(px, z) + 1.75 - Math.sin(t * Math.PI) * (0.55 + 0.2 * wobble(i, 1, 2)), z + 0.05]; }), () => 0.018, 4, { region: prop('rope'), tint: 0.6 }); }
  // Bornes de pierre : elles annoncent celles de la jetée.
  const stone = kit.on('wall');
  for (const z of [66, 58, 51.5]) for (const side of [-1, 1]) { const x = wayX(z) + side * 2.75, y = landAt(x, z), t = stone.random(0.8, 1); for (let k = 0; k < 2; k++) rock(stone, [x, y + 0.2 + k * 0.5, z], [0.5 - k * 0.05, 0.56, 0.52 - k * 0.05], stone.random(-0.15, 0.15), t, 0, 0, 0.09); rock(stone, [x, y + 0.98, z], [0.62, 0.14, 0.64], stone.random(-0.1, 0.1), t, 0, 0, 0.05); kit.wick(x, y + 1.05, z, 'path', 1); }
  boulder(kit, -4.8, 49.6, landAt, [0.9, 0.5, 0.7], 0.5);
  boulder(kit, 5.2, 50.4, landAt, [1.2, 0.7, 0.8], 1.9);
  dryWall(kit, [[-19.5, 122], [-22.5, 110], [-21, 98]], landAt, 0.85, 0.55);
  pebbles(kit, 128, 52, 110);
  yield;
  yield* meadow(kit, 128, 52, 3600, (x, z) => Math.hypot(x + 9.2, z - 55.5) < 1.9);
  mist(kit, [[-16, 60, 0.4, 8], [14, 58, 0.4, 8], [-30, 74, 0.6, 9], [26, 78, 0.7, 9], [-3, 49, 0.2, 6], [30, 50, 0.3, 9], [-34, 52, 0.3, 9], [-18, 104, 0.6, 7], [18, 112, 0.7, 7]]);
}

/** Une barque : la coque, les bancs. */
export function hull(wood: Shape, x: number, y: number, z: number, turn: number, tilt = 0, tint = 0.7): void {
  const c = Math.cos(turn), s = Math.sin(turn), long = 2.3, wide = 0.78, at = (lx: number, ly: number, lz: number): P3 => [x + lx * c + lz * s, y + ly + lx * tilt, z - lx * s + lz * c];
  const side = (u: number, v: number, grow: number): P3 => { const t = u * 2 - 1, w = (wide + grow) * Math.sqrt(Math.max(0.0004, 1 - Math.abs(t) ** 2.6)), a = lerp(-1.35, 1.35, v); return at(Math.sin(a) * w, 0.1 - Math.cos(a) * 0.42 + 0.3 * t * t + (1 - Math.cos(a)) * 0.22, t * long); };
  wood.patch(12, 8, (u, v) => side(1 - u, v, 0.04), (u, v) => [u * 1.6, v * 1.2], (_, v) => ({ tint: tint * (0.75 + 0.35 * Math.abs(v * 2 - 1)) }));
  wood.patch(12, 8, (u, v) => side(u, v, 0), (u, v) => [u * 1.6, v * 1.2 + 0.3], (_, v) => ({ tint: tint * (0.45 + 0.4 * Math.abs(v * 2 - 1)) }));
  for (const v of [0, 1]) wood.tube(Array.from({ length: 11 }, (_, i) => side(0.02 + (i / 10) * 0.96, v, 0.02)), () => 0.04, 5, { tint: tint * 1.1 });
  for (const t of [-0.9, 0.1, 1.0]) { const w = wide * Math.sqrt(1 - Math.abs(t / long) ** 2.6) * 0.95; wood.beam(at(-w, 0.12, t), at(w, 0.12, t), 0.26, 0.05, { tint }); }
}
