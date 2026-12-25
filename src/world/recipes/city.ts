import { prop } from '../../prologue/house/atlas';
import { candle } from '../../prologue/house/furniture';
import { clamp, lerp, type P3, type Shape, smooth, within, wobble } from '../../prologue/house/shape';
import { ALTARS, GARDEN, GATE_Z, PLACE, STAIRS } from '../../map/plan';
import { bush, tree, tuft } from '../flora';
import type { Kit } from '../kit';
import { barrel, block, crate, ogive, paving, shaft, townhouse } from '../mason';
import { ALLEY_HOMES, MINSTER, SQUARE_HOMES, TOWN_HOMES } from '../town';
import { hull } from './valley';

/** La ville, zone par zone. Mêmes volumes, mêmes passages que le plan : c'est la matière qui change. */

/** Quelques bougies posées par terre. */
function cluster(kit: Kit, x: number, y: number, z: number, n: number, spread: number, kind: 'path' | 'lit' = 'path'): void {
  const rng = kit.on('wood');
  for (let i = 0; i < n; i++) { const a = rng.random(0, 6.28), r = Math.sqrt(rng.random()) * spread; kit.wick(x + Math.cos(a) * r, y, z + Math.sin(a) * r, kind, rng.random(0.7, 1.35)); }
}
/** Mur de pierre de taille, d'un point à l'autre, avec un chaperon. */
function run(kit: Kit, x0: number, z0: number, x1: number, z1: number, h: number, t = 0.8): void {
  const stone = kit.on('ashlar'), l = Math.hypot(x1 - x0, z1 - z0), turn = -Math.atan2(z1 - z0, x1 - x0), [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
  block(stone, x, -0.2, z, l, h + 0.2, t, { turn, tint: 0.86, rough: 0.06, foot: 0, cell: 2 });
  block(stone, x, h, z, l + 0.1, 0.2, t + 0.24, { turn, tint: 0.98, rough: 0.05, foot: -9 });
}
/** Touffes entre les pavés, au pied des murs. */
function weeds(kit: Kit, spots: number, at: (i: number) => readonly [number, number] | null, tall = 0.22): void {
  const grass = kit.on('foliage', '', { casts: false });
  for (let i = 0; i < spots; i++) { const p = at(i); if (!p) continue; const h = grass.random(0.4, 1) * tall; tuft(grass, p[0], 0, p[1], h, h * 1.3, grass.random() < 0.3 ? 'weeds' : 'grassShort', [grass.random(0.6, 1), grass.random(0.75, 0.95), 0.6]); }
}

export function* jetty(kit: Kit): Generator<void, void> {
  const stone = kit.on('ashlar'), slab = kit.on('slab', '', { casts: false }), wood = kit.on('wood');
  paving(slab, -12.6, 12.6, 0.7, 14.4, 2.6, (x, z) => 0.35 + 0.65 * Math.exp(-(((x + 2 + z * 0.1) / 5) ** 2)), 0.95);
  for (const [x, z, w, d] of [[0, 14.3, 25.2, 0.7], [-12.45, 7.5, 0.7, 13.6], [12.45, 7.5, 0.7, 13.6]] as const) block(stone, x, -4, z, w, 4.0, d, { tint: 0.72, foot: -1.4, rough: 0.05 });
  paving(slab, -2.5, 2.5, 14.2, 50.5, 3.2, x => 1 - Math.abs(x / 2.9) ** 3, 1, 0.004, 1.25);
  for (const s of [-1, 1]) block(stone, s * 2.45, -4, 31.6, 0.5, 4.0, 35, { tint: 0.72, foot: -1.4, rough: 0.06, cell: 2 });
  yield;
  for (let i = 0; i < 9; i++) {
    const z = 45.4 - i * 3.9;
    for (const s of [-1, 1]) {
      const lean = wobble(i, s, 3) * 0.05;
      block(stone, s * 2.62, -1.6, z, 0.52, 2.45, 0.64, { tint: stone.random(0.78, 1), foot: -1.1, rough: 0.03, tilt: lean, cell: 1 });
      block(stone, s * 2.62 - lean, 0.86, z, 0.7, 0.16, 0.82, { tint: 0.98, foot: -9, tilt: lean, cell: 2 });
      kit.wick(s * 2.62 - lean, 1.02, z);
      // Entre deux bornes, un muret bas ; par endroits il est tombé à l'eau.
      if (i < 8 && stone.random() < 0.74) block(stone, s * 2.62, -1.2, z - 1.95, 0.36, stone.random(1.45, 1.75), 3.2, { tint: stone.random(0.66, 0.9), foot: -1.1, rough: 0.07, cell: 1.1 });
    }
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) { const x = s * (5 + i * 2.1); wood.lathe([x, -0.1, 13.3], [[0.2, 0], [0.17, 0.4], [0.19, 0.72], [0.23, 0.8], [0.2, 0.9], [0, 0.92]], 8, { tint: 0.55 }); }
    crate(kit, s * 9.4, 0, 9.6, 1.5, 1.05, 1.2, wood.random(-0.4, 0.4)); crate(kit, s * 10.5, 0, 7.9, 1.1, 0.85, 1.1, wood.random(-0.4, 0.4)); barrel(kit, s * 8.2, 0, 8.5); barrel(kit, s * 10.9, 0, 10.4, 0.34, 0.9); barrel(kit, s * 9.1, 1.08, 9.5, 0.26, 0.6);
    cluster(kit, s * 7.6, 0.02, 11.8, 6, 0.9);
  }
  // Un cordage lové, un filet qui sèche.
  const rope = kit.on('props');
  for (let k = 0; k < 4; k++) rope.tube(Array.from({ length: 13 }, (_, i): P3 => { const a = (i / 12) * 6.2832; return [5.9 + Math.cos(a) * (0.36 - k * 0.03), 0.05 + k * 0.07, 11.4 + Math.sin(a) * (0.36 - k * 0.03)]; }), () => 0.045, 5, { region: prop('rope') });
  yield;
  for (const [x, z, a] of [[-6.5, 17, 0.5], [6.8, 19, -0.7], [-8, 26, 1.9], [9, 31, 0.3]] as const) { hull(wood, x, -0.86, z, a, 0.02, 0.5); wood.tube([[x + Math.sin(a) * 2.2, -0.4, z + Math.cos(a) * 2.2], [lerp(x, Math.sign(x) * 2.7, 0.5), -0.55, z + 0.8], [Math.sign(x) * 2.62, -0.1, z + 1]], () => 0.022, 4, { tint: 0.8 }); }
  // Des bougies qui flottent sur l'eau, par petits groupes.
  const drift = kit.on('ashlar');
  for (let i = 0; i < 150; i++) { const s = drift.random() < 0.5 ? -1 : 1, far = drift.random() ** 1.7, x = s * (4.6 + far * 46), z = 12 + drift.random() * 33, size = drift.random(0.75, 1.25); if (Math.abs(x) > 13.4 || z > 15.5) kit.wick(x, -0.87, z, 'lit', size); }
  weeds(kit, 60, i => [(i % 2 ? 1 : -1) * wood.random(11.4, 12.3), wood.random(1.5, 13)]);
}

export function* alley(kit: Kit): Generator<void, void> {
  const stone = kit.on('ashlar'), centre = (z: number) => (z > -13 ? -4 : z > -17 ? lerp(0, -4, (z + 17) / 4) : 0);
  paving(kit.on('slab', '', { casts: false }), -17, 17, -31, 0.8, 2.6, (x, z) => 1 - smooth(0.5, 2.8, Math.abs(x - centre(z))), 1, 0, 1.2);
  yield;
  for (const home of ALLEY_HOMES) { townhouse(kit, home); yield; }
  // Un porche au bout de la ruelle : il cadre la cathédrale.
  for (const s of [-1, 1]) { block(stone, s * 2.75, 0, -31, 1.1, 6.2, 1.6, { tint: 0.92, rough: 0.05, cell: 1.6 }); block(stone, s * 2.75, 6.2, -31, 1.42, 0.4, 1.92, { tint: 1.02, foot: -9 }); }
  ogive(stone, -2.4, -31, 2.4, -31, 5.4, 2.6, 0.34);
  block(stone, 0, 8.1, -31, 7, 1.6, 1.5, { tint: 0.86, foot: -9, rough: 0.05 });
  for (const [x, z] of [[-6.2, -3], [-1.8, -9], [-2.2, -18], [2.2, -23], [-2.2, -28]] as const) cluster(kit, x, 0.02, z, 3, 0.25);
  barrel(kit, -6.0, 0, -7.2); barrel(kit, -5.95, 0, -8.1, 0.33, 0.85); crate(kit, 2.1, 0, -19.4, 0.8, 0.62, 0.7, 0.2);
  // Une corde à linge d'une façade à l'autre : quelqu'un habite ici.
  const wood = kit.on('wood');
  wood.tube(Array.from({ length: 9 }, (_, i): P3 => { const t = i / 8; return [lerp(-3.1, 3.1, t), 6.3 - Math.sin(t * Math.PI) * 0.45, -21.2 + t * 0.7]; }), () => 0.014, 4, { tint: 0.7 });
  yield;
  weeds(kit, 90, i => { const z = wood.random(-30, 1), c = centre(z), side = i % 2 ? 1 : -1; return [c + side * wood.random(2.1, 2.45), z]; });
}

export function* square(kit: Kit): Generator<void, void> {
  const stone = kit.on('ashlar'), { x: cx, z: cz, r } = PLACE;
  paving(kit.on('slab', '', { casts: false }), -17.4, 17.4, -65.4, -30.8, 3.4, (x, z) => { const d = Math.hypot(x - cx, z - cz); return Math.max((1 - smooth(r - 4, r - 0.5, d)) * (0.55 + 0.45 * smooth(2.2, 4, d)), Math.abs(x) < 4 ? 1 - Math.abs(x) / 8 : 0); }, 1.02, 0, 1.5);
  yield;
  for (const home of SQUARE_HOMES) { townhouse(kit, home, home.rear ? 'rear' : '', false, home.rear ? 'never' : 'always'); yield; }

  // L'arbre de la place, chargé de bougies.
  const seat = kit.on('ashlar');
  shaft(seat, cx, -0.1, cz, 3.95, 3.75, 0.65, 16, { foot: 0, tile: 3 });
  seat.patch(16, 1, (u, v) => { const a = -u * 6.2832, k = lerp(1.98, 1.6, v); return [cx + Math.cos(a) * k, 0.56 - v * 0.03, cz + Math.sin(a) * k]; }, (u, v) => [u * 3, v * 0.12], { tint: 1.02 });
  kit.on('ground', '', { casts: false }).patch(12, 2, (u, v) => { const a = -u * 6.2832, k = 1.64 * (1 - v); return [cx + Math.cos(a) * k, 0.5 + v * 0.14, cz + Math.sin(a) * k]; }, (u, v) => [u, v * 0.5], { tint: [0.6, 0.62, 0.45] });
  const tips = tree(kit, '', [cx, 0.66, cz], { trunk: 4.4, girth: 0.52, leaves: 0, tint: 0.5, rise: [0.15, 0.85], lean: [0.05, 0.04] });
  tips.forEach((p, i) => { if (i % 4 === 3 && stone.random() < 0.8) kit.wick(p[0], p[1], p[2], 'path', 0.7); });
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.28; kit.wick(cx + Math.sin(a) * 1.78, 0.55, cz + Math.cos(a) * 1.78); }
  yield;
  // Le puits de marche : des gradins de cire au pied des murs, une fontaine sèche.
  weeds(kit, 130, () => { const a = stone.random(0, 6.28), d = stone.random(r - 0.5, r + 0.6); const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; return Math.abs(x) < 3.4 || Math.abs(z - cz) < 3 ? null : [x, z]; });
}

/** Les deux vantaux de fer de la grille. Ils tournent : ils sont à part, et restent en mémoire. */
export function gateLeaf(shape: Shape, side: -1 | 1): void {
  const iron = prop('iron'), rod = (x: number, y: number, h: number, w: number) => shape.beam([x, y, 0], [x, y + h, 0], w, w, { chamfer: 0, region: iron, tint: 0.4 });
  for (let i = 0; i < 9; i++) { const x = -side * (0.25 + i * 0.56), h = 4.6 + 1.5 * Math.sin((i / 8) * 1.5); rod(x, 0.15, h, 0.09); shape.lathe([x, h + 0.1, 0], [[0.05, 0], [0.12, 0.1], [0, 0.45]], 4, { tint: 0.45 }, iron); }
  for (const y of [0.4, 2.6, 4.4]) shape.beam([-side * 0.1, y, 0], [-side * 4.9, y, 0], 0.12, 0.12, { chamfer: 0, region: iron, tint: 0.4 });
}

export function* cloister(kit: Kit): Generator<void, void> {
  const stone = kit.on('ashlar'), { x0: gx0, x1: gx1, z0: gz0, z1: gz1 } = { x0: GARDEN.x0 + 0.4, x1: GARDEN.x1 - 0.4, z0: GARDEN.z0 + 0.4, z1: GARDEN.z1 - 0.4 }, N = 4;
  paving(kit.on('slab', '', { casts: false }), -47, -17.4, -57, -31, 3.4, (x, z) => { const out = Math.max(GARDEN.x0 - x, x - GARDEN.x1, GARDEN.z0 - z, z - GARDEN.z1); return out < 0 ? 0 : 1 - Math.abs(out - 3) / 4.4; }, 0.98);
  run(kit, -46.4, -56.4, -21.6, -56.4, 6.4); run(kit, -46.4, -31.6, -21.6, -31.6, 6.4); run(kit, -46.4, -56.4, -46.4, -31.6, 6.4); run(kit, -21.6, -56.4, -21.6, -46.6, 6.4); run(kit, -21.6, -41.4, -21.6, -31.6, 6.4);
  yield;
  // Les galeries. Pour se battre dans le jardin, on ouvre les deux côtés d'où la caméra regarde : ils sont à part.
  const sides = [[gx0, gz0, gx1, gz0, false], [gx0, gz0, gx0, gz1, false], [gx0, gz1, gx1, gz1, true], [gx1, gz0, gx1, gz1, true]] as const;
  for (const [ax, az, bx, bz, near] of sides) {
    const part = near ? kit.on('ashlar', 'near', { fight: 'never' }) : stone;
    for (let i = 0; i < N; i++) {
      const p = (k: number) => [ax + ((bx - ax) * k) / N, az + ((bz - az) * k) / N] as const, [x0, z0] = p(i), [x1, z1] = p(i + 1);
      for (const [x, z] of i === N - 1 ? [p(i), p(i + 1)] : [p(i)]) {
        block(part, x, 0, z, 0.8, 0.9, 0.8, { tint: 0.95, cell: 1 });
        shaft(part, x, 0.9, z, 0.42, 0.37, 2.3, 10, { tint: 1.1, tile: 5, foot: -2 });
        // Chapiteau : une corbeille qui s'ouvre, une dalle mince.
        part.lathe([x, 3.12, z], [[0.2, 0], [0.24, 0.05], [0.2, 0.1], [0.27, 0.24], [0.42, 0.36]], 8, { tint: 1.1 }); block(part, x, 3.47, z, 0.84, 0.1, 0.84, { tint: 1.08, foot: -9 });
      }
      ogive(part, x0, z0, x1, z1, 3.5, 1.5, 0.17, { tint: 1.05 });
      const along = Math.abs(bx - ax) > 1;
      block(part, (x0 + x1) / 2, 5.0, (z0 + z1) / 2, along ? Math.abs(x1 - x0) + 0.4 : 0.6, 0.95, along ? 0.6 : Math.abs(z1 - z0) + 0.4, { tint: 0.92, foot: -9, rough: 0.04 });
      if (i !== 1) block(part, (x0 + x1) / 2, 0, (z0 + z1) / 2, along ? 2.3 : 0.5, 0.75, along ? 0.5 : 2.3, { tint: 0.85, rough: 0.05, cell: 1.2 });
    }
    yield;
  }
  // Toiture des galeries, inclinée vers le jardin, sur ses chevrons.
  for (const [x, z, turn, near] of [[-34, -53, 0, false], [-43, -44, Math.PI / 2, false], [-34, -35, Math.PI, true], [-25, -44, -Math.PI / 2, true]] as const) {
    const roof = kit.on('tile', near ? 'near' : '', { fight: near ? 'never' : 'always' }), wood = kit.on('wood', near ? 'near' : '', { fight: near ? 'never' : 'always' }), c = Math.cos(turn), s = Math.sin(turn);
    const at = (lx: number, ly: number, lz: number): P3 => [x + lx * c + lz * s, 6.35 + ly - lz * 0.245, z - lx * s + lz * c];
    // Le pan s'arrête en biais aux angles, comme un vrai toit de cloître.
    const wide = (lz: number) => 12.4 - (lz + 3.7) * 0.98;
    roof.patch(14, 4, (u, v) => { const lz = lerp(3.8, -3.7, v), lx = (u * 2 - 1) * wide(lz); return at(lx, 0.12 + wobble(lx * 0.5, lz, turn) * 0.09 - Math.sin(u * 9 + turn) * 0.03, lz); }, (u, v) => [u * 7.6, v * 2.4], (u, v) => ({ tint: 0.78 + wobble(u * 9, v * 3, turn) * 0.2 }));
    roof.patch(8, 1, (u, v) => { const lz = lerp(-3.7, 3.8, v), lx = (u * 2 - 1) * wide(lz); return at(lx, -0.12, lz); }, (u, v) => [u, v], { tint: 0.22 });
    for (let k = 0; k <= 12; k++) { const t = (k / 12) * 2 - 1; wood.beam(at(t * wide(3.7), -0.16, 3.75), at(t * wide(3.7) * 1.0, -0.16, -3.4), 0.13, 0.16, { chamfer: 0, tint: 0.5, ends: false }); }
    wood.beam(at(-wide(3.8), 0.02, 3.86), at(wide(3.8), 0.02, 3.86), 0.07, 0.22, { chamfer: 0, tint: 0.55, parts: 6, rough: 0.03 });
  }
  yield;
  // Le jardin : une herbe que plus personne ne coupe, un if, quatre carrés de buis redevenus sauvages.
  const earth = kit.on('ground', '', { casts: false }), flat = () => 0;
  earth.patch(10, 10, (u, v) => { const x = lerp(gx0, gx1, u), z = lerp(gz1, gz0, v); return [x, 0.03 + wobble(x * 0.7, 1, z * 0.7) * 0.05, z]; }, (_, __, [x, , z]) => [x / 4, z / 4], (_, __, [x, , z]) => { const g = 0.6 + wobble(x, 2, z) * 0.4; return { tint: [lerp(0.75, 0.5, g), lerp(0.7, 0.72, g), lerp(0.6, 0.4, g)] }; });
  const grass = kit.on('foliage', '', { casts: false });
  for (let i = 0; i < 420; i++) { const x = grass.random(gx0 + 0.4, gx1 - 0.4), z = grass.random(gz0 + 0.4, gz1 - 0.4), h = grass.random(0.08, 0.22); tuft(grass, x, 0.03, z, h, h * 1.6, grass.random() < 0.25 ? 'weeds' : grass.random() < 0.5 ? 'grassTall' : 'grassShort', [grass.random(0.65, 1.05), grass.random(0.85, 1.05), 0.65]); }
  // Le combat se joue au milieu : ce qui y gênerait est à part.
  kit.on('foliage', 'box', { fight: 'never' });
  for (const [x, z] of [[-36.6, -46.6], [-31.4, -46.6], [-36.6, -41.4], [-31.4, -41.4]] as const) bush(kit, 'box', x, z, flat, 1.05, 0.75, 0.1, 12);
  const [ax, az] = [ALTARS[0]!.x, ALTARS[0]!.z];
  altar(kit, ax, az);
  cluster(kit, -24, 0.02, -39.6, 4, 0.5); cluster(kit, -24, 0.02, -48.6, 4, 0.5); cluster(kit, -44.6, 0.02, -34, 5, 0.7); cluster(kit, -44.6, 0.02, -54, 5, 0.7);
  weeds(kit, 60, i => [i % 2 ? grass.random(-45.8, -45.3) : grass.random(-22.4, -22.1), grass.random(-55.6, -32.4)], 0.18);
}

/** Une vasque de pierre qui attend sa flamme. */
function altar(kit: Kit, x: number, z: number): void {
  const stone = kit.on('ashlar');
  for (const [k, h] of [[1.12, 0.2], [0.92, 0.38]] as const) shaft(stone, x, 0, z, k * 2, k * 1.92, h, 8, { tile: 3, foot: 0 });
  for (const [k, y] of [[0.96, 0.38], [1.1, 0.2]] as const) stone.patch(8, 1, (u, v) => { const a = -u * 6.2832, r = k * (1 - v); return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; }, (u, v) => [u, v * 0.3]);
  stone.lathe([x, 0.38, z], [[0.44, 0], [0.4, 0.1], [0.3, 0.2], [0.28, 0.62], [0.34, 0.8], [0.42, 0.9], [0.78, 1.18], [0.88, 1.34], [0.8, 1.38], [0.62, 1.24], [0, 1.2]], 12, { tint: 1.1 });
  kit.wick(x, 1.62, z, 'altar', 3.2, 0.02);
}

export function* graveyard(kit: Kit): Generator<void, void> {
  const stone = kit.on('ashlar'), pave = kit.on('slab', '', { casts: false }), way = (x: number, z: number) => 1 - smooth(0.8, 2.6, Math.abs(z + 44 - wobble(x * 0.2, 1, 1) * 1.2));
  paving(pave, 17.2, 23.4, -58, -30, 3.4, (_, z) => 1 - smooth(2, 5, Math.abs(z + 44)), 0.95);
  kit.on('ground', '', { casts: false }).patch(20, 22, (u, v) => { const x = lerp(21.8, 46.6, u), z = lerp(-29.4, -58.6, v); return [x, 0.015 + wobble(x * 0.4, 1, z * 0.4) * 0.03 + smooth(22, 24, x) * 0.02, z]; }, (_, __, [x, , z]) => [x / 4, z / 4], (_, __, [x, , z]) => { const g = clamp(1 - way(x, z) + wobble(x * 0.6, 2, z * 0.6) * 0.3), k = 0.9 + wobble(x * 0.3, 8, z * 0.3) * 0.15; return { tint: [lerp(0.8, 0.52, g) * k, lerp(0.74, 0.7, g) * k, lerp(0.64, 0.4, g) * k] }; });
  run(kit, 21.6, -58.4, 46.4, -58.4, 2.7); run(kit, 21.6, -29.6, 46.4, -29.6, 2.7); run(kit, 46.4, -58.4, 46.4, -29.6, 2.7); run(kit, 21.6, -58.4, 21.6, -46.6, 2.7); run(kit, 21.6, -41.4, 21.6, -29.6, 2.7);
  for (const z of [-46.8, -41.2]) { block(stone, 21.6, 0, z, 1.3, 4.3, 1.3, { rough: 0.05, cell: 1.5 }); block(stone, 21.6, 4.3, z, 1.7, 0.22, 1.7, { tint: 1.05, foot: -9 }); shaft(stone, 21.6, 4.52, z, 1.9, 0, 1.2, 4, { tint: 0.9, foot: -9, turn: Math.PI / 4 }); }
  yield;
  const mound = kit.on('ground', '', { casts: false }), wax = kit.on('props');
  for (let i = 0; i < 6; i++) for (let j = 0; j < 7; j++) {
    const x = 25.4 + i * 3.5 + stone.random(-0.5, 0.5), z = -56 + j * 4 + stone.random(-0.6, 0.6);
    if (Math.abs(z + 44) < 2.6 || Math.hypot(x - 41.5, z + 35) < 3.4 || stone.random() < 0.14) continue;
    const tint = stone.random(0.74, 1.08), tilt = stone.random(-0.14, 0.14), kind = stone.random(), turn = stone.random(-0.12, 0.12);
    // Au milieu, on se bat : ces tombes-là sont à part.
    const middle = x > 28.6 && x < 42.2 && z > -51.5 && z < -31, part = middle ? kit.on('ashlar', 'near', { fight: 'never' }) : stone;
    if (!middle) mound.patch(5, 5, (u, v) => { const a = u * 2 - 1, b = 1 - v * 2; return [x + a * 0.55, 0.03 + Math.max(0, 1 - Math.max(a ** 4, b ** 4)) ** 0.6 * 0.17, z + 1.15 + b * 0.85]; }, (u, v) => [u * 0.3, v * 0.5], { tint: [0.6, 0.62, 0.44] });
    block(part, x, -0.12, z, 1.15, 0.28, 0.6, { tint, turn, cell: 1.2 });
    const at = (lx: number, ly: number): P3 => [x + lx * Math.cos(tilt) - ly * Math.sin(tilt), 0.14 + ly * Math.cos(tilt) + lx * Math.sin(tilt), z];
    if (kind < 0.45) {
      const h = part.random(1.1, 1.65);
      for (const d of [1, -1]) part.patch(6, 6, (u, v) => { const lx = (u * 2 - 1) * 0.44 * d, p = at(lx, v * h * (1 - 0.2 * Math.abs(u * 2 - 1) ** 2.4)); return [p[0], p[1], p[2] + d * 0.1 + wobble(lx * 4, v * 4, x) * 0.012]; }, (u, v) => [x + u * 0.22, v * h * 0.24], (_, v) => ({ tint: tint * (0.6 + 0.45 * v) }));
      part.patch(8, 1, (u, v) => { const lx = (u * 2 - 1) * 0.44, p = at(lx, h * (1 - 0.2 * Math.abs(u * 2 - 1) ** 2.4)); return [p[0], p[1], p[2] + 0.1 - v * 0.2]; }, (u, v) => [u * 0.22, v * 0.05], { tint });
      for (const e of [-1, 1]) part.patch(1, 3, (u, v) => { const p = at(e * 0.44, v * h * 0.8); return [p[0], p[1], p[2] + (0.1 - u * 0.2) * e]; }, (u, v) => [u * 0.05, v * h * 0.24], { tint: tint * 0.8 });
    } else if (kind < 0.8) { part.beam(at(0, -0.1), at(0, 1.95), 0.2, 0.2, { tint, rough: 0.015 }); part.beam(at(-0.52, 1.35), at(0.52, 1.35), 0.2, 0.2, { tint, rough: 0.015 }); }
    else { shaft(part, x, 0.1, z, 0.78, 0.42, 2.2, 4, { tint, turn: 0.78 }); shaft(part, x, 2.3, z, 0.66, 0, 0.5, 4, { tint, turn: 0.78, foot: -9 }); }
    if (stone.random() < 0.45 && !middle) cluster(kit, x, 0.14, z + 0.65, 1 + Math.floor(stone.random() * 2), 0.25, stone.random() < 0.45 ? 'lit' : 'path');
    if (stone.random() < 0.3 && !middle) for (let k = 0; k < 3; k++) candle(wax, [x + stone.random(-0.4, 0.4), 0.14, z + 0.45 + stone.random(-0.1, 0.1)], stone.random(0.06, 0.14), 0.045, 0, false, 0.9, 7);
  }
  yield;
  for (const [x, z] of [[25, -33], [43.5, -54], [44, -45]] as const) { const tips = tree(kit, '', [x, 0, z], { trunk: 3.4, girth: 0.36, leaves: 0, depth: 2, tint: 0.48, rise: [0.2, 0.9], lean: [wobble(x, 1, z) * 0.5, 0.1] }); tips.forEach((p, i) => { if (i % 5 === 4) kit.wick(p[0], p[1], p[2], 'path', 0.7); }); }
  altar(kit, ALTARS[1]!.x, ALTARS[1]!.z);
  const grass = kit.on('foliage', '', { casts: false });
  for (let i = 0; i < 1050; i++) { const x = grass.random(22.4, 46), z = grass.random(-58, -30), g = 1 - way(x, z); if (grass.random() > g || Math.hypot(x - 41.5, z + 35) < 1.7) continue; const edge = smooth(2.2, 0.3, Math.min(x - 22, 46.2 - x, z + 58.2, -29.8 - z)), h = grass.random(0.1, 0.26) * (1 + edge * 0.9); tuft(grass, x, 0.03, z, h, h * 1.35, grass.random() < 0.2 ? 'weeds' : grass.random() < 0.5 ? 'grassTall' : 'grassShort', [grass.random(0.6, 1.05), grass.random(0.8, 1), 0.62]); }
}

export function* forecourt(kit: Kit): Generator<void, void> {
  const stone = kit.on('ashlar'), slab = kit.on('slab', '', { casts: false }), top = STAIRS.top;
  for (const s of [-1, 1]) {
    block(stone, s * 32, -1, -62.6, 53, 8.6, 1.8, { tint: 0.8, rough: 0.1, foot: 0, cell: 3 });
    // Créneaux, et contreforts qui ne s'alignent pas tout à fait.
    for (let i = 0; i < 6; i++) block(stone, s * (10 + i * 9 + wobble(i, s, 1) * 0.5), 0, -61.4, 1.5, 6.6 + wobble(i, s, 4) * 0.6, 1.6, { tint: 0.88, rough: 0.07, cell: 2 });
    for (let i = 0; i < 18; i++) if (stone.random() > 0.16) block(stone, s * (7.2 + i * 2.9), 7.6, -62.6, 1.5, stone.random(0.75, 1), 1.5, { tint: 0.82, foot: -9, rough: 0.06, cell: 4 });
    block(stone, s * 5.9, 0, GATE_Z, 1.7, 7.2, 1.9, { rough: 0.05, cell: 1.8 }); block(stone, s * 5.9, 7.2, GATE_Z, 2.1, 0.45, 2.3, { tint: 1.08, foot: -9 }); shaft(stone, s * 5.9, 7.6, GATE_Z, 2.5, 0, 2.4, 4, { tint: 0.95, foot: -9, turn: Math.PI / 4 });
    block(stone, s * 7.1, -1, -75.5, 1.7, 11.4, 23, { tint: 0.82, rough: 0.07, foot: 0 });
    // Rampe en gradins.
    for (let i = 0; i < 6; i++) { const z = -66.5 - i * 3.6, y = ((i + 1) / 6) * top; block(stone, s * 6.55, y - 2.2, z, 1.2, 3.3, 1.3, { rough: 0.03, foot: y - 2, cell: 2 }); block(stone, s * 6.55, y + 1.1, z, 1.4, 0.14, 1.5, { tint: 1.06, foot: -9 }); kit.wick(s * 6.55, y + 1.24, z, 'path', 1.3); }
    block(stone, s * 24, 0, -92, 33, top - 0.01, 60, { tint: 0.7, rough: 0.1, foot: 0, cell: 4 });
  }
  yield;
  ogive(stone, -5.1, GATE_Z, 5.1, GATE_Z, 6.4, 3.2, 0.36, { tint: 1.05 });
  // Les marches : usées au milieu par des siècles de pas.
  const steps = 24;
  for (let i = 0; i < steps; i++) {
    const z0 = STAIRS.z0 - (i * 21) / steps, z1 = z0 - 21 / steps, y0 = (i * top) / steps, y1 = ((i + 1) * top) / steps, worn = (x: number) => -0.05 * Math.exp(-((x / 2.6) ** 2)) + wobble(x * 0.7, i, 2) * 0.018, look = (_: number, __: number, p: P3) => ({ tint: (0.72 + 0.32 * Math.exp(-((p[0] / 3.2) ** 2))) * (0.92 + wobble(p[0] * 0.5, i, 3) * 0.12) });
    slab.patch(8, 1, (u, v) => { const x = lerp(-6.4, 6.4, u); return [x, lerp(y0 - 0.1, y1 + worn(x), v), z0 - v * 0.02 + wobble(x, i, 1) * 0.02]; }, (u, v) => [u * 3.6 + i * 0.3, v * 0.11 + i * 0.17], (u, v) => ({ tint: (0.42 + 0.4 * v) * (0.9 + wobble(u * 6, i, 1) * 0.15) }));
    slab.patch(8, 1, (u, v) => { const x = lerp(-6.4, 6.4, u); return [x, y1 + worn(x), lerp(z0 - 0.02, z1 - 0.03, v)]; }, (u, v) => [u * 3.6 + i * 0.3, v * 0.25 + i * 0.17 + 0.1], look);
  }
  paving(slab, -20, 20, -120, -85.9, 3.4, (x, z) => 1 - smooth(2, 15, Math.abs(x)) * 0.7 - smooth(-97, -100, z) * 0.3, 1, top + 0.012, 1.9);
  yield;
  weeds(kit, 90, i => [(i % 2 ? 1 : -1) * stone.random(4.6, 14), stone.random(-60.2, -59.4)], 0.24);
}

/** La cathédrale. `kit.on(…)` seulement : elle a sa propre lumière, qui en dessine la pierre à contre-jour. */
export function* minster(kit: Kit): Generator<void, void> {
  const far = kit.on('ashlar', '', { casts: false }), tile = kit.on('tile', '', { casts: false }), dark = kit.on('props', '', { casts: false }), glow = kit.on('glow', '', { casts: false }), wood = kit.on('wood', '', { casts: false }), { y: Y, z: F } = MINSTER, coal = prop('coal');
  const wall = (x: number, y: number, z: number, w: number, h: number, d: number, tint = 0.9, cell = 6) => block(far, x, y, z, w, h, d, { tint, tile: 5, rough: 0.05, foot: Y, cell });
  const prism = (into: Shape, x: number, y: number, z: number, w: number, h: number, d: number, tint: number, tilesize = 5) => {
    for (const s of [1, -1]) into.patch(Math.max(1, Math.round(d / 7)), 3, (u, v) => { const lz = (1 - u * 2) * (d / 2) * s; return [x + s * (w / 2) * (1 - v), y + h * v - Math.sin(u * Math.PI) * (d > 10 ? 0.25 : 0), z + lz]; }, (u, v) => [(u * d) / tilesize, (v * Math.hypot(w / 2, h)) / tilesize], (_, v) => ({ tint: tint * (0.85 + 0.15 * v) }));
    for (const s of [1, -1]) far.patch(1, 3, (u, v) => [x + (u * 2 - 1) * (w / 2) * (1 - v) * s, y + h * v, z + (d / 2) * s], (_, __, p) => [p[0] / 5, p[1] / 5], { tint: tint * 0.95 });
  };
  /** Une baie noire : rien ne vit derrière. */
  const void_ = (x: number, y: number, z: number, w: number, h: number) => dark.facet([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], [within(coal, 0.02, 0.02), within(coal, 0.16, 0.02), within(coal, 0.16, 0.2), within(coal, 0.02, 0.2)], { tint: [0.5, 0.65, 0.95] });
  wall(0, Y, F - 22, 27, 33, 42, 0.84); prism(tile, 0, Y + 33, F - 22, 28.4, 13, 43, 0.8, 3.2);
  wall(0, Y, F + 0.2, 17, 12.4, 3.2, 0.96, 3); prism(far, 0, Y + 12.4, F + 0.4, 9, 6.4, 3.2, 1);
  prism(far, 0, Y + 33, F - 0.6, 16, 9, 1.6, 0.96); shaft(far, 0, Y + 42, F - 0.6, 0.5, 0.3, 3.4, 4, { foot: -9 });
  yield;
  for (const s of [-1, 1]) {
    const x = s * 13.4;
    wall(x, Y, F - 3.4, 9.6, 47, 9.6, 0.9, 4.8);
    for (const [cx, cz] of [[-4.6, 4.6], [4.6, 4.6], [-4.6, -4.6], [4.6, -4.6]] as const) { wall(x + cx, Y, F - 3.4 + cz, 1.9, 38, 1.9, 1, 9); shaft(far, x + cx, Y + 38, F - 3.4 + cz, 2.5, 0, 6, 4, { tint: 0.95, foot: -9, turn: Math.PI / 4 }); shaft(far, x + cx, Y + 47, F - 3.4 + cz, 1.5, 0, 6.5, 6, { foot: -9 }); }
    for (const y of [12.4, 24, 35.6, 46]) { block(far, x, Y + y, F - 3.4, 11.5, 0.7, 11.5, { tint: 1.12, foot: -99, tile: 5, cell: 6 }); block(far, x, Y + y - 0.35, F - 3.4, 10.9, 0.35, 10.9, { tint: 0.85, foot: -99, tile: 5, cell: 12 }); }
    shaft(tile, x, Y + 47, F - 3.4, 9.8, 0, s < 0 ? 26 : 15, 8, { tint: 0.82, foot: -99, tile: 3.2, turn: Math.PI / 8 });
    for (const [y, h] of [[14.4, 7.6], [26, 7.6], [37.4, 7]] as const) for (const k of [-1.7, 1.7]) {
      void_(x + k, Y + y, F + 1.46, 1.8, h);
      ogive(far, x + k - 0.95, F + 1.5, x + k + 0.95, F + 1.5, Y + y + h - 0.6, 1.7, 0.22, { tint: 1.15 }, 5, 5);
      for (const q of [-0.95, 0.95]) shaft(far, x + k + q, Y + y, F + 1.5, 0.36, 0.36, h - 0.4, 6, { tint: 1.1, foot: -99 });
      // Un meneau, et l'appui.
      shaft(far, x + k, Y + y, F + 1.55, 0.2, 0.2, h - 0.2, 5, { tint: 1.05, foot: -99 }); block(far, x + k, Y + y - 0.3, F + 1.5, 2.5, 0.3, 0.6, { tint: 1.12, foot: -99 });
    }
    yield;
    // Contreforts et arcs-boutants.
    for (let i = 0; i < 4; i++) { const z = F - 13 - i * 8.5; wall(s * 22, Y, z, 2, 19, 2.6, 0.85, 7); shaft(far, s * 22, Y + 19, z, 2.9, 0, 6, 4, { tint: 0.92, foot: -9, turn: Math.PI / 4 }); far.tube([[s * 22, Y + 17.5, z], [s * 19.4, Y + 21.5, z], [s * 16.6, Y + 24, z], [s * 13.4, Y + 25, z]], () => 0.55, 6, { tint: 0.88 }, [4, 4]); }
  }
  yield;
  // Portails : trois voussures emboîtées, et la porte centrale entrouverte sur la lumière.
  for (const [x, w, h] of [[0, 5.2, 6.6], [-6.4, 3, 4.6], [6.4, 3, 4.6]] as const) {
    for (let k = 0; k < 3; k++) { const g = k * 0.42, z = F + 1.9 + k * 0.28; ogive(far, x - w / 2 - g, z, x + w / 2 + g, z, Y + h * 0.62, h * 0.55 + g, 0.24, { tint: 1.12 }, 6, 8); for (const q of [-1, 1]) { shaft(far, x + q * (w / 2 + g), Y, z, 0.46, 0.42, h * 0.62, 8, { tint: 1.1, foot: Y }); block(far, x + q * (w / 2 + g), Y + h * 0.6, z, 0.6, 0.2, 0.6, { tint: 1.15, foot: -9 }); } }
    const planks = Math.round(w / 0.42);
    for (let k = 0; k < planks; k++) { const px = x - w / 2 + (k + 0.5) * (w / planks); if (Math.abs(px) < 0.22) continue; wood.beam([px, Y, F + 1.84], [px, Y + h * 0.66, F + 1.84], w / planks - 0.02, 0.1, { chamfer: 0, tint: wood.random(0.32, 0.46), up: [0, 0, 1] }); }
    for (const t of [0.14, 0.36, 0.56]) for (const q of [-1, 1]) wood.beam([x + q * w * 0.47, Y + h * t, F + 1.92], [x + q * w * 0.1, Y + h * t, F + 1.92], 0.05, 0.13, { chamfer: 0, tint: 0.16 });
    far.patch(6, 3, (u, v) => { const a = (u * 2 - 1) * w * 0.5 * Math.sqrt(1 - v * 0.96); return [x + a, Y + h * 0.66 + v * h * 0.5, F + 1.84]; }, (u, v) => [u * w * 0.2, v * 0.4], { tint: 0.55 });
  }
  glow.facet([-0.25, Y, F + 1.86], [0.25, Y, F + 1.86], [0.25, Y + 4.3, F + 1.86], [-0.25, Y + 4.3, F + 1.86], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  // Galerie de colonnettes sous la rosace.
  for (let i = 0; i < 11; i++) shaft(far, -7.5 + i * 1.5, Y + 13, F + 0.75, 0.34, 0.34, 3.3, 6, { tint: 1.12, foot: -99 });
  block(far, 0, Y + 16.3, F + 0.6, 17, 0.6, 1.3, { tint: 1.1, foot: -99, cell: 4 });
  // Le fond noir de la rosace, et son cercle de pierre.
  dark.patch(32, 1, (u, v) => { const a = u * 6.2832, r = 7.3 * (1 - v); return [Math.cos(a) * r, Y + 25 + Math.sin(a) * r, F - 0.9]; }, (u, v) => within(coal, 0.1 + u * 0.1, 0.1 + v * 0.05), { tint: 0.25 });
  for (const [r, t] of [[7.4, 0.55], [8.1, 0.4]] as const) far.tube(Array.from({ length: 41 }, (_, i): P3 => [Math.sin((i / 40) * 6.2832) * r, Y + 25 + Math.cos((i / 40) * 6.2832) * r, F - 0.85]), () => t, 6, { tint: 1.15 }, [4, 4]);
  for (const s of [-1, 1]) { cluster(kit, s * 4.2, Y + 0.02, F + 4.2, 9, 1.1); cluster(kit, s * 10.5, Y + 0.02, F + 3.8, 7, 1.0); }
}

export function* town(kit: Kit): Generator<void, void> {
  // Le sol de toute la ville, sous les zones détaillées.
  kit.on('slab', '', { casts: false }).patch(16, 9, (u, v) => { const x = lerp(-78, 78, u), z = lerp(0.6, -64.6, v); return [x, -0.07 - smooth(60, 78, Math.abs(x)) * 1.4, z]; }, (_, __, [x, , z]) => [x / 3.4, z / 3.4], (_, __, [x, , z]) => ({ tint: 0.62 + wobble(x * 0.1, 1, z * 0.1) * 0.15 }));
  const quay = kit.on('ashlar', '', { casts: false });
  for (const s of [-1, 1]) block(quay, s * 45, -4, 0.4, 65, 4, 0.8, { tint: 0.7, foot: -1.4, cell: 6, rough: 0.05 });
  yield;
  for (const [i, home] of TOWN_HOMES.entries()) { townhouse(kit, home, '', true); if (i % 6 === 5) yield; }
}
