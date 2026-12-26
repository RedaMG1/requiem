// @ts-nocheck
import { Builder } from '../../map/build';
import { FENCE, NEIGHBOUR, PORCH, WELL } from './layout';
import { groundAt, pathAt } from './yard';

/** Les maisons de la rue : `x`, `z`, largeur, profondeur, hauteur, sens de la façade. Bâties par les mêmes mains que la ville. */
const STREET_HOUSES = [
  [-3.7, -41.8, 8.4, 8, 7.4, Math.PI / 2], [-0.9, -51.2, 8.2, 8, 8.4, Math.PI / 2 - 0.08], [-1, -60.6, 8, 8, 7.4, Math.PI / 2], [-0.6, -70, 8.2, 8, 8, Math.PI / 2 + 0.1],
  [12.8, -29.4, 8.4, 7.6, 7.4, -Math.PI / 2 - 0.1], [16.2, -47.8, 8.2, 8, 7.4, -Math.PI / 2], [16.5, -57.4, 8, 8, 8.4, -Math.PI / 2], [17.3, -67, 8.2, 8, 7.4, -Math.PI / 2 - 0.1],
] as const;
/** Au second rang, sans leurs détails. */
const BEHIND = [[-22, -31, 8, 8, 8.2, 0.4], [24, -29, 8, 8, 8, -0.5], [-14, -52, 8, 8, 8.6, 1.2], [27, -52, 8, 8, 9, -1.4], [-14, -70, 8, 8, 8, 1.4], [29, -72, 8, 8, 8.4, -1.6]] as const;

/** La rue : ses maisons, celle du voisin où l'on entre, sa clôture, le puits, et la vieille cathédrale au bout. `b` et `distant` : les bâtisseurs du quartier. */
export function buildVillage(scene, { b, distant, house, growth, wall, plaster, slate, glow, paving, wood, planks, bars, ashlar, sackcloth, plain, R }) {
  for (const [x, z, w, d, h, turn] of STREET_HOUSES) house(b, x, z, w, d, h, turn, groundAt(x + Math.sin(turn) * d / 2, z) - 0.06, 0.5, 0.72);
  for (const [x, z, w, d, h, turn] of BEHIND) house(distant, x, z, w, d, h, turn, groundAt(x, z) - 0.3, 0.4);
  /** Des herbes au pied des murs, posées sur la pente. */
  function verge(x0, z0, x1, z1, count) { for (let i = 0; i < count; i++) { const t = R(0, 1), x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; growth.tuft(b, x, z, R(0.5, 0.95), groundAt(x, z)); } }
  neighbour();
  fence();
  well();
  porch();
  for (const [x0, z0, x1, z1, n] of [[0.7, -38, 0.7, -45.6, 12], [3.5, -47.4, 3.5, -55, 10], [8.6, -25.8, 8.6, -33.4, 12], [11.9, -44, 11.9, -51.6, 10], [12.2, -53.6, 12.2, -61, 10]]) verge(x0, z0, x1, z1, n);

  /** Celle du voisin : des murs, une porte, une seule pièce, et l'étage qu'on ne voit que du dehors. */
  function neighbour() {
    const { front, back, south, north, y, door, high, wall: thick } = NEIGHBOUR, t = thick / 2, mid = (south + north) / 2, deep = south - north, wide = front - back, cx = (front + back) / 2, tone = 0.95;
    const slab = (x0, x1, z0, z1, y0, y1, material, tint = tone) => b.box((x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, material, tint);
    // Le rez-de-chaussée : quatre murs, percés d'une porte et d'une fenêtre sur la rue.
    slab(back - thick, back, north - thick, south + thick, y - 0.6, y + high, wall); slab(back, front, north - thick, north, y - 0.6, y + high, wall); slab(back, front, south, south + thick, y - 0.6, y + high, wall);
    const w = { z: -32.7, half: 0.62, low: y + 1.15, top: y + 2.3 };
    slab(front, front + thick, door.z + door.half, south + thick, y - 0.6, y + high, wall); slab(front, front + thick, w.z + w.half, door.z - door.half, y - 0.6, y + high, wall); slab(front, front + thick, north - thick, w.z - w.half, y - 0.6, y + high, wall);
    slab(front, front + thick, door.z - door.half, door.z + door.half, y + door.top, y + high, wall); slab(front, front + thick, w.z - w.half, w.z + w.half, y - 0.6, w.low, wall); slab(front, front + thick, w.z - w.half, w.z + w.half, w.top, y + high, wall);
    for (const face of [front + thick + 0.02, front - 0.02]) {
      for (const e of [-1, 1]) slab(face - 0.08, face + 0.08, door.z + e * (door.half + 0.12) - 0.13, door.z + e * (door.half + 0.12) + 0.13, y, y + door.top, ashlar);
      slab(face - 0.1, face + 0.1, door.z - door.half - 0.35, door.z + door.half + 0.35, y + door.top, y + door.top + 0.3, ashlar);
    }
    b.pane(front + thick - 0.08, w.low, w.z, w.half * 2, w.top - w.low, 0.04, glow, 5, Math.PI / 2);
    for (const e of [-1, 0, 1]) slab(front + thick - 0.05, front + thick + 0.03, w.z + e * w.half - 0.045, w.z + e * w.half + 0.045, w.low, w.top, wood);
    slab(front - 0.1, front + thick + 0.12, w.z - w.half - 0.12, w.z + w.half + 0.12, w.low - 0.13, w.low, ashlar);
    slab(front - 0.05, front + thick + 0.35, door.z - door.half - 0.1, door.z + door.half + 0.1, y - 0.3, y + 0.015, ashlar, 0.85);
    // Dedans : le sol, le plafond et ses poutres.
    slab(back, front, north, south, y - 0.3, y, paving, [0.62, 0.55, 0.5]);
    slab(back, front, north, south, y + high - 0.1, y + high, planks, 0.45);
    for (let k = 0; k < 5; k++) { const z = north + (k + 0.5) * deep / 5; slab(back, front, z - 0.1, z + 0.1, y + high - 0.34, y + high - 0.1, wood, 0.6); }
    // Sa cheminée, contre le mur du fond.
    slab(back, back + 0.55, mid - 1.25, mid - 0.75, y, y + 1.5, ashlar, 0.6); slab(back, back + 0.55, mid + 0.75, mid + 1.25, y, y + 1.5, ashlar, 0.6); slab(back, back + 0.7, mid - 1.35, mid + 1.35, y + 1.5, y + 1.75, ashlar, 0.6); slab(back, back + 0.5, mid - 1.1, mid + 1.1, y + 1.75, y + high, wall, 0.5); slab(back, back + 0.06, mid - 0.75, mid + 0.75, y, y + 1.5, plain, 1);
    // Sa table, son unique chaise, son lit.
    slab(-6.95, -5.35, -31.95, -30.85, y + 1.0, y + 1.09, planks, 0.8); for (const [x, z] of [[-6.8, -31.8], [-5.5, -31.8], [-6.8, -31], [-5.5, -31]]) slab(x - 0.05, x + 0.05, z - 0.05, z + 0.05, y, y + 1, wood, 0.7);
    slab(-6.45, -5.85, -33, -32.45, y + 0.6, y + 0.67, planks, 0.75); for (const [x, z] of [[-6.4, -32.5], [-5.9, -32.5], [-6.4, -32.95], [-5.9, -32.95]]) slab(x - 0.04, x + 0.04, z - 0.04, z + 0.04, y, y + 0.6, wood, 0.7);
    for (const v of [0.85, 1.25]) slab(-6.45, -5.85, -33.03, -32.98, y + v, y + v + 0.16, wood, 0.7); for (const x of [-6.42, -5.88]) slab(x - 0.035, x + 0.035, -33.04, -32.97, y + 0.6, y + 1.5, wood, 0.7);
    slab(-9.5, -7.4, -34.9, -33.75, y, y + 0.55, planks, 0.55); slab(-9.45, -7.45, -34.85, -33.8, y + 0.55, y + 0.72, sackcloth, [0.5, 0.42, 0.34]);
    // L'étage à colombages et le toit.
    const lime = [0.72, 0.68, 0.6], W = deep + 1.6, D = wide + 1.5, up = 2.7, top = y + high + up;
    b.box(cx, y + high, mid, D, up, W, plaster, lime);
    for (let k = 0; k <= 4; k++) b.box(cx + D / 2 + 0.02, y + high, mid + (k / 4 - 0.5) * (W - 0.2), 0.1, up, 0.2, wood, 0.9);
    for (const v of [0, 1, up - 0.2]) b.box(cx + D / 2 + 0.03, y + high + v, mid, 0.12, 0.2, W + 0.1, wood, 0.9);
    for (const e of [-1, 1]) for (const v of [0, 1, up - 0.2]) b.box(cx, y + high + v, mid + e * (W / 2 + 0.02), D, 0.2, 0.1, wood, 0.85);
    b.pane(cx + D / 2 + 0.06, y + high + 1.2, mid + 1.1, 1, 1.1, 0.05, glow, 2, Math.PI / 2); b.box(cx + D / 2 + 0.06, y + high + 1.2, mid + 1.1, 0.1, 1.1, 0.06, wood, 0.9);
    b.roof(cx, top - 0.03, mid, W + 0.6, W * 0.36, D, plaster, lime, Math.PI / 2); b.slopes(cx, top, mid, W + 0.9, W * 0.36, D + 1, slate, 0.95, Math.PI / 2);
    b.box(back + 0.6, top, mid, 0.8, W * 0.55, 0.8, wall, 0.8);
    growth.ivy(b, front + thick, -34.4, Math.PI / 2, 1.2, 3.4, y);
    verge( front + 0.9, -31.4, front + 0.9, -34.8, 9); verge( front + 0.9, -27.3, front + 0.9, -25.8, 5);
  }
  function fence() {
    const { x, south, north, gap, panel } = FENCE;
    for (const [from, to] of [[south, gap[1]], [gap[0], panel[1]], [panel[0], north]]) rails(b, x, from, to);
    for (const z of [panel[0], panel[1]]) b.box(x, groundAt(x, z) - 0.2, z, 0.15, 1.45, 0.15, wood, 0.8);
  }
  function rails(to, x, from, end, at = groundAt) {
    const long = from - end, n = Math.max(2, Math.round(long / 0.27));
    for (const v of [0.35, 0.92]) to.box(x, at(x, (from + end) / 2) + v, (from + end) / 2, 0.06, 0.1, long, wood, 0.8);
    for (let k = 0; k < n; k++) { const z = end + (k + 0.5) * long / n; to.box(x + 0.055, at(x, z) + 0.06, z, 0.045, 1.12 + 0.12 * Math.sin(k * 2.7), 0.17, planks, 0.72 + 0.2 * Math.sin(k * 5.1) ** 2, 0, 0); }
  }
  function well() {
    const { x, z, radius } = WELL, y = groundAt(x, z);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; for (const row of [0, 1, 2]) b.box(x + Math.sin(a + row * 0.26) * (radius - 0.16), y - 0.1 + row * 0.36, z + Math.cos(a + row * 0.26) * (radius - 0.16), 0.56, 0.35, 0.34, ashlar, 0.72 + 0.25 * Math.sin(i * 3.1 + row) ** 2, a + row * 0.26); }
    b.cone(x, y + 0.55, z, 1.7, 1.7, 0.02, plain, 1, 14);
    for (const e of [-1, 1]) b.box(x, y, z + e * 1.05, 0.17, 2.9, 0.17, wood, 0.8);
    b.box(x, y + 2.1, z, 0.13, 0.13, 2.1, wood, 0.75); b.slopes(x, y + 2.8, z, 2.1, 0.75, 2.7, slate, 0.9, 0, 0.1); b.tube([[x, y + 2.15, z], [x, y + 1.0, z]], 0.02, sackcloth, 1, 4);
  }
  /** Sa façade usée, son clocher court, et sa rosace cassée. Sa porte reste ouverte la nuit : voir `nightDoors`. */
  function porch() {
    const { x, z, half, door } = PORCH, y = groundAt(x, z) - 0.1, high = 10.5, deep = 24, back = z - deep / 2;
    for (const e of [-1, 1]) b.box(x + e * (half + door + 0.1) / 2 + e * 0.0, y - 0.5, back, half - door - 0.1, high + 0.5, deep, wall, 0.82);
    b.box(x, y + 4.4, back, (door + 0.1) * 2, high - 4.4, deep, wall, 0.82); b.box(x, y - 0.4, z - 6, (door + 0.1) * 2, 5, 0.3, plain, 1);
    b.roof(x, y + high, back, half * 2, 7.4, deep, wall, 0.82); b.slopes(x, y + high, back, half * 2 + 1, 8, deep - 0.6, slate, 0.85);
    // Le portail : trois arcs qui rentrent.
    for (let k = 0; k < 3; k++) { const w = door + 0.18 + k * 0.27, d = z + 0.12 + k * 0.16; for (const e of [-1, 1]) b.cone(x + e * w, y, d, 0.3, 0.27, 2.75, ashlar, 0.8 - k * 0.05, 8); b.arch(x - w, d, x + w, d, y + 2.75, 1.5 + k * 0.22, 0.14, ashlar, 0.85); }
    for (const e of [-1, 1]) { b.box(x + e * (half - 0.25), y - 0.4, z + 0.45, 1.05, 8.2, 1.3, wall, 0.75); b.box(x + e * (half - 0.25), y + 7.8, z + 0.35, 1.2, 0.18, 1.2, ashlar, 0.8); b.cone(x + e * (half - 0.25), y + 7.98, z + 0.35, 0.95, 0, 2.2, ashlar, 0.75, 4, Math.PI / 4); }
    // La rosace : un cercle de pierre, dont il manque un quartier.
    const ry = y + 7.4, r = 1.55; for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; b.box(x + Math.sin(a) * r, ry + Math.cos(a) * r - 0.14, z + 0.08, 0.62, 0.28, 0.34, ashlar, 0.9, 0, -a); }
    for (let k = 0; k < 4; k++) { const side = 2.06; b.box(x, ry - side / 2, z + 0.012 * k, side, side, 0.05, plain, 1, 0, k * Math.PI / 8); }
    for (let k = 0; k < 8; k++) if (k !== 1 && k !== 2) { const a = k / 8 * Math.PI * 2; b.box(x + Math.sin(a) * r / 2, ry + Math.cos(a) * r / 2 - r / 2, z + 0.1, 0.09, r, 0.12, ashlar, 0.85, 0, -a); }
    // Le clocher, d'un seul côté : on n'a jamais bâti l'autre.
    const tx = x - half - 1.5, tz = z - 2.4; b.box(tx, y - 0.5, tz, 4.6, 15.4, 4.6, wall, 0.8); for (const v of [5, 10, 14.9]) b.box(tx, y + v, tz, 4.9, 0.24, 4.9, ashlar, 0.8);
    for (const e of [-1, 1]) b.box(tx + e * 0.75, y + 10.9, tz + 2.31, 0.75, 2.9, 0.06, plain, 1); b.cone(tx, y + 15.1, tz, 6.4, 0, 6.6, slate, 0.8, 4, Math.PI / 4);
    b.box(x, y - 0.15, z + 1.4, 5.4, 0.3, 2.4, ashlar, 0.8); b.box(x, y - 0.32, z + 2.4, 7, 0.3, 2.6, ashlar, 0.75);
    growth.ivy(b, x + 3.6, z + 0.02, 0, 2.2, 5, y); verge( x - half, z + 0.7, x - 2.6, z + 0.7, 8); verge( x + 2.6, z + 0.7, x + half, z + 0.7, 8);
  }

  // --- Ce qui change avec l'heure ---
  /** La nuit du feu, toutes les portes sont ouvertes, et la vieille cathédrale aussi. Le jour, elles sont fermées. */
  const night = new Builder(scene, 'night'), day = new Builder(scene, 'day');
  for (const [x, z, w, d, , turn] of STREET_HOUSES) {
    const c = Math.cos(turn), s = Math.sin(turn), at = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c], y = groundAt(x + s * d / 2, z) - 0.06, u = -w * 0.2, [ox, oz] = at(u, d / 2 + 0.11), [lx, lz] = at(u - 0.62, d / 2 + 0.62);
    night.box(ox, y + 0.02, oz, 1.24, 2.7, 0.04, plain, [1.6, 0.9, 0.5], turn); night.box(lx, y + 0.03, lz, 1.2, 2.66, 0.07, planks, 0.85, turn + 1.45);
  }
  const { front, door, y: ny, wall: thick } = NEIGHBOUR;
  night.box(front - 0.62, ny + 0.03, door.z + door.half - 0.05, door.half * 2 - 0.06, door.top - 0.05, 0.08, planks, 0.8, 0.15);
  day.box(front + thick - 0.2, ny + 0.03, door.z, 0.08, door.top - 0.05, door.half * 2 - 0.04, planks, 0.85);
  const py = groundAt(PORCH.x, PORCH.z) - 0.1;
  for (const e of [-1, 1]) { day.box(PORCH.x + e * (PORCH.door / 2 + 0.03), py, PORCH.z - 0.1, PORCH.door + 0.02, 4.3, 0.12, planks, 0.6); for (const v of [0.6, 2, 3.4]) day.box(PORCH.x + e * (PORCH.door / 2 + 0.03), py + v, PORCH.z - 0.03, PORCH.door - 0.1, 0.12, 0.05, bars, 0.9); night.box(PORCH.x + e * (PORCH.door + 0.02), py, PORCH.z - 0.75, 0.12, 4.3, PORCH.door + 0.1, planks, 0.55); }
  /** Le pan de clôture tombé, bâti autour de son pied : on le redresse. */
  const loose = new Builder(scene, 'fence'), half = (FENCE.panel[1] - FENCE.panel[0]) / 2 - 0.1;
  rails(loose, 0, half, -half, () => 0);
  const foot = { x: FENCE.x, z: (FENCE.panel[0] + FENCE.panel[1]) / 2 };
  return { night: night.build(), day: day.build(), panels: loose.build(), foot: { ...foot, y: groundAt(foot.x, foot.z) } };
}
/** Le milieu de la rue, au sol. */
export const street = (z: number) => ({ x: pathAt(z), y: groundAt(pathAt(z), z), z });
