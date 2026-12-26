import { prop, type Prop } from './atlas';
import { BED, BENCH, CANDLE, CHEST, createMarks, HEARTH, INNER, ROOM, SEAT, SPILL, TABLE } from './layout';
import { bone } from './pieces';
import { type P2, type P3, Shape, smooth, within, wobble } from './shape';
import { buildRacks, buildTies, RACKS } from './timber';

/** Tourne un point autour d'une place, comme le ferait un personnage qui s'y tient. */
const facing = (x: number, z: number, turn: number) => (lx: number, y: number, lz: number): P3 => [x + Math.cos(turn) * lx + Math.sin(turn) * lz, y, z - Math.sin(turn) * lx + Math.cos(turn) * lz];

/** Tout le bois de la pièce : table, sièges, lit, établi, coffre, étagères, fermes et râteliers. */
export function buildFurniture(): Shape {
  const shape = new Shape(41), marks = createMarks();
  buildTies(shape);
  buildRacks(shape, 'racksWest');
  // La table : quatre planches usées sur deux tréteaux.
  const table = bone('table'), { halfX, halfZ, top } = TABLE;
  for (let i = 0; i < 4; i++) { const w = (halfZ * 2) / 4, z = TABLE.z - halfZ + w * (i + 0.5); shape.beam([TABLE.x - halfX - shape.random(0, 0.05), top - 0.045, z], [TABLE.x + halfX + shape.random(0, 0.05), top - 0.045, z], w - 0.01, 0.09, { rough: 0.006, parts: 3, chamfer: 0.16, tint: shape.random(0.85, 1.08), bone: table }); }
  for (const s of [-1, 1]) {
    const x = TABLE.x + s * (halfX - 0.3);
    shape.beam([x, top - 0.14, TABLE.z - halfZ + 0.06], [x, top - 0.14, TABLE.z + halfZ - 0.06], 0.12, 0.12, { rough: 0.006, tint: 0.8, bone: table });
    for (const k of [-1, 1]) shape.beam([x + s * 0.06, 0, TABLE.z + k * (halfZ - 0.06)], [x, top - 0.16, TABLE.z + k * 0.3], 0.1, 0.1, { rough: 0.006, tint: 0.8, bone: table });
    shape.beam([x, 0.36, TABLE.z - 0.46], [x, 0.36, TABLE.z + 0.46], 0.07, 0.09, { rough: 0.004, parts: 1, tint: 0.78, bone: table });
  }
  shape.beam([TABLE.x - halfX + 0.3, 0.36, TABLE.z], [TABLE.x + halfX - 0.3, 0.36, TABLE.z], 0.08, 0.1, { rough: 0.006, tint: 0.78, bone: table });

  // Trois sièges de paysan, aucun pareil.
  for (const [id, piece, back] of [['tableBrother', 'chairBrother', 0.92], ['tableSister', 'chairSister', 0.62], ['tableMother', 'chairMother', 0.98]] as const) {
    const { position, facing: turn } = marks[id], at = facing(position.x, position.z, turn), who = bone(piece), w = 0.29, look = { rough: 0.006, parts: 1, tint: shape.random(0.75, 0.98), bone: who };
    for (let i = 0; i < 3; i++) shape.beam(at(-w, SEAT - 0.035, -0.2 + i * 0.2), at(w, SEAT - 0.035, -0.2 + i * 0.2), 0.19, 0.07, { ...look, up: [0, 1, 0], chamfer: 0.2 });
    for (const [lx, lz] of [[-w + 0.05, 0.24], [w - 0.05, 0.24]] as const) shape.beam(at(lx * 1.12, 0, lz + 0.03), at(lx, SEAT - 0.06, lz), 0.075, 0.075, { ...look, parts: 1 });
    for (const lx of [-w + 0.05, w - 0.05]) shape.beam(at(lx * 1.12, 0, -0.3), at(lx, SEAT + back, -0.36 - back * 0.1), 0.075, 0.075, look);
    for (const y of [0.42, 0.9]) shape.beam(at(-w + 0.05, SEAT + back * y, -0.36 - back * 0.1 * y), at(w - 0.05, SEAT + back * y, -0.36 - back * 0.1 * y), 0.035, 0.13, { ...look, parts: 1 });
    shape.beam(at(-w + 0.04, 0.26, 0.26), at(w - 0.04, 0.26, 0.26), 0.05, 0.05, { ...look, parts: 1 });
  }

  // Le lit de la petite, trop court pour un adulte.
  const bed = BED, z0 = bed.z - bed.halfZ, z1 = bed.z + bed.halfZ;
  for (const s of [-1, 1]) {
    const x = bed.x + s * (bed.halfX - 0.05);
    shape.beam([x, 0.4, z0], [x, 0.4, z1], 0.07, 0.26, { rough: 0.008, tint: 0.8 });
    shape.beam([x, 0, z1], [x, 1.35, z1], 0.11, 0.11, { rough: 0.008, tint: 0.8 });
    shape.beam([x, 0, z0], [x, 0.88, z0], 0.11, 0.11, { rough: 0.008, tint: 0.8 });
  }
  for (const [z, ys] of [[z1, [0.55, 0.85, 1.15]], [z0, [0.45, 0.72]]] as const) for (const y of ys) shape.beam([bed.x - bed.halfX + 0.05, y, z], [bed.x + bed.halfX - 0.05, y, z], 0.05, 0.2, { rough: 0.008, tint: 0.78 });

  // L'établi du cirier.
  const b = BENCH;
  for (let i = 0; i < 2; i++) shape.beam([b.x - 0.2 + i * 0.4, b.top - 0.05, b.z - b.halfZ], [b.x - 0.2 + i * 0.4, b.top - 0.05, b.z + b.halfZ], 0.39, 0.1, { rough: 0.008, parts: 3, tint: 0.82 });
  for (const s of [-1, 1]) for (const k of [-1, 1]) shape.beam([b.x + k * 0.32, 0, b.z + s * (b.halfZ - 0.15)], [b.x + k * 0.32, b.top - 0.1, b.z + s * (b.halfZ - 0.15)], 0.12, 0.12, { rough: 0.008, tint: 0.75 });
  shape.beam([b.x, 0.32, b.z - b.halfZ + 0.1], [b.x, 0.32, b.z + b.halfZ - 0.1], 0.66, 0.06, { rough: 0.008, tint: 0.7 });

  // Le coffre du mur sud.
  const c = CHEST, box = bone('chest');
  for (const y of [0.24, 0.52]) for (const s of [-1, 1]) shape.beam([c.x - c.halfX, y, c.z + s * (c.halfZ - 0.04)], [c.x + c.halfX, y, c.z + s * (c.halfZ - 0.04)], 0.07, 0.27, { rough: 0.007, tint: 0.72, bone: box });
  for (const s of [-1, 1]) shape.beam([c.x + s * (c.halfX - 0.03), 0.38, c.z - c.halfZ + 0.04], [c.x + s * (c.halfX - 0.03), 0.38, c.z + c.halfZ - 0.04], 0.07, 0.55, { rough: 0.005, parts: 1, tint: 0.7, bone: box });
  shape.beam([c.x - c.halfX - 0.05, c.top - 0.11, c.z], [c.x + c.halfX + 0.05, c.top - 0.11, c.z], c.halfZ * 2 + 0.08, 0.17, { rough: 0.012, parts: 3, chamfer: 0.35, tint: 0.82, bone: box });
  // La porte de la chambre de leur mère, dans le mur du sud : son cadre, et ses planches.
  const d = INNER, leaf = bone('inner'), dz = ROOM.z - 0.06;
  for (const e of [-1, 1]) shape.beam([d.x + e * (d.half + 0.08), 0, dz], [d.x + e * (d.half + 0.08), d.top + 0.1, dz], 0.15, 0.16, { rough: 0.008, parts: 2, tint: 0.62 });
  shape.beam([d.x - d.half - 0.2, d.top + 0.08, dz], [d.x + d.half + 0.2, d.top + 0.08, dz], 0.17, 0.18, { rough: 0.008, parts: 2, tint: 0.62 });
  for (let i = 0; i < 4; i++) { const w = (d.half * 2) / 4, x = d.x - d.half + w * (i + 0.5); shape.beam([x, 0.03, dz], [x, d.top, dz], w - 0.012, 0.06, { up: [0, 0, 1], rough: 0.004, parts: 1, tint: shape.random(0.66, 0.86), bone: leaf }); }
  for (const y of [0.4, 1.25, 2.1]) shape.beam([d.x - d.half + 0.05, y, dz - 0.05], [d.x + d.half - 0.05, y, dz - 0.05], 0.05, 0.14, { rough: 0.004, parts: 1, tint: 0.62, bone: leaf });
  // Deux bûches dans l'âtre, déjà charbon.
  for (const [dx, dz, a, r] of [[0.32, 0.1, 0.3, 0.11], [0.42, -0.18, -0.4, 0.1], [0.36, -0.02, 1.2, 0.085]] as const) {
    const x = HEARTH.x + dx, z = HEARTH.z + dz, l = 0.42;
    shape.beam([x - Math.sin(a) * l * 0.6, 0.17 + r, z - Math.cos(a) * l], [x + Math.sin(a) * l * 0.6, 0.2 + r, z + Math.cos(a) * l], r * 2, r * 2, { rough: 0.03, chamfer: 0.55, tint: 0.16 });
  }
  // Les bûches qui ont roulé hors de l'âtre.
  for (const [dx, dz, a, r] of [[-0.02, 0.05, 0.9, 0.1], [0.12, -0.12, -0.5, 0.085], [-0.2, 0.2, 2.2, 0.075], [-0.3, -0.42, 0.2, 0.07]] as const) shape.beam([SPILL.x + dx - Math.sin(a) * 0.36, 0.06 + r, SPILL.z + dz - Math.cos(a) * 0.36], [SPILL.x + dx + Math.sin(a) * 0.36, 0.1 + r, SPILL.z + dz + Math.cos(a) * 0.36], r * 2, r * 2, { rough: 0.02, chamfer: 0.4, tint: 0.2, bone: bone('spill') });
  return shape;
}

/** Les étagères tiennent à leur mur : elles se cachent avec lui. */
export function buildShelves(shape: Shape, side: 'west' | 'south'): void {
  const b = BENCH;
  if (side === 'west') {
    for (const y of [1.95, 2.5]) shape.beam([-4.45, y, b.z - 1.1], [-4.45, y, b.z + 1.1], 0.36, 0.07, { rough: 0.01, parts: 2, tint: 0.8 });
    for (const y of [1.95, 2.5]) for (const s of [-1, 1]) shape.beam([-4.6, y - 0.28, b.z + s * 0.8], [-4.32, y - 0.04, b.z + s * 0.8], 0.06, 0.06, { rough: 0, parts: 1, tint: 0.7 });
    return;
  }
  for (const y of [1.85, 2.42]) {
    shape.beam([-2.4, y, 3.38], [1.9, y, 3.38], 0.34, 0.07, { rough: 0.012, parts: 4, tint: 0.8 });
    for (const x of [-2.1, -0.2, 1.6]) shape.beam([x, y - 0.3, 3.52], [x, y - 0.04, 3.28], 0.06, 0.06, { rough: 0, parts: 1, tint: 0.7 });
  }
  buildTies(shape, 'south');
  buildRacks(shape, 'racksSouth');
}

/** Une bougie pendue par la mèche, ou debout. `y` : le pied. */
export function candle(shape: Shape, [x, y, z]: P3, height: number, radius: number, who = 0, hung = false, tint: P3 | number = 1, sides = 5, lit = false): void {
  const lean = hung ? 0.02 : 0, look = { bone: who, tint };
  if (sides > 6) {
    // De près : la cire a fondu en cuvette et coulé d'un côté.
    shape.lathe([x, y, z], [[radius * 1.5, 0], [radius * 1.12, height * 0.05], [radius * 1.02, height * 0.3], [radius * 1.05, height * 0.62], [radius * 0.96, height * 0.9], [radius * 0.99, height * 0.985], [radius * 0.8, height], [radius * 0.3, height - 0.018], [0.007, height - 0.015], [0.005, height + 0.045]], sides, v => ({ bone: who, tint: lit ? 1 - 0.78 * smooth(0.55, 0.85, v) : tint }), prop('wax'), { wild: 0.16 });
    return;
  }
  shape.lathe([x + wobble(x * 9, y, z * 9) * lean, y, z], hung
    ? [[0, -0.02], [radius * 0.95, 0.03], [radius * 0.74, height * 0.96], [0.008, height], [0.006, height + 0.12]]
    : [[radius * 1.16, 0], [radius, height * 0.35], [radius * 0.94, height * 0.98], [0.007, height + 0.005], [0.005, height + 0.07]], 5, look, prop('wax'), { wild: 0.1 });
}

/** Coussin, pain, sac : un volume mou, plus plat dessous. */
function loaf(shape: Shape, [x, y, z]: P3, [w, h, d]: P3, turn: number, skin: Prop, who = 0, tint: P3 | number = 1): void {
  const small = Math.max(w, d) < 0.2, region = prop(skin), c = Math.cos(turn), s = Math.sin(turn);
  shape.patch(small ? 8 : 14, small ? 3 : 7, (u, v) => {
    const a = -u * Math.PI * 2, b = (v - 0.5) * Math.PI, k = Math.cos(b) ** 0.7, f = 1 + wobble(Math.cos(a) * k * 1.5 + x, b * 1.4, Math.sin(a) * k * 1.5 + z) * 0.1;
    const lx = Math.cos(a) * k * w * 0.5 * f, lz = Math.sin(a) * k * d * 0.5 * f, ly = Math.sin(b) * h * (b < 0 ? 0.35 : 0.65) * f;
    return [x + lx * c + lz * s, y + h * 0.35 + ly, z - lx * s + lz * c];
  }, (u, v) => { const a = -u * Math.PI * 2, k = Math.cos((v - 0.5) * Math.PI) ** 0.7 * 0.5; return within(region, 0.5 + Math.cos(a) * k, 0.5 + Math.sin(a) * k); }, (_, v) => ({ bone: who, tint: typeof tint === 'number' ? tint * (0.55 + 0.45 * Math.min(1, v * 2.4)) : tint }));
}

const PLATE: readonly P2[] = [[0, 0], [0.13, 0], [0.2, 0.035], [0.235, 0.055], [0.23, 0.062], [0.18, 0.035], [0.1, 0.018], [0, 0.018]];
const BOWL: readonly P2[] = [[0, 0], [0.09, 0], [0.16, 0.07], [0.19, 0.14], [0.178, 0.145], [0.14, 0.08], [0.05, 0.03], [0, 0.03]];
const JAR: readonly P2[] = [[0.1, 0], [0.16, 0.09], [0.17, 0.2], [0.11, 0.31], [0.12, 0.35], [0.1, 0.35], [0.09, 0.3], [0, 0.28]];
const POT: readonly P2[] = [[0, 0], [0.2, 0.02], [0.33, 0.13], [0.36, 0.28], [0.31, 0.44], [0.34, 0.48], [0.31, 0.49], [0.28, 0.44], [0.29, 0.4]];

/** Ce qu'on touche : vaisselle, pain, cire, étoffes, fer. */
export function buildProps(): Shape {
  const shape = new Shape(51), table = bone('table'), plates = bone('plates'), top = TABLE.top;
  for (const [x, z] of [[-0.72, -0.62], [0.7, -0.68], [0.0, -1.0]] as const) {
    shape.lathe([x, top, z], PLATE, 16, { bone: plates }, prop('pottery'), { wild: 0.02 });
    loaf(shape, [x + 0.03, top + 0.02, z + 0.02], [0.17, 0.06, 0.12], x * 3, 'crumb', plates);
  }
  loaf(shape, [-0.3, top, -0.34], [0.44, 0.2, 0.25], 0.5, 'crust', plates);
  loaf(shape, [-0.02, top, -0.24], [0.12, 0.045, 0.15], 1.1, 'crumb', plates);
  shape.lathe([0.52, top, -0.28], BOWL, 16, { bone: plates }, prop('pottery'), { wild: 0.02 });
  shape.lathe([0.78, top, -0.98], [[0, 0], [0.06, 0], [0.068, 0.15], [0.06, 0.155], [0.05, 0.03], [0, 0.03]], 9, { bone: plates }, prop('pottery'));
  shape.lathe([-0.62, top, -0.98], [[0, 0], [0.06, 0], [0.068, 0.15], [0.06, 0.155], [0.05, 0.03], [0, 0.03]], 9, { bone: plates }, prop('pottery'));
  // La bougie de la table, dans sa coupelle d'étain, des coulures au pied.
  shape.lathe([CANDLE.x, top, CANDLE.z], [[0, 0], [0.12, 0], [0.16, 0.03], [0.155, 0.036], [0.1, 0.015], [0, 0.015]], 12, { bone: table }, prop('iron'));
  candle(shape, [CANDLE.x, top + 0.012, CANDLE.z], CANDLE.y - top - 0.05, 0.037, table, false, 1, 11, true);
  for (let i = 0; i < 5; i++) { const a = i * 1.3 + 0.4; loaf(shape, [CANDLE.x + Math.cos(a) * 0.045, top + 0.01, CANDLE.z + Math.sin(a) * 0.045], [0.034, 0.05 + (i % 3) * 0.06, 0.034], a, 'wax', table); }

  hangCandles(shape, 'racksWest');

  // Le lit : paillasse, oreiller, et une couverture qui pend du côté de la pièce.
  const bed = BED;
  loaf(shape, [bed.x, bed.top - 0.27, bed.z], [bed.halfX * 2 - 0.04, 0.26, bed.halfZ * 2 - 0.08], 0, 'linen', 0, 0.8);
  loaf(shape, [bed.x + 0.02, bed.top - 0.06, bed.z + bed.halfZ - 0.34], [0.74, 0.2, 0.42], 0.08, 'linen');
  const wool = prop('blanket');
  shape.patch(14, 12, (u, v) => {
    const across = (u - 0.38) * 1.75, z = bed.z - bed.halfZ + 0.1 + v * 1.55, over = Math.max(0, across - bed.halfX + 0.03), side = Math.max(0, -across - bed.halfX + 0.06);
    const fold = wobble(u * 5, v * 6, 2) * 0.035 + Math.sin(v * 21 + u * 3) * 0.014 * (1 + over * 4), x = bed.x + Math.max(-bed.halfX + 0.04, Math.min(across, bed.halfX - 0.03)) + (over > 0 ? 0.05 + fold * 1.4 : 0);
    return [x, bed.top + 0.03 + (1 - (across / bed.halfX) ** 2 * 0.3) * 0.05 - over * 0.98 - side * 0.5 + (over > 0 ? 0 : fold) + wobble(u * 3, 1, 1) * 0.03 * v, z + over * wobble(u, v * 7, 4) * 0.12];
  }, (u, v) => within(wool, u, v), (u, _, p) => ({ tint: 1 - 0.35 * Math.max(0, 0.6 - p[1]) - (u < 0.05 ? 0.3 : 0) }));

  // L'atelier : moules, bols de cire, paquets de bougies liées.
  const b = BENCH;
  shape.lathe([b.x + 0.04, b.top, b.z + 0.75], BOWL.map(([r, y]): P2 => [r * 1.3, y * 1.2]), 12, {}, prop('pottery'));
  shape.lathe([b.x + 0.04, b.top + 0.1, b.z + 0.75], [[0.2, 0], [0, 0.004]], 12, {}, prop('wax'));
  for (let i = 0; i < 5; i++) shape.lathe([b.x - 0.14, b.top, b.z - 0.9 + i * 0.17], [[0.06, 0], [0.055, 0.34], [0.07, 0.36], [0.045, 0.36], [0.04, 0.3], [0, 0.3]], 8, {}, prop('iron'));
  for (let i = 0; i < 9; i++) shape.beam([b.x + 0.02, b.top + 0.04 + Math.floor(i / 5) * 0.065, b.z - 0.02 + (i % 5) * 0.075 + (i > 4 ? 0.04 : 0)], [b.x + 0.32, b.top + 0.04 + Math.floor(i / 5) * 0.065, b.z - 0.02 + (i % 5) * 0.075 + (i > 4 ? 0.04 : 0)], 0.07, 0.07, { rough: 0.003, parts: 1, chamfer: 0.3, region: prop('wax') });

  // Le chaudron de cire, pendu à sa crémaillère.
  const hx = HEARTH.x + 0.36, hz = HEARTH.z;
  shape.lathe([hx, 0.62, hz], POT.map(([r, h]): P2 => [r * 0.92, h * 0.92]), 14, {}, prop('iron'));
  shape.lathe([hx, 1.0, hz], [[0.27, 0], [0, 0.006]], 14, {}, prop('wax'));
  shape.tube(Array.from({ length: 9 }, (_, i): P3 => { const a = (i / 8) * Math.PI; return [hx, 1.04 + Math.sin(a) * 0.36, hz + Math.cos(a) * 0.3]; }), () => 0.014, 5, { region: prop('iron') });
  // Cendres, et un seau près de l'âtre.
  loaf(shape, [HEARTH.x + 0.36, 0.06, HEARTH.z], [0.75, 0.13, 1.2], 0, 'coal');
  loaf(shape, [SPILL.x, 0.0, SPILL.z], [SPILL.radius * 2, 0.14, SPILL.radius * 2.2], 0.4, 'coal', bone('spill'));
  return shape;
}

/** Bougies aux râteliers : la cire du jour, encore pâle. */
function hangCandles(shape: Shape, wanted: string): void {
  for (const { from, to, piece } of RACKS) {
    if (piece !== wanted) continue;
    const n = piece === 'racksSouth' ? 7 : 9;
    for (let i = 0; i < n; i++) {
      if (shape.random() < 0.08) continue;
      const t = (i + 0.5) / n, h = shape.random(0.4, 0.52), p: P3 = [from[0] + (to[0] - from[0]) * t, from[1] - h - 0.12, from[2] + (to[2] - from[2]) * t];
      candle(shape, p, h, shape.random(0.036, 0.046), bone(piece), true, shape.random(0.85, 1.05));
    }
  }
}

/** Pots, moules et paquets de bougies sur les étagères d'un mur. */
export function buildWares(side: 'west' | 'south'): Shape {
  const shape = new Shape(side === 'west' ? 52 : 53);
  const jars = side === 'west' ? [[-4.45, 1.99, -2.4, 1], [-4.44, 1.99, -1.95, 0.8], [-4.45, 1.99, -0.75, 1.1], [-4.45, 2.54, -2.2, 0.85], [-4.45, 2.54, -1.0, 0.95]] as const : [[-1.9, 1.89, 3.38, 1], [-1.4, 1.89, 3.36, 0.8], [1.35, 1.89, 3.38, 1.05], [-0.9, 2.46, 3.38, 0.9], [0.8, 2.46, 3.37, 1]] as const;
  for (const [x, y, z, k] of jars) shape.lathe([x, y, z], JAR.map(([r, h]): P2 => [r * k, h * k]), 8, { tint: shape.random(0.7, 1.05) }, prop('pottery'), { wild: 0.03 });
  const bundles = side === 'west' ? [[-4.45, 1.99, -1.45, 7], [-4.45, 2.54, -1.6, 6]] as const : [[-0.5, 1.89, 3.36, 8], [0.55, 1.89, 3.36, 6], [-1.7, 2.46, 3.36, 7]] as const;
  for (const [x, y, z, n] of bundles) for (let i = 0; i < n; i++) { const along = (i - n / 2) * 0.085, off = shape.random(-0.07, 0.07); candle(shape, side === 'south' ? [x + along, y, z + off] : [x + off, y, z + along], shape.random(0.2, 0.36), 0.036); }
  if (side === 'south') hangCandles(shape, 'racksSouth');
  return shape;
}
