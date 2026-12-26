// @ts-nocheck
import { Builder } from '../../map/build';
import { createLights } from '../../map/nature';
import { createRng } from '../../core/rng';
import { ALTAR, CELL, CHAMBER, LADDER, NAVE, PEW, PEWS, PILLARS, STAIR, STUMPS } from './layout';

/** Hauteur du sol, de la porte à la cave. `z` va vers le nord en descendant. */
export function churchFloor(z: number): number {
  const steps = (from: number, to: number, high: number, low: number, count: number) => high + (low - high) * Math.min(1, Math.ceil(((from - z) / (from - to)) * count) / count);
  if (z > STAIR.top) return 0;
  if (z > STAIR.bottom) return steps(STAIR.top, STAIR.bottom, 0, CHAMBER.y, 19);
  if (z > LADDER.top) return CHAMBER.y;
  if (z > LADDER.bottom) return steps(LADDER.top, LADDER.bottom, CHAMBER.y, CELL.y, 9);
  return CELL.y;
}
/** Le plafond à cet endroit : la caméra reste dessous. */
export function churchCeiling(z: number): number {
  if (z > STAIR.top - 0.4) return NAVE.high - 1.6;
  if (z > STAIR.bottom) return Math.max(churchFloor(z) + 3.1, CHAMBER.y + CHAMBER.high - 0.2);
  if (z > LADDER.top) return CHAMBER.y + CHAMBER.high - 0.25;
  if (z > LADDER.bottom) return Math.max(churchFloor(z) + 2.75, CELL.y + CELL.high - 0.2);
  return CELL.y + CELL.high - 0.2;
}
/** Demi-largeur où l'on tient, à cette profondeur. */
export function churchHalf(z: number): number {
  if (z > STAIR.top) return NAVE.half;
  if (z > STAIR.bottom) return STAIR.half;
  if (z > LADDER.top) return CHAMBER.half;
  if (z > LADDER.bottom) return LADDER.half;
  return CELL.half;
}

/** Les bougies de la vieille cathédrale. `hand` : celle de l'autel, qu'il prend. `crown` : les cinq qui flottent au-dessus de l'inconnu. `pews` : une par place, toutes éteintes. */
export interface ChurchCandles { readonly hand: number; readonly crown: readonly number[]; readonly altar: readonly number[]; readonly pews: readonly number[] }

/** L'intérieur : la nef, l'escalier derrière l'autel, la chambre, et la cave. Bâti des mêmes pierres que la ville. */
export function buildChurch(scene, { wall, paving, ashlar, wood, planks, bars, plain, glow }) {
  const b = new Builder(scene, 'church'), X = NAVE.x, rng = createRng(909), R = (a, c) => a + (c - a) * rng.next();
  const slab = (x0, x1, z0, z1, y0, y1, material, tint = 0.8) => b.box(X + (x0 + x1) / 2, Math.min(y0, y1), (z0 + z1) / 2, x1 - x0, Math.abs(y1 - y0), Math.abs(z1 - z0), material, tint);
  const { half: H, south, north, high } = NAVE;
  // --- La nef ---
  slab(-H, -STAIR.half, north, south, -0.4, 0, paving, 0.72); slab(STAIR.half, H, north, south, -0.4, 0, paving, 0.72); slab(-STAIR.half, STAIR.half, STAIR.top, south, -0.4, 0, paving, 0.72);
  for (const e of [-1, 1]) {
    // Les murs, percés de fenêtres hautes : la lune entre par celles de l'est.
    const x0 = e < 0 ? -H - 0.6 : H, x1 = e < 0 ? -H : H + 0.6;
    slab(x0, x1, north, south, 0, 2.7, wall, 0.62); slab(x0, x1, north, south, 5.7, high + 0.6, wall, 0.62);
    const bays = [10.6, 6.4, 2, -2.4, -6.8, -11]; let from = south;
    for (const z of bays) { slab(x0, x1, z + 0.62, from, 2.7, 5.7, wall, 0.62); from = z - 0.62; for (const s of [-1, 1]) slab(x0 - 0.04, x1 + 0.04, z + s * 0.62 - 0.07, z + s * 0.62 + 0.07, 2.6, 5.7, ashlar, 0.7); slab(x0 + 0.24, x1 - 0.24, z - 0.05, z + 0.05, 2.7, 5.7, ashlar, 0.6); slab(x0 + 0.24, x1 - 0.24, z - 0.62, z + 0.62, 4.3, 4.4, ashlar, 0.6); slab(x0 - 0.06, x1 + 0.06, z - 0.75, z + 0.75, 2.58, 2.7, ashlar, 0.7); }
    slab(x0, x1, north, from, 2.7, 5.7, wall, 0.62);
    slab(e < 0 ? -H : H - 0.14, e < 0 ? -H + 0.14 : H, north, south, 0, 0.5, ashlar, 0.55);
    for (const z of PILLARS) {
      const px = X + e * NAVE.aisle; b.box(px, 0, z, 0.86, 0.42, 0.86, ashlar, 0.7); b.cone(px, 0.42, z, 0.62, 0.58, 3.5, ashlar, R(0.7, 0.85), 10); b.box(px, 3.9, z, 0.9, 0.3, 0.9, ashlar, 0.8);
      b.arch(px, z, X + e * (H + 0.02), z, 4.1, 1.2, 0.12, ashlar, 0.6);
      if (e > 0) b.arch(X - NAVE.aisle, z, X + NAVE.aisle, z, 4.2, 2.7, 0.15, ashlar, 0.66);
    }
    PILLARS.slice(1).forEach((z, i) => b.arch(X + e * NAVE.aisle, PILLARS[i], X + e * NAVE.aisle, z, 4.2, 1.4, 0.13, ashlar, 0.66));
  }
  // La voûte, en deux pans : on ne voit que sa pente dans le noir.
  b.box(X - H / 2, high - 0.2, (south + north) / 2, H * 1.08, 0.3, south - north, wall, 0.4, 0, 0.36); b.box(X + H / 2, high - 0.2, (south + north) / 2, H * 1.08, 0.3, south - north, wall, 0.4, 0, -0.36);
  slab(-H, H, south, south + 0.6, 0, high + 1.4, wall, 0.5); slab(-H, H, north - 0.6, north, 0, high + 1.4, wall, 0.5);
  // La porte par où il est entré.
  slab(-1.25, 1.25, south - 0.12, south, 0, 3.9, planks, 0.4); for (const v of [0.6, 2, 3.3]) slab(-1.2, 1.2, south - 0.17, south - 0.12, v, v + 0.13, bars, 0.8); for (const e of [-1, 1]) slab(e * 1.45 - 0.2, e * 1.45 + 0.2, south - 0.3, south, 0, 4, ashlar, 0.7); slab(-1.75, 1.75, south - 0.3, south, 4, 4.4, ashlar, 0.7);
  for (const z of PEWS) for (const e of [-1, 1]) {
    const [a, c] = [e * PEW.from, e * PEW.to].sort((p, q) => p - q), skew = R(-0.02, 0.02), t = R(0.55, 0.75);
    b.box(X + (a + c) / 2, PEW.top - 0.07, z + 0.02, c - a, 0.08, 0.44, planks, t, skew); b.box(X + (a + c) / 2, PEW.top + 0.18, z + 0.25, c - a, 0.42, 0.07, planks, t * 0.95, skew);
    for (const x of [a + 0.06, c - 0.06]) b.box(X + x, 0, z + 0.04, 0.09, 1.28, 0.52, wood, t);
  }
  // L'autel, son marchepied, et la croix de fer derrière.
  slab(-2.3, 2.3, ALTAR.z - 1, ALTAR.z + 1.1, 0, 0.16, ashlar, 0.65); slab(-ALTAR.halfX, ALTAR.halfX, ALTAR.z - ALTAR.halfZ, ALTAR.z + ALTAR.halfZ, 0.16, ALTAR.top - 0.14, ashlar, 0.75); slab(-ALTAR.halfX - 0.12, ALTAR.halfX + 0.12, ALTAR.z - ALTAR.halfZ - 0.1, ALTAR.z + ALTAR.halfZ + 0.1, ALTAR.top - 0.14, ALTAR.top, ashlar, 0.9);
  // --- Les deux escaliers et ce qu'il y a dessous ---
  const flight = (from, to, y0, y1, count, half, roof) => {
    const run = (from - to) / count;
    for (let i = 0; i < count; i++) { const y = y0 + (y1 - y0) * (i + 1) / count, z = from - run * (i + 0.5); slab(-half, half, z - run / 2, z + run / 2, y - 0.5, y, ashlar, R(0.55, 0.68)); }
    for (const e of [-1, 1]) slab(e < 0 ? -half - 0.5 : half, e < 0 ? -half : half + 0.5, to, from, y1 - 0.4, y0 + roof, wall, 0.5);
  };
  flight(STAIR.top, STAIR.bottom, 0, CHAMBER.y, 19, STAIR.half, 0);
  // La trémie, dans la nef : un petit mur de trois côtés. Dessous, la voûte de l'escalier.
  for (const e of [-1, 1]) slab(e < 0 ? -STAIR.half - 0.24 : STAIR.half, e < 0 ? -STAIR.half : STAIR.half + 0.24, north, STAIR.top, 0, 0.55, ashlar, 0.62);
  slab(-STAIR.half, STAIR.half, STAIR.bottom - 0.4, north + 0.1, -0.9, -0.5, wall, 0.4); slab(-STAIR.half, STAIR.half, north, north + 0.35, -0.5, 1, wall, 0.45);
  const room = (half, z0, z1, floor, tall, inDoor, outDoor, tint) => {
    slab(-half, half, z1, z0, floor - 0.3, floor, paving, tint); slab(-half, half, z1, z0, floor + tall, floor + tall + 0.3, wall, tint * 0.55);
    for (const e of [-1, 1]) slab(e < 0 ? -half - 0.5 : half, e < 0 ? -half : half + 0.5, z1, z0, floor, floor + tall, wall, tint * 0.8);
    const face = (z, door, out) => { if (!door) return slab(-half, half, Math.min(z, z + out), Math.max(z, z + out), floor, floor + tall, wall, tint * 0.8); for (const e of [-1, 1]) slab(e < 0 ? -half : door.half, e < 0 ? -door.half : half, Math.min(z, z + out), Math.max(z, z + out), floor, floor + tall, wall, tint * 0.8); if (door.top < tall) slab(-door.half, door.half, Math.min(z, z + out), Math.max(z, z + out), floor + door.top, floor + tall, wall, tint * 0.8); };
    face(z0, inDoor, 0.45); face(z1, outDoor, -0.45);
  };
  room(CHAMBER.half, CHAMBER.south, CHAMBER.north, CHAMBER.y, CHAMBER.high, { half: STAIR.half, top: 3.3 }, { half: LADDER.half, top: 2.8 }, 0.62);
  for (const [x, z] of STUMPS) { b.box(X + x, CHAMBER.y, z, 0.95, 0.35, 0.95, ashlar, 0.6); b.cone(X + x, CHAMBER.y + 0.35, z, 0.72, 0.66, 1.9, ashlar, 0.62, 10); b.box(X + x, CHAMBER.y + 2.2, z, 0.95, 0.28, 0.95, ashlar, 0.62); }
  for (const [i, j] of [[0, 1], [2, 3], [0, 2], [1, 3]]) b.arch(X + STUMPS[i][0], STUMPS[i][1], X + STUMPS[j][0], STUMPS[j][1], CHAMBER.y + 2.45, 0.95, 0.13, ashlar, 0.5);
  flight(LADDER.top - 0.45, LADDER.bottom, CHAMBER.y, CELL.y, 9, LADDER.half, 2.8); slab(-LADDER.half, LADDER.half, LADDER.bottom, LADDER.top - 0.45, CHAMBER.y + 2.75, CHAMBER.y + 3.1, wall, 0.35); slab(-LADDER.half, LADDER.half, LADDER.bottom, LADDER.bottom + 0.2, CELL.y + 2.5, CHAMBER.y + 3, wall, 0.4);
  room(CELL.half, CELL.south - 0.45, CELL.north, CELL.y, CELL.high, { half: LADDER.half, top: 2.5 }, null, 0.52);
  // La grille : elle s'ouvre quand on lève sa barre.
  const gate = new Builder(scene, 'gate'); for (let i = 0; i <= 6; i++) gate.box(-LADDER.half + i * LADDER.half / 3, 0.05, 0, 0.05, 2.4, 0.05, bars, 0.9); for (const v of [0.1, 1.2, 2.35]) gate.box(0, v, 0, LADDER.half * 2, 0.08, 0.06, bars, 0.9);
  const bolt = new Builder(scene, 'bolt'); bolt.box(0, 0, 0, LADDER.half * 2 + 0.3, 0.17, 0.12, wood, 0.7);

  const spots = [], put = (x, y, z, more) => spots.push({ x: X + x, y, z, lit: false, size: 0.5, pool: y, ...more }) - 1;
  const hand = put(0.35, ALTAR.top, ALTAR.z + 0.1, { size: 0.62, tall: 0.3, lit: true, pool: ALTAR.top });
  const altar = [-0.8, -0.35, 0.85].map(x => put(x, ALTAR.top, ALTAR.z - R(-0.15, 0.2), { size: R(0.45, 0.65) }));
  const crown = Array.from({ length: 5 }, () => put(0, -30, 0, { size: 0.34, reach: 0, tall: 0.17 }));
  const pews = PEWS.flatMap(z => [-1, 1].flatMap(e => [1.3, 1.95, 2.6].map(x => put(e * x, PEW.top + 0.01, z, { size: R(0.38, 0.52), tall: R(0.1, 0.24), reach: 0 }))));
  const candles = createLights(scene, spots, 'church');
  const meshes = b.build(), gates = gate.build(), bolts = bolt.build();
  for (const mesh of [...gates, ...bolts]) mesh.unfreezeWorldMatrix();
  return { meshes, gates, bolts, candles, ids: { hand, crown, altar, pews } };
}
