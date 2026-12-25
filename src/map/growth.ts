// @ts-nocheck
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { createRng } from '../core/rng';
import { leaf } from '../prologue/house/atlas';
import { GROUNDS } from './plan';

/** Vrai si ce point ne gêne ni le combat ni la caméra. `behind` : ce qui est derrière l'adversaire reste. */
export const isClear = (ground, x, z, behind = -8.5) => { const dx = x - GROUNDS[ground].x, dz = z - GROUNDS[ground].z; return dx < -6.8 || dx > 8.6 || dz < behind || dz > 13; };

/**
 * Ce qui pousse et ce qui pend : herbes folles, lierre, linge. Des images découpées, celles du prologue, un seul dessin par lieu.
 * Son hasard est à part : en ajouter ne déplace rien d'autre.
 */
export function createGrowth(scene, material) {
  const rng = createRng(1312), R = (a, b) => a + (b - a) * rng.next();
  /** Une image découpée : `right` et `up` sont ses demi-côtés, `normal` dit d'où elle prend la lumière. */
  const card = (b, center, right, up, normal, name, tint) => {
    const { u, v, w, h } = leaf(name), positions = [], normals = [], uvs = [];
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { positions.push(...center.map((c, i) => c + right[i] * s + up[i] * t)); normals.push(...normal); uvs.push(u + w * (s + 1) / 2, v + h * (t + 1) / 2); }
    const m = new Mesh('card', scene), data = new VertexData(); Object.assign(data, { positions, normals, uvs, indices: [0, 1, 2, 0, 2, 3] }); data.applyToMesh(m);
    b.add(m, material, tint, 4, 0, true);
  };
  /** Une touffe : deux images croisées. */
  const tuft = (b, x, z, size = 1, y = 0) => {
    const kind = ['grassTall', 'grassShort', 'grassShort', 'weeds', 'fern'][Math.floor(rng.next() * 5)], a = R(0, 3.14), h = R(0.22, 0.42) * size * (kind === 'weeds' ? 1.35 : 1), w = R(0.26, 0.42) * size, k = R(0.55, 0.95);
    for (const t of [a, a + 1.5]) card(b, [x, y + h - 0.03, z], [Math.cos(t) * w, 0, Math.sin(t) * w], [R(-0.06, 0.06), h, R(-0.06, 0.06)], [0, 1, 0], kind, [k * 0.8, k * 0.92, k * 0.72]);
  };
  /** Des touffes semées dans un rectangle, seulement là où `keep` le permet. */
  const meadow = (b, x0, x1, z0, z1, count, keep = () => true, size = 1) => { for (let i = 0; i < count; i++) { const x = R(x0, x1), z = R(z0, z1), s = R(0.7, 1.3) * size; if (keep(x, z)) tuft(b, x, z, s); } };
  /** Au pied d'un mur, là où l'on ne marche pas. */
  const verge = (b, x0, z0, x1, z1, count, keep = () => true) => { for (let i = 0; i < count; i++) { const t = rng.next(), x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; if (keep(x, z)) tuft(b, x, z, R(0.5, 0.95)); } };
  /** Du lierre contre un mur : large au pied, il se perd en montant. `a` : vers où regarde le mur. */
  const ivy = (b, x, z, a, wide, high, y = 0) => {
    const nx = Math.sin(a), nz = Math.cos(a), count = Math.round(wide * high * 2.6), lean = R(-0.3, 0.3);
    for (let i = 0; i < count; i++) {
      const t = rng.next() ** 1.25, side = (R(-0.5, 0.5) * (1 - t * 0.72) + lean * t) * wide, s = R(0.3, 0.52) * (1 - t * 0.35), out = R(0.05, 0.17), spin = R(0, 6.28), k = R(0.42, 0.85), cu = Math.cos(spin) * s, su = Math.sin(spin) * s, tip = R(0.02, 0.16);
      card(b, [x + nz * side + nx * out, y + 0.15 + t * high, z - nx * side + nz * out], [nz * cu + nx * tip * s, su, -nx * cu + nz * tip * s], [-nz * su, cu, nx * su], [nx * 0.8, 0.6, nz * 0.8], rng.next() < 0.6 ? 'foliageA' : 'foliageB', [k * 0.62, k * 0.8, k * 0.6]);
    }
  };
  /** Une corde tendue entre deux façades, et les draps qu'on a oubliés dessus. */
  const washing = (b, from, to, count, rope) => {
    const [ax, ay, az] = from, [bx, by, bz] = to, long = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / long, dz = (bz - az) / long, sag = 0.05 * long, at = t => [ax + (bx - ax) * t, ay + (by - ay) * t - sag * 4 * t * (1 - t), az + (bz - az) * t];
    b.tube(Array.from({ length: 9 }, (_, i) => at(i / 8)), 0.018, rope, 1, 4);
    for (let i = 0; i < count; i++) { const w = R(0.45, 0.7), h = R(0.5, 0.85), [x, y, z] = at((i + 0.5) / count * 0.8 + 0.1 + R(-0.02, 0.02)), swing = R(-0.12, 0.12), k = R(0.5, 0.75); card(b, [x + dz * swing * 0.5, y - h, z - dx * swing * 0.5], [dx * w, 0, dz * w], [-dz * swing * 0.5, h, dx * swing * 0.5], [dz * 0.8, 0.6, -dx * 0.8], 'sheet', k); }
  };
  return { tuft, meadow, verge, ivy, washing };
}
