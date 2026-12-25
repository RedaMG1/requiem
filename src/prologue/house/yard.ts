import { leaf, prop } from './atlas';
import { BLOCK, DRYING, GATE, GRAVE, ROOM, TREE, WALL, YARD } from './layout';
import { candle } from './furniture';
import { add, clamp, lerp, type P3, scale, Shape, smooth, unit, within, wobble } from './shape';

/** Milieu du chemin, de la porte au portillon, puis vers la vallée. */
export const pathAt = (z: number) => (z > -20 ? lerp(2.75, GATE.x, smooth(-4, -20, z)) + Math.sin(z * 0.35) * 0.35 * smooth(-4, -8, z) * smooth(-20, -16, z) : GATE.x - (z + 20) * 0.12 + Math.sin((z + 20) * 0.16) * 1.2);

/** Part de pavés : devant la maison et jusqu'au portail. À l'ouest, le jardin reste en terre : l'arbre y pousse, et l'on y creusera. */
export function pavedAt(x: number, z: number): number {
  const rough = wobble(x * 0.7, 11, z * 0.7) * 0.55 + wobble(x * 1.9, 12, z * 1.9) * 0.3, west = lerp(-6.2, -2.35, smooth(-5.6, -8.2, z));
  const court = Math.min(smooth(-0.7, 0.5, x - west + rough), smooth(-1.6, 0.4, z - YARD.north + rough), 1 - smooth(-4.1, -3.9, z)), lane = Math.min(1 - smooth(0.9, 1.7, Math.abs(x - pathAt(z)) + rough), smooth(-25.5, -23.5, z + rough), 1 - smooth(-19, -18, z));
  return Math.max(court, lane);
}

/** Hauteur du sol : plat là où l'on joue, à peine bosselé dans la cour, et la vallée après le mur. */
export function groundAt(x: number, z: number): number {
  const inside = Math.abs(x) < YARD.x + 0.6 && z > YARD.north - 0.4 && z < 0, wild = inside ? 0.16 * smooth(6, 13, Math.abs(x - 0.6)) : smooth(6, 13, Math.abs(x - 0.6)) + smooth(-17, -24, z), bump = (wobble(x * 0.35, 1, z * 0.35) * 0.22 + wobble(x * 0.9, 2, z * 0.9) * 0.06) * Math.min(1, wild);
  const north = Math.max(0, -z - 23), side = Math.max(0, Math.abs(x) - 17), south = Math.max(0, z - 14);
  return -0.03 + bump - north ** 1.5 * 0.05 - side ** 1.4 * 0.05 - south ** 1.4 * 0.04;
}

/** Part d'herbe : la terre reste nue où l'on passe, où l'on joue, et au pied des murs. */
export function grassAt(x: number, z: number): number {
  const lesson = 1 - smooth(2.2, 4.2, Math.hypot((x - 0.2) * 0.85, (z + 11.3) * 0.72)), way = 1 - smooth(0.55, 1.35, Math.abs(x - pathAt(z)));
  const house = z > -9 && Math.abs(x) < 6 ? 1 - smooth(-7.4, -5.2, -Math.abs(z)) * 0 - smooth(5.6, 8, Math.abs(z)) : 0, block = 1 - smooth(0.9, 2, Math.hypot(x - BLOCK.x, z - BLOCK.z));
  return clamp(1 - Math.max(lesson, z < -3.6 ? way : 0, house * 0.9, block) + wobble(x * 0.8, 3, z * 0.8) * 0.35) * (1 - pavedAt(x, z));
}

/** La terre et l'herbe rase. Plus serré près de la maison. */
export function buildGround(): Shape {
  const shape = new Shape(61), n = 33, reach = (t: number, far: number) => Math.sign(t - 0.5) * (Math.abs(t * 2 - 1) ** 1.75 * (far - 9) + Math.abs(t * 2 - 1) * 9);
  shape.patch(n, n, (u, v) => { const x = reach(u, 46), z = -9 - reach(v, 40); return [x, groundAt(x, z), z]; }, (_, __, [x, , z]) => [x / 4, z / 4], (_, __, [x, , z]) => {
    const g = grassAt(x, z), dry = 0.5 + wobble(x * 0.3, 7, z * 0.3) * 0.5, far = smooth(14, 40, Math.hypot(x, z + 9));
    const soil: P3 = [1, 0.95, 0.88], turf: P3 = [lerp(0.62, 0.95, dry), lerp(0.92, 1.0, dry), lerp(0.42, 0.52, dry)];
    const near = Math.min(1, Math.max(0, Math.max(Math.abs(x) - ROOM.x - WALL.base, Math.abs(z) - ROOM.z - WALL.base)) / 0.9), ao = Math.abs(x) < ROOM.x && Math.abs(z) < ROOM.z ? 0.3 : 0.5 + 0.5 * near;
    const tree = 1 - 0.4 * Math.exp(-((Math.hypot(x - TREE.x, z - TREE.z) / 1.6) ** 2)), k = ao * tree * (0.92 + wobble(x * 0.5, 9, z * 0.5) * 0.16) * lerp(1, 0.9, far);
    return { tint: [lerp(soil[0], turf[0], g) * k, lerp(soil[1], turf[1], g) * k, lerp(soil[2], turf[2], g) * k] };
  });
  return shape;
}

/** Les pavés de la ville. Leurs bords s'enfoncent dans la terre : pas de découpe nette. */
export function buildPaving(): Shape {
  const shape = new Shape(68), west = -7.2, east = YARD.x + 0.5, north = -26, south = -4;
  shape.patch(30, 28, (u, v) => {
    const x = lerp(west, east, u), z = lerp(south, north, v);
    return [x, paveAt(x, z), z];
  }, (_, __, [x, , z]) => [x / 5.5, z / 5.5], (_, __, [x, , z]) => {
    // Plus sombre au pied des murs, et des plaques de mousse là où personne ne marche.
    const wall = Math.min(1, Math.min(YARD.x + 0.3 - Math.abs(x), z - YARD.north, -ROOM.z - WALL.base - z + 0.1) / 1.1), worn = 0.93 + wobble(x * 0.45, 8, z * 0.45) * 0.14, moss = clamp(wobble(x * 0.6, 10, z * 0.6) * 1.4 - 0.35) * smooth(1.2, 3, Math.abs(x - pathAt(z)));
    const k = (0.5 + 0.5 * clamp(wall)) * worn;
    return { tint: [k * lerp(1, 0.74, moss), k * lerp(1, 0.88, moss), k * lerp(1, 0.62, moss)] };
  });
  return shape;
}

/** Dessus des pavés : ils bougent à peine, et leurs bords s'enfoncent. */
const paveAt = (x: number, z: number) => groundAt(x, z) + 0.035 + wobble(x * 0.8, 5, z * 0.8) * 0.018 - (1 - smooth(0.2, 0.62, pavedAt(x, z))) * 0.3;
/** Là où se posent les pieds, dehors. */
export const courtAt = (x: number, z: number): number => Math.max(groundAt(x, z), paveAt(x, z));

/** Le sol de la pièce : des dalles usées, plus sombres sous les meubles et contre les murs. */
export function buildFloor(blobs: readonly { x: number; z: number; halfX: number; halfZ: number; dark: number }[]): Shape {
  const shape = new Shape(62), X = ROOM.x + 0.1, Z = ROOM.z + 0.62;
  shape.patch(26, 20, (u, v) => { const x = (u * 2 - 1) * X, z = (1 - v * 2) * Z; return [x, wobble(x * 1.1, 0, z * 1.1) * 0.012 - 0.004, z]; }, (_, __, [x, , z]) => [x / 4, z / 4], (_, __, [x, , z]) => {
    let k = (1 - 0.55 * Math.exp(-(ROOM.x - Math.min(ROOM.x, Math.abs(x))) / 0.35)) * (1 - 0.55 * Math.exp(-(ROOM.z - Math.min(ROOM.z, Math.abs(z))) / 0.35));
    for (const b of blobs) k *= 1 - b.dark * Math.exp(-((Math.max(0, Math.abs(x - b.x) - b.halfX * 0.8) / 0.28) ** 2) - (Math.max(0, Math.abs(z - b.z) - b.halfZ * 0.8) / 0.28) ** 2);
    return { tint: k * (0.94 + wobble(x * 0.6, 4, z * 0.6) * 0.12) };
  });
  return shape;
}

/** Bois de la cour : portillon, pommier, bûches, séchoir. */
export function buildYardWood(): Shape {
  const shape = new Shape(63), on = (x: number, z: number, y: number): P3 => [x, groundAt(x, z) + y, z];
  // Le portillon, resté ouvert sur la vallée.
  const hinge = on(GATE.x + GATE.half, YARD.north, 0), swing = (d: number, y: number): P3 => [hinge[0] + d * 0.25, hinge[1] + y, hinge[2] - d];
  for (const y of [0.35, 1.05]) shape.beam(swing(0.05, y), swing(2.0, y - 0.05), 0.05, 0.12, { rough: 0.012, tint: 0.95 });
  for (let i = 0; i < 5; i++) shape.beam(swing(0.1 + i * 0.46, 0.14), swing(0.1 + i * 0.46, 1.25), 0.1, 0.05, { rough: 0.01, parts: 1, tint: shape.random(0.8, 1.05), up: [1, 0, 0] });

  // Billot, bûches fendues, et le tas contre la maison, à l'ouest.
  shape.tube([on(BLOCK.x, BLOCK.z, -0.1), on(BLOCK.x, BLOCK.z, 0.3), on(BLOCK.x, BLOCK.z, 0.74)], t => 0.44 - 0.05 * t, 11, { tint: 0.72 }, [2.8, 1.4]);
  shape.lathe(on(BLOCK.x, BLOCK.z, 0.735), [[0.4, 0], [0, 0.012]], 11, { tint: 1.1 });
  for (let i = 0; i < 9; i++) { const a = shape.random(0, 6.28), r = shape.random(0.7, 1.5), x = BLOCK.x + Math.cos(a) * r, z = BLOCK.z + Math.sin(a) * r, t = shape.random(0, 3.1); shape.beam(on(x - Math.cos(t) * 0.32, z - Math.sin(t) * 0.32, 0.1), on(x + Math.cos(t) * 0.32, z + Math.sin(t) * 0.32, 0.1), 0.2, 0.17, { rough: 0.02, parts: 1, chamfer: 0.35, tint: shape.random(0.95, 1.35) }); }
  for (let row = 0; row < 4; row++) for (let i = 0; i < 8; i++) {
    const x = -4.95 + i * 0.27 + (row % 2) * 0.13, r = shape.random(0.2, 0.26), y = 0.12 + row * 0.22;
    shape.beam([x, y, -5.0 + shape.random(-0.05, 0.05)], [x + shape.random(-0.03, 0.03), y, -4.36], r, r * 0.95, { rough: 0.015, parts: 1, chamfer: 0.32, tint: shape.random(0.75, 1.25) });
  }

  // Le séchoir : deux chevalets et trois barres.
  for (const s of [-1, 1]) { const x = DRYING.x + s * 1.5; for (const k of [-1, 1]) shape.beam(on(x, DRYING.z + k * 0.5, 0), on(x, DRYING.z - k * 0.06, 1.98), 0.09, 0.09, { rough: 0.012, tint: 0.95 }); shape.beam(on(x, DRYING.z - 0.3, 0.9), on(x, DRYING.z + 0.3, 0.9), 0.06, 0.08, { rough: 0.006, parts: 1, tint: 0.9 }); }
  for (const { y, z } of DRY_RODS) shape.beam(on(DRYING.x - 1.75, z, y), on(DRYING.x + 1.75, z, y - 0.02), 0.06, 0.06, { rough: 0.008, parts: 3, tint: 1.05, chamfer: 0.3 });

  tree(shape);
  return shape;
}
const DRY_RODS = [{ y: 1.92, z: DRYING.z }, { y: 1.55, z: DRYING.z + 0.24 }, { y: 1.55, z: DRYING.z - 0.24 }] as const;

/** Bouts des branches : là poussent les feuilles et les pommes. */
const TWIGS: P3[] = [];
function tree(shape: Shape): void {
  TWIGS.length = 0;
  const grow = (from: P3, toward: P3, length: number, thick: number, depth: number) => {
    let at = from, dir = unit(toward);
    const path = [at], steps = depth === 3 ? 5 : 4;
    for (let i = 0; i < steps; i++) {
      dir = unit(add(dir, [shape.random(-0.26, 0.26), shape.random(-0.12, 0.2) - (depth < 1 ? 0.12 : 0), shape.random(-0.26, 0.26)]));
      at = add(at, scale(dir, length / steps));
      path.push(at);
      if (depth < 2) TWIGS.push(at);
    }
    shape.tube(path, t => thick * (1 - 0.5 * t) * (depth === 3 && t < 0.1 ? 1.45 : 1), depth === 3 ? 9 : depth === 2 ? 5 : 3, { tint: 0.62 });
    if (depth === 0) return;
    const n = depth === 3 ? 5 : 3, spin = shape.random(0, 6.28);
    for (let k = 0; k < n; k++) {
      const a = spin + (k / n) * 6.28 + shape.random(-0.3, 0.3), root = depth === 3 ? path[path.length - 1 - (k % 2)]! : path[1 + (k % (steps - 1)) + 1]!;
      grow(root, [Math.cos(a), shape.random(0.45, 1.15), Math.sin(a)], length * shape.random(0.62, 0.85), thick * 0.5, depth - 1);
    }
  };
  grow([TREE.x, groundAt(TREE.x, TREE.z) - 0.15, TREE.z], [0.14, 1, 0.1], 2.3, 0.27, 3);
}

/** Tout ce que le vent touche : herbe et feuilles. Une seule matière découpée. */
export function buildFoliage(): Shape {
  const shape = new Shape(64);
  if (!TWIGS.length) tree(new Shape(63));
  const card = (center: P3, right: P3, up: P3, normal: (p: P3) => P3, region: ReturnType<typeof leaf>, tint: P3, low: number, high: number) => {
    const corners: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const ids = corners.map(([i, j]) => { const p = add(add(center, scale(right, i)), scale(up, j)), [u, v] = within(region, (i + 1) / 2, (j + 1) / 2); return shape.point(p, normal(p), u, v, { tint: scale(tint, j < 0 ? 0.8 : 1), sway: j < 0 ? low : high }); });
    shape.quad(ids[0]!, ids[1]!, ids[2]!, ids[3]!);
  };
  const upward = (): P3 => [0, 1, 0];
  // Herbe : dense au pied des murs et du pommier, clairsemée dans la cour.
  let planted = 0;
  for (let tries = 0; tries < 7000 && planted < 640; tries++) {
    const edge = shape.random() < 0.45, x = edge ? (shape.random() < 0.6 ? shape.random(-YARD.x, YARD.x) : (shape.random() < 0.5 ? -1 : 1) * (YARD.x - shape.random(0.1, 0.9))) : shape.random(-YARD.x, YARD.x), z = edge ? (Math.abs(x) > YARD.x - 1 ? shape.random(YARD.north, -4.4) : YARD.north + (shape.random() < 0.6 ? shape.random(0.3, 1) : shape.random(-1.4, -0.4))) : shape.random(-27, -4.4);
    const g = grassAt(x, z);
    if (shape.random() > g * 1.1 - 0.12 || Math.abs(x - GATE.x) < 1 && z < -17 || Math.hypot(x - GRAVE.x, (z - GRAVE.z) * 0.7) < 1.1 || Math.hypot(x - GRAVE.x, z + 10.3) < 0.7) continue;
    planted++;
    const h = shape.random(0.1, 0.2) * (edge ? 2 : 1), a = shape.random(0, 3.1), w = shape.random(0.34, 0.62), kind = edge ? (shape.random() < 0.25 ? 'weeds' : 'grassTall') : shape.random() < 0.12 ? 'fern' : 'grassShort', dry = shape.random();
    const tint: P3 = [lerp(0.95, 1.5, dry), lerp(1.15, 1.3, dry), lerp(0.85, 0.95, dry)], y = groundAt(x, z) + h - 0.03;
    for (const t of [a, a + 1.4]) card([x, y, z], [Math.cos(t) * w, 0, Math.sin(t) * w], [shape.random(-0.05, 0.05), h, shape.random(-0.05, 0.05)], upward, leaf(kind), tint, 0, h * 0.35);
  }
  // Feuillage : des bouquets autour des branches, la normale sort de l'arbre pour une lumière douce.
  const heart: P3 = [TREE.x + 0.2, 3.5, TREE.z];
  const rounded = (p: P3): P3 => unit(add(unit([p[0] - heart[0], p[1] - heart[1] + 0.3, p[2] - heart[2]]), [0, 0.35, 0]));
  for (const twig of TWIGS) for (let k = 0; k < 4; k++) {
    const p = add(twig, [shape.random(-0.45, 0.45), shape.random(-0.32, 0.38), shape.random(-0.45, 0.45)]), size = shape.random(0.3, 0.52), a = shape.random(0, 6.28), tip = shape.random(-0.6, 0.6), autumn = shape.random() ** 1.8;
    const inside = 1 - 0.5 * Math.exp(-((Math.hypot(p[0] - heart[0], p[1] - heart[1], p[2] - heart[2]) / 1.15) ** 2));
    card(p, [Math.cos(a) * size, tip * size * 0.4, Math.sin(a) * size], [-Math.sin(a) * size * tip, size * 0.85, Math.cos(a) * size * tip], rounded, leaf(k % 2 ? 'foliageA' : 'foliageB'), scale([lerp(0.8, 1.5, autumn), lerp(0.95, 0.95, autumn), lerp(0.7, 0.45, autumn)], inside), 0.05, 0.1);
  }
  return shape;
}

/** Ce qui sèche au soleil, et les pommes. */
export function buildYardProps(): Shape {
  const shape = new Shape(65);
  if (!TWIGS.length) tree(new Shape(63));
  for (const { y, z } of DRY_RODS) for (let i = 0; i < 11; i++) {
    if (shape.random() < 0.1) continue;
    const h = shape.random(0.42, 0.56), x = DRYING.x - 1.32 + i * 0.264;
    candle(shape, [x, groundAt(x, z) + y - h - 0.12, z], h, shape.random(0.036, 0.048), 0, true);
  }
  const apple = ([x, y, z]: P3, r: number) => shape.lathe([x, y, z], [[0, -r * 0.85], [r * 0.95, -r * 0.35], [r * 0.85, r * 0.55], [0, r * 0.62]], 6, { tint: [shape.random(0.8, 1.1), shape.random(0.7, 1.1), 0.8] }, prop('apple'));
  for (let i = 0; i < 16; i++) { const twig = TWIGS[Math.floor(shape.random(0, TWIGS.length))]!; apple(add(twig, [shape.random(-0.2, 0.2), -0.22, shape.random(-0.2, 0.2)]), 0.075); }
  for (let i = 0; i < 9; i++) { const a = shape.random(0, 6.28), r = shape.random(0.8, 2.6), x = TREE.x + Math.cos(a) * r, z = TREE.z + Math.sin(a) * r; apple([x, groundAt(x, z) + 0.05, z], 0.075); }
  // Un panier au pied du séchoir.
  const bx = DRYING.x - 2.05, bz = DRYING.z + 0.7;
  shape.lathe([bx, groundAt(bx, bz), bz], [[0.22, 0], [0.3, 0.16], [0.34, 0.33], [0.36, 0.36], [0.31, 0.34], [0.26, 0.1], [0, 0.08]], 14, {}, prop('wicker'), { wild: 0.03 });
  return shape;
}

/** Un tertre de terre fraîche, une pierre simple, une bougie éteinte. */
export function buildGrave(): { mound: Shape; shape: Shape } {
  const shape = new Shape(66), mound = new Shape(67), { x, z, half } = GRAVE;
  mound.patch(12, 18, (u, v) => {
    const lx = (u * 2 - 1) * 0.72, lz = (1 - v * 2) * (half + 0.12), edge = 1 - Math.max(Math.abs(u * 2 - 1) ** 2.4, Math.abs(v * 2 - 1) ** 5);
    return [x + lx * (1 + wobble(lz * 1.4, 0, 1) * 0.12), groundAt(x + lx, z + lz) - 0.05 + Math.max(0, edge) ** 0.6 * (0.34 + wobble(lx * 4, lz * 4, 2) * 0.1) + wobble(lx * 9, 1, lz * 9) * 0.05, z + lz];
  }, (u, v) => [u * 0.5, v * 0.95], (u, v) => { const k = 0.42 + 0.22 * Math.min(1, 3 * (1 - Math.max(Math.abs(u * 2 - 1), Math.abs(v * 2 - 1)))); return { tint: [k, k * 0.9, k * 0.8] }; });
  // La pierre : une dalle levée, à peine dégrossie.
  const sz = z - half - 0.25, y0 = groundAt(x, sz) - 0.1, w = 0.42, h = 1.02, region = prop('stone');
  const face = (d: number) => (u: number, v: number): P3 => { const s = (u * 2 - 1) * w * (1 - 0.16 * v ** 3), round = 1 - 0.13 * Math.abs(u * 2 - 1) ** 2.2; return [x + s * (1 + wobble(v * 3, d, 1) * 0.06), y0 + v * h * round, sz + d * (0.1 - 0.015 * v) + wobble(u * 4, v * 4, d) * 0.018 - v * 0.07]; };
  shape.patch(8, 9, face(1), (u, v) => within(region, u, v), (_, v) => ({ tint: 0.6 + 0.4 * smooth(0, 0.35, v) }));
  shape.patch(8, 9, (u, v) => face(-1)(1 - u, v), (u, v) => within(region, u, v), { tint: 0.75 });
  const rim = (at: (t: number, d: number) => P3) => shape.patch(9, 1, (u, v) => at(u, v), (u, v) => within(region, u, v * 0.2), { tint: 0.85 });
  rim((t, v) => face(v ? -1 : 1)(t, 1));
  rim((t, v) => face(v ? -1 : 1)(1, t));
  rim((t, v) => face(v ? 1 : -1)(0, t));
  const stone: P3 = [x - 0.03, y0 + h - 0.015, sz - 0.07];
  candle(shape, stone, 0.3, 0.037, 0, false, 1, 11);
  for (let i = 0; i < 4; i++) candle(shape, add(stone, [Math.cos(i * 1.7) * 0.05, 0, Math.sin(i * 1.7) * 0.05]), 0.035 + i * 0.012, 0.022);
  return { mound, shape };
}
