// @ts-nocheck
import { Builder } from './build';
import { isClear } from './growth';
import { BAYS, BRIDGES, CANAL, CARGO, COLUMNS, groundAt, HALL, ORCHARD, POSTS, RUINS, STALLS, WELL } from './plan';

/**
 * Les cinq lieux ajoutés autour de la première carte : le port et les halles à l'ouest, le canal à l'est,
 * le verger derrière le cloître, la chapelle en ruine derrière le cimetière.
 * Chacun est un groupe à part : on ne dessine que ceux qu'on peut voir d'où l'on est.
 * Formes simples, avec les matières de la carte. Les vrais objets (étals, bateaux, grue) sont à demander à Astra.
 */
export function createQuarters({ scene, fight, finish, house, branch, candle, cluster, R, rng, wall, paving, slate, wood, planks, bars, ashlar, small, earth, dim, growth }) {
  const linen = small('linen', [0.72, 0.7, 0.66]), sack = small('sack', [0.95, 0.9, 0.8]);
  /** En combat, on dégage la place de se battre et de filmer. */
  const free = (ground, x, z, behind) => !fight || isClear(ground, x, z, behind);
  const run = (b, x0, z0, x1, z1, h, t = 0.8, y = 0) => b.box((x0 + x1) / 2, y, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0), h, t, wall, R(0.75, 0.95), -Math.atan2(z1 - z0, x1 - x0));
  const crate = (b, x, z, s, y = 0) => { const a = R(-0.35, 0.35); b.box(x, y, z, s, s * 0.9, s, planks, R(0.8, 1.3), a); b.box(x, y + s * 0.38, z, s * 1.04, s * 0.12, s * 1.04, wood, 0.6, a); };
  const barrel = (b, x, z, y = 0) => { b.cone(x, y, z, 0.62, 0.78, 0.5, wood, R(0.9, 1.4), 9); b.cone(x, y + 0.5, z, 0.78, 0.62, 0.5, wood, R(0.9, 1.4), 9); b.cone(x, y + 0.42, z, 0.82, 0.82, 0.12, bars, 1, 9); };
  /** Une porte percée dans un mur : deux piles, un arc, et le mur qui continue au-dessus. `along` : le sens du mur. */
  const doorway = (b, x, z, width, top, along, height) => {
    const [ax, az] = along === 'x' ? [width / 2 + 0.35, 0] : [0, width / 2 + 0.35];
    for (const s of [-1, 1]) { b.box(x + ax * s, 0, z + az * s, 0.95, top, 0.95, wall, 1); b.box(x + ax * s, top, z + az * s, 1.15, 0.25, 1.15, ashlar, 1); }
    b.arch(x - ax, z - az, x + ax, z + az, top - 1, 1.5, 0.24, wall, 1.05);
    if (height > top + 0.7) b.box(x, top + 0.7, z, along === 'x' ? width + 1.4 : 0.8, height - top - 0.7, along === 'x' ? 0.8 : width + 1.4, wall, 0.85);
  };

  // --- Le port ---
  let b = new Builder(scene, 'port');
  house(b, -28, -4.2, 6.6, 8.6, 7.4, 0, 0, 0.5, 0.6); house(b, -39.6, -4.2, 7.4, 8.6, 6.4, 0, 0, 0.5, 0.7); house(b, -49, -4, 9, 9, 8.4, 0, 0, 0.4);
  run(b, -46.7, 0.4, -46.7, 14.4, 4);
  for (let i = 0; i < 9; i++) {
    const x = -44 + i * 3.7; if (Math.abs(x + 37) < 2.4 || !free('port', x, 13.4)) continue;
    b.cone(x, 0, 13.5, 0.34, 0.42, 0.75, bars, 1, 8); if (i % 2) cluster(x + 0.9, 0.02, 13.2, 3, 0.35);
  }
  for (const { x0, x1, z0, z1 } of CARGO) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; if (cz > 8) continue;
    crate(b, x0 + 0.7, z0 + 0.7, 1.3); crate(b, x1 - 0.65, z0 + 0.7, 1.2); crate(b, cx - 0.1, z0 + 0.75, 1.05, 1.17); barrel(b, x0 + 0.55, z1 - 0.5); crate(b, x1 - 0.7, z1 - 0.6, 1.1); candle(cx, 2.12, cz - 0.4, false, 0.9);
  }
  // La grue : un mât, un bras au-dessus de l'eau, et sa charge.
  { const x = -33.1, z = 11.3; b.box(x, 0, z, 2.4, 0.5, 2.1, wall, 0.9); b.tube([[x, 0.4, z], [x, 6.6, z]], 0.24, wood, 1.1, 7); b.tube([[x, 5, z - 0.6], [x + 0.9, 8.1, z + 5.6]], 0.17, wood, 1.1, 6); b.tube([[x, 3.2, z], [x + 0.5, 6.7, z + 2.7]], 0.12, wood, 1.1, 5); b.tube([[x + 0.9, 8, z + 5.5], [x + 0.9, 2.7, z + 5.5]], 0.035, linen, 0.8, 4); crate(b, x + 0.9, z + 5.5, 1.3, 1.5); candle(x + 0.8, 0.5, z - 0.8); }
  // Filets qui sèchent.
  for (const z of [6.4, 9.6]) { b.tube([[-46, 0, z], [-46, 2.7, z]], 0.07, wood, 1, 5); } b.tube([[-46, 2.6, 6.2], [-46, 2.5, 9.8]], 0.05, wood, 1, 5); b.box(-46, 0.9, 8, 0.05, 1.65, 3, linen, 0.45, 0, 0.05);
  // Le ponton, jusqu'à la dernière bougie.
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const z = 15.6 + i * 3.6; b.box(-37 + s * 1.62, -1.4, z, 0.4, 2.1, 0.46, wall, R(0.75, 1)); candle(-37 + s * 1.62, 0.7, z, i === 3); }
  // Bateaux de pêche, voiles serrées.
  if (!fight) for (const [x, z, a, long] of [[-27, 17.4, 1.45, 7.6], [-43.4, 18.2, 1.75, 6.4], [-18, 18.6, 1.62, 6.8]]) {
    const s = Math.sin(a), c = Math.cos(a), at = (t, y) => [x + s * t * long / 2, y, z + c * t * long / 2];
    b.tube(Array.from({ length: 11 }, (_, i) => { const t = i / 5 - 1; return at(t, -0.62 + 0.55 * t * t); }), t => 0.1 + 0.98 * Math.sqrt(Math.max(0, 1 - (t * 2 - 1) ** 2)), wood, 0.85, 9);
    b.tube([at(0.1, 0), at(0.12, 5.6)], 0.11, wood, 1.2, 6); b.tube([at(-0.62, 4), at(0.8, 4.5)], 0.08, wood, 1.1, 5); b.tube([at(-0.58, 3.86), at(-0.1, 3.95), at(0.4, 4.18), at(0.76, 4.36)], t => 0.1 + 0.13 * Math.sin(t * 9 + 1) ** 2, linen, 0.75, 6);
    for (const e of [-0.95, 0.92]) b.tube([at(0.12, 5.5), at(e, 0.15)], 0.02, linen, 0.5, 3);
  }
  growth.ivy(b, -46.28, 3, Math.PI / 2, 3.4, 3.2); growth.verge(b, -46.2, 1, -46.2, 13.5, 8); growth.verge(b, -45, 0.35, -13, 0.35, 16, (x, z) => free('port', x, z)); growth.washing(b, [-36.1, 5.2, 0.15], [-31.1, 5.4, 0.15], 3, wood);
  finish(b);

  // --- Les halles ---
  b = new Builder(scene, 'halls');
  const { eaves, ridge, x0, x1, z0, z1 } = HALL, middle = HALL.x, half = middle - x0, depth = z1 - z0, cz = (z0 + z1) / 2, tilt = Math.atan2(ridge - eaves, half), long = Math.hypot(half, ridge - eaves) + 0.9;
  for (const s of [-1, 1]) {
    // Ardoises dehors, planches dessous.
    b.box(middle + s * (half / 2 + 0.3), (eaves + ridge) / 2 + 0.02, cz, long, 0.16, depth + 1.4, slate, 0.85, 0, -s * tilt);
    // Un voligeage : dix lés de planches d'un mètre, et non une seule image étirée.
    for (let k = 0; k < 10; k++) { const q = (k + 0.5) / 10 - 0.5; b.box(middle + s * (half / 2 + 0.3) + q * long * Math.cos(tilt), (eaves + ridge) / 2 - 0.2 - s * q * long * Math.sin(tilt), cz, long / 10, 0.1, depth + 1.2, planks, 0.62 + ((k * 7) % 10) * 0.022, 0, -s * tilt); }
    run(b, middle + s * (half + 0.1), z0, middle + s * (half + 0.1), z1, eaves + 0.1);
    b.box(middle + s * 4.5, 7.55, cz, 0.3, 0.34, depth, wood, 1); b.box(middle + s * 11.5, 4.3, cz, 0.28, 0.3, depth, wood, 1);
  }
  b.box(middle, ridge - 0.35, cz, 0.3, 0.4, depth + 1, wood, 0.9);
  for (const { x, z } of POSTS) {
    const nave = Math.abs(x - middle) < 6, s = Math.sign(x - middle); if (nave && s > 0 && !free('halls', x, z)) continue;
    b.cone(x, 0, z, 0.95, 0.72, 0.55, wall, 1.05, 8); b.box(x, 0.5, z, 0.36, nave ? 7.1 : 3.9, 0.36, wood, R(0.85, 1.25));
    if (nave) { b.tube([[x, 5.1, z], [x - s * 1.7, 6.75, z]], 0.1, wood, 1, 5); b.tube([[x, 5.6, z], [x, 7.5, z + (z < cz ? 1.6 : -1.6)]], 0.09, wood, 1, 5); }
  }
  for (const z of BAYS) { b.box(middle, 6.75, z, 9.2, 0.34, 0.28, wood, 0.95); b.box(middle, 7, z, 0.24, 3.3, 0.24, wood, 0.9); for (const s of [-1, 1]) b.box(middle + s * 8, 4.35, z, 7.2, 0.28, 0.24, wood, 0.95); }
  STALLS.forEach(({ x0, x1, z0, z1 }, i) => {
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2, s = x < middle ? 1 : -1, w = x1 - x0, d = z1 - z0;
    b.box(x, 0.78, z, w, 0.1, d, planks, 1.15); for (const e of [-1, 1]) { b.box(x + s * 0.8, 0, z + e * (d / 2 - 0.15), 0.12, 0.8, 0.12, wood, 1); b.box(x + s * 0.9, 0.8, z + e * (d / 2 - 0.1), 0.07, 1.65, 0.07, wood, 1); }
    b.box(x + s * 0.93, 0.15, z, 0.05, 0.62, d - 0.1, linen, R(0.45, 0.8));
    b.box(x + s * 0.1, 2.5, z, w + 0.5, 0.05, d + 0.3, linen, R(0.55, 1), 0, -s * 0.24);
    if (i % 3 === 0) { barrel(b, x - s * 0.4, z - 0.7, 0.88); crate(b, x + s * 0.3, z + 0.6, 0.6, 0.88); }
    else for (let k = 0; k < 4; k++) b.cone(x + R(-0.6, 0.6), 0.88, z - 1 + k * 0.62, R(0.42, 0.56), R(0.2, 0.3), R(0.28, 0.5), sack, R(0.7, 1.4), 7);
    if (i % 2) cluster(x + s * 0.55, 0.89, z + 0.2, 2, 0.25);
  });
  // Couronnes de bougies, au-dessus de l'allée.
  for (const z of [-12, -20, -24]) {
    const y = 4.7; b.tube(Array.from({ length: 17 }, (_, i) => [middle + Math.sin(i / 16 * 6.2832) * 0.85, y, z + Math.cos(i / 16 * 6.2832) * 0.85]), 0.05, bars, 1.6, 5);
    b.tube([[middle, y + 0.9, z], [middle, 6.8, z]], 0.03, bars, 1.6, 4); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28, x = middle + Math.sin(a) * 0.85, k = z + Math.cos(a) * 0.85; if (i % 2) b.tube([[x, y, k], [middle, y + 0.9, z]], 0.02, bars, 1.6, 3); candle(x, y + 0.04, k, false, 0.7, i % 2 ? 0.02 : null); }
  }
  for (const [x, z] of [[-39, -26.4], [-27, -26.4], [-39, -9.5], [-27, -9.5]]) cluster(x, 0.02, z, 4, 0.4);
  // Du côté du cloître, puis du côté du port.
  run(b, x0, z0, -35.7, z0, eaves + 0.1); run(b, -30.3, z0, x1, z0, eaves + 0.1); doorway(b, -33, z0, 4, 4.2, 'x', 7.4);
  run(b, -35.3, z0, -35.3, -32, 4.2, 0.6); run(b, -30.7, z0, -30.7, -32, 4.2, 0.6);
  finish(b);
  b = new Builder(scene, 'front'); // En combat, ce mur est dans le dos de la caméra.
  run(b, x0, z1, -35.7, z1, eaves + 0.1); run(b, -30.3, z1, x1, z1, eaves + 0.1); doorway(b, -33, z1, 4, 4.2, 'x', 7.4);
  finish(b);

  // --- Le canal ---
  b = new Builder(scene, 'canal');
  house(b, 53, -4, 9, 8, 7.6, -Math.PI / 2, 0, 0.5, 0.6); house(b, 53, -13.6, 8.6, 8, 9.2, -Math.PI / 2, 0, 0.5); house(b, 53, -23, 8.6, 8, 6.8, -Math.PI / 2, 0, 0.5, 0.7);
  house(b, 13.9, -13.4, 8.6, 6.6, 8.6, Math.PI / 2, 0, 0.5); house(b, 13.9, -22.8, 8.8, 6.6, 6.6, Math.PI / 2, 0, 0.5, 0.7);
  run(b, 16.8, -27.5, 25, -27.5, 4.8); run(b, 33, -27.5, 36.3, -27.5, 4.8); run(b, 41.7, -27.5, 49, -27.5, 4.8); doorway(b, 39, -27.5, 4, 3.8, 'x', 4.8);
  run(b, 36.7, -27.5, 36.7, -30, 3.6, 0.6); run(b, 41.3, -27.5, 41.3, -30, 3.6, 0.6);
  // L'eau passe sous le mur, derrière des barreaux.
  b.box(29, 1.9, -27.5, 8.4, 2.9, 0.8, wall, 0.9); b.arch(25, -27.05, 33, -27.05, 0.1, 1.7, 0.22, wall, 1.1); b.box(29, -1.5, -27.9, 8, 3.6, 0.1, dim, 1); for (let i = 0; i < 9; i++) b.cone(25.8 + i * 0.8, -1.4, -27.3, 0.08, 0.08, 3.4, bars, 1, 5);
  // Bornes et murets le long des berges, ouverts devant les ponts.
  const near = z => BRIDGES.some(q => z > q.z0 - 0.7 && z < q.z1 + 0.7);
  for (const [x, z1] of [[CANAL.x0 + 0.12, 8.6], [CANAL.x1 - 0.12, 0.6]]) for (let z = -26.4; z < z1; z += 3.3) {
    if (near(z)) continue;
    b.box(x, -1.2, z, 0.46, 1.95, 0.5, wall, R(0.8, 1)); b.box(x, 0.75, z, 0.6, 0.12, 0.64, ashlar, 1); candle(x, 0.87, z, false, 0.9);
    if (z + 3.3 < z1 && !near(z + 3.3) && !near(z + 1.65) && rng.next() < 0.75) b.box(x, -1, z + 1.65, 0.28, R(1.35, 1.6), 2.8, wall, R(0.65, 0.85));
  }
  for (let i = 0; i < 4; i++) { const x = 13.4 + i * 3.4; b.cone(x, 0, 8.7, 0.34, 0.42, 0.75, bars, 1, 8); }
  b.box(40.5, 0, 0.55, 15, 0.8, 0.5, wall, 0.85); cluster(44.4, 0.02, -0.6, 4, 0.5); cluster(19, 0.02, -26.4, 4, 0.5); cluster(46.6, 0.02, -19, 4, 0.4); cluster(46.6, 0.02, -8.8, 4, 0.4);
  // Le pont de pierre, en dos d'âne.
  { const { z0, z1 } = BRIDGES[0], mid = (z0 + z1) / 2, n = 16, from = CANAL.x0 - 1.6, step = (CANAL.x1 - CANAL.x0 + 3.2) / n;
    for (let i = 0; i < n; i++) {
      const xa = from + i * step, ya = groundAt(xa + 0.001, mid), yb = groundAt(xa + step - 0.001, mid), slope = Math.atan2(yb - ya, step), len = Math.hypot(step, yb - ya) + 0.03, x = xa + step / 2, y = (ya + yb) / 2;
      b.box(x, y - 0.55 * Math.cos(slope), mid, len, 0.55, z1 - z0 + 0.5, paving, 1, 0, slope, 5.5);
      for (const z of [z0 - 0.12, z1 + 0.12]) { b.box(x, y - 0.1, z, len, 0.85, 0.3, wall, 0.95, 0, slope); b.box(x, y + 0.75, z, len, 0.12, 0.42, ashlar, 1, 0, slope); }
    }
    for (const z of [z0 - 0.12, z1 + 0.12]) {
      b.tube(Array.from({ length: 11 }, (_, i) => [25.1 + i * 0.78, -1 + 1.45 * Math.sin(i / 10 * Math.PI), z]), 0.24, wall, 1.05, 6);
      for (const x of [23.7, 34.3]) { b.box(x, 0, z, 0.62, 1.35, 0.62, wall, 1); b.box(x, 1.35, z, 0.76, 0.14, 0.76, ashlar, 1); candle(x, 1.49, z, false, 1.2); }
      candle(29, 2.12, z, false, 1.1);
    } }
  // La passerelle de planches.
  { const { z0, z1 } = BRIDGES[1], mid = (z0 + z1) / 2; for (let i = 0; i < 22; i++) { const x = 24 + i * 0.48; b.box(x, groundAt(x, mid) - 0.12, mid, 0.42, 0.12, z1 - z0 + R(0.1, 0.4), wood, R(0.8, 1.4), R(-0.02, 0.02)); }
    for (const z of [z0 + 0.05, z1 - 0.05]) { b.box(29, -0.12, z, 10, 0.22, 0.2, wood, 0.8); b.box(29, 1.18, z, 9.6, 0.08, 0.08, wood, 1.2); for (let i = 0; i < 5; i++) b.box(24.6 + i * 2.2, -1.2, z, 0.14, 2.4, 0.14, wood, 1.1); } }
  for (const [x, z, a] of [[27.2, -16.5, 0.1], [31, -1.5, -0.15], [30.8, -19.8, 0.05]]) b.tube(Array.from({ length: 9 }, (_, i) => { const t = i / 4 - 1; return [x + Math.sin(a) * t * 2.2, -0.74 + 0.4 * t * t, z + Math.cos(a) * t * 2.2]; }), t => 0.1 + 0.56 * Math.sqrt(Math.max(0, 1 - (t * 2 - 1) ** 2)), wood, 0.8, 8);
  if (fight) b.box(29, -1, -6, 8, 0.1, 44, dim, 1); // Ici, pas de reflets : une eau noire suffit.
  growth.ivy(b, 47.5, -27.06, 0, 2.6, 3.4); growth.ivy(b, 17.24, -19.2, Math.PI / 2, 1.5, 3); growth.verge(b, 18.2, -26.9, 24.6, -26.9, 6); growth.verge(b, 17.5, -26, 17.5, -10, 12); growth.verge(b, 48.7, -26, 48.7, -1, 14); growth.verge(b, 33.6, -26, 33.6, -11, 8);
  finish(b);

  // --- Le verger ---
  b = new Builder(scene, 'orchard');
  b.box(-60, -0.03, -44, 22, 0.07, 22, earth, [0.8, 1, 0.72], 0, 0, 5); b.box(-60, 0.02, -44, 20, 0.05, 1.9, paving, 0.8, 0, 0, 5.5); b.box(-52, 0.02, -40.4, 1.9, 0.05, 7.2, paving, 0.8, 0, 0, 5.5);
  // Des murs plus hauts que la caméra : elle ne voit jamais leur tranche.
  run(b, -71.4, -55.4, -48.6, -55.4, 3.9); run(b, -71.4, -32.6, -48.6, -32.6, 3.9); run(b, -71.4, -55.4, -71.4, -32.6, 3.9); run(b, -48.6, -55.4, -48.6, -38.8, 3.9); run(b, -48.6, -34.8, -48.6, -32.6, 3.9);
  run(b, -48.6, -38.7, -46.4, -38.7, 5, 0.6); run(b, -48.6, -34.9, -46.4, -34.9, 5, 0.6);
  for (const { x, z } of ORCHARD) if (free('orchard', x, z, -6)) { b.cone(x, 0, z, 1.5, 1.2, 0.16, earth, 0.6, 9); branch(b, x, 0, z, R(-0.15, 0.15), 1, R(-0.15, 0.15), 3.1, 0.25, 2); }
  if (free('orchard', WELL.x, WELL.z)) { const { x, z } = WELL; b.cone(x, 0, z, 2.4, 2.3, 0.85, wall, 1, 12); b.cone(x, 0.85, z, 2.55, 2.55, 0.12, ashlar, 1, 12); b.cone(x, 0.96, z, 1.75, 1.75, 0.02, dim, 1, 12); for (const s of [-1, 1]) b.box(x + s * 1.05, 0.9, z, 0.16, 1.9, 0.16, wood, 1); b.tube([[x - 1.2, 2.65, z], [x + 1.2, 2.65, z]], 0.09, wood, 1, 6); b.roof(x, 2.8, z, 2.9, 0.95, 2.1, slate, 0.9); for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28; candle(x + Math.sin(a) * 1.12, 0.97, z + Math.cos(a) * 1.12, false, 0.8); } }
  for (const [x, z] of [[-70, -34], [-70, -54], [-50, -54]]) cluster(x, 0.05, z, 4, 0.5);
  for (const [x, z] of [[-56, -33.6], [-64.5, -54.2]]) { b.box(x, 0, z, 2.2, 0.12, 1.4, wood, 1); for (let i = 0; i < 4; i++) barrel(b, x - 0.75 + (i % 2) * 0.8, z - 0.3 + (i >> 1) * 0.7, 0.1); }
  growth.meadow(b, -70.7, -49.3, -54.7, -33.3, 260, (x, z) => Math.abs(z + 44) > 1.2 && free('orchard', x, z, -6), 1.2); growth.ivy(b, -71, -49.5, Math.PI / 2, 5, 3.4); growth.ivy(b, -57, -55, 0, 5, 3.2); growth.ivy(b, -62, -33, Math.PI, 4, 3.2);
  finish(b);

  // --- La chapelle en ruine ---
  b = new Builder(scene, 'chapel');
  for (const z of [-46.4, -41.6]) run(b, 46.4, z, 47.6, z, 4.6, 0.6);
  // Murs percés de baies, cassés à des hauteurs différentes : `tops` donne la hauteur de chaque pile.
  const nave = (z, tops, skip) => tops.forEach((h, i) => {
    const x = 47.6 + i * 4.16; if (skip && !free('chapel', x, z)) return;
    b.box(x, 0, z, 1.25, h, 1.2, wall, R(0.85, 1.05)); b.box(x, h, z, R(0.5, 1), R(0.3, 0.8), 0.8, wall, R(0.8, 1), R(-0.4, 0.4)); if (i === tops.length - 1) return;
    const next = tops[i + 1]; b.box(x + 2.08, 0, z, 3, Math.min(2.4, h - 0.4, next - 0.3), 0.75, wall, R(0.75, 0.95));
    if (h > 6.4 && next > 6.4) { b.arch(x + 0.5, z, x + 3.66, z, 4.4, 1.9, 0.17, wall, 1.1); b.box(x + 2.08, 6.4, z, 3.1, Math.min(h, next) - 6.4 + 0.2, 0.75, wall, 0.9); b.cone(x + 2.08, 2.3, z, 0.18, 0.18, 3.8, wall, 1.1, 6); }
  });
  nave(-56.4, [7.6, 8.8, 8.4, 4.4, 9.2, 7.9, 9.6], false); nave(-33.6, [5.4, 3.4, 7.2, 7.8, 3, 4.6, 8.4], true);
  for (const [z, h] of [[-52.5, 5.6], [-47, 6.6], [-41, 6.6], [-36.6, 3.2]]) b.box(47.6, 0, z, 1.1, h, 2, wall, 0.95); run(b, 47.6, -56.4, 47.6, -46.6, 3.6); run(b, 47.6, -41.4, 47.6, -33.6, 3.9);
  // L'abside : une grande baie ouverte sur la nuit, dont il ne reste que la dentelle de pierre.
  run(b, 72.4, -56.4, 72.4, -33.6, 2.3, 1); for (const [z, h] of [[-51.2, 10.4], [-36.8, 8.6]]) { b.box(72.4, 0, z, 1.7, h, 1.7, wall, 1); b.cone(72.4, h, z, 1.7, 0, 1.8, wall, 1, 4, Math.PI / 4); }
  b.arch(72.4, -50.4, 72.4, -37.6, 5, 6.4, 0.34, wall, 1.1); for (const z of [-47.2, -40.8]) b.cone(72.4, 2.3, z, 0.3, 0.3, z < -44 ? 6.6 : 5, wall, 1.1, 6); b.arch(72.4, -50.2, 72.4, -47.2, 5.4, 2, 0.14, wall, 1.1); b.cone(72.4, 2.3, -44, 0.34, 0.3, 4.2, wall, 1.1, 6);
  for (const { x, z, h } of COLUMNS) if (free('chapel', x, z, -5.5)) { b.cone(x, 0, z, 1.5, 1.3, 0.45, wall, 0.95, 8); b.cone(x, 0.45, z, 1.0, 0.9, h, wall, 1.1, 12); if (h > 5) b.cone(x, h + 0.45, z, 0.95, 1.5, 0.55, wall, 1.1, 8); }
  for (const { x0, x1, z0, z1 } of RUINS) { const x = (x0 + x1) / 2, z = (z0 + z1) / 2, d = z1 - z0; if (!free('chapel', x, z)) continue; b.box(x, 0, z, x1 - x0, 2.5, d, wall, 0.95); b.box(x + 0.06, 2.5, z - d * 0.17, 1.05, 0.95, d * 0.62, wall, 0.9, 0.03); b.box(x - 0.05, 3.4, z - d * 0.3, 0.95, 0.7, d * 0.3, wall, 1, -0.05); }
  // Ce qui est tombé, au pied des murs.
  for (let i = 0; i < 34; i++) { const side = rng.next() < 0.5, x = R(49.4, 71), z = side ? R(-55.4, -54.6) : R(-35, -34.3), s = R(0.3, 0.95); if (free('chapel', x, z)) b.box(x, -0.12, z, s, s * R(0.5, 0.9), s * R(0.7, 1.2), wall, R(0.7, 1), R(0, 3), R(-0.3, 0.3)); }
  for (const [x, z] of [[49.2, -47.4], [49.2, -40.6], [57, -49.2], [63.6, -38.9], [70.6, -50], [70.6, -38]]) cluster(x, 0.02, z, 4, 0.45);
  for (const s of [-1, 1]) b.box(68.8, 0, -44 + s * 2.4, 1.6, 0.34, 1.2, wall, 1);
  if (!fight) { growth.ivy(b, 57.62, -46.5, Math.PI / 2, 2.6, 2.6); growth.ivy(b, 62.98, -41.3, -Math.PI / 2, 2.6, 2.4); growth.ivy(b, 62, -33.98, Math.PI, 4, 3.4); } growth.ivy(b, 54, -55.95, 0, 5, 5.5); growth.ivy(b, 71.86, -51, -Math.PI / 2, 3, 5);
  growth.verge(b, 49, -55.4, 71, -55.4, 26, (x, z) => free('chapel', x, z)); growth.verge(b, 49, -34.6, 71, -34.6, 26, (x, z) => free('chapel', x, z)); growth.meadow(b, 49, 71, -55, -35, 46, (x, z) => free('chapel', x, z, -6), 0.8);
  finish(b);
}
