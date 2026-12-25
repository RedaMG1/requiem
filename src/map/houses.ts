// @ts-nocheck
import { createRng } from '../core/rng';

/**
 * Les maisons de la ville : la même main les bâtit partout, dans les rues comme autour de la cour du prologue.
 * `rng` : le hasard du lieu, donné par lui, pour que rien ne se déplace d'une partie à l'autre. Le reste : les matières de la ville (voir `loadTown` et `trim.ts`).
 */
export function createHouses({ rng, wall, slate, plaster, glow, wood, planks, bars, glass, sackcloth, ashlar }) {
  const R = (a, b) => a + (b - a) * rng.next();
  /** Teintes de l'enduit : chaux, ocre, gris, rose passé. */
  const LIMES = [[1, 0.96, 0.9], [1, 0.88, 0.72], [0.88, 0.93, 1], [1, 0.84, 0.76]];
  /** Rez-de-chaussée de pierre, étages à colombages en surplomb, pignon sur rue. De loin, la même maison sans ses détails. */
  const house = (h, x, z, w, d, height, turn, y = 0, alive = 0.35, steep = R(0.62, 0.85)) => {
    const c = Math.cos(turn), s = Math.sin(turn), at = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
    const storey = 3.7, lower = Math.min(storey, height), tone = R(0.8, 1.15), near = h.name !== 'town', W = w + 0.7, D = d + 0.7, tall = height > storey, rise = w * steep;
    // Le hasard des détails est à part : il ne déplace ni les tombes ni les bougies.
    const own = createRng(Math.round(Math.abs(x * 131 + z * 17) * 10) + 3), L = (a, b) => a + (b - a) * own.next(), oak = L(0.75, 1.15), paint = LIMES[Math.floor(L(0, 4))];
    /** Une pièce sur la façade (`side` 0) ou sur un côté (±1), à `u` du milieu et `out` du mur. */
    const put = (side, u, v, wide, high, deep, out, material, tint = oak, tilt = 0) => { const [px, pz] = side ? at(side * (w / 2 + out), -side * u) : at(u, d / 2 + out); h.batten(px, y + v, pz, wide, high, deep, material, tint, turn + side * Math.PI / 2, tilt); };
    /** Une écharpe : la pièce de biais qui raidit un panneau. */
    const brace = (side, u0, v0, u1, v1, out) => { const du = u1 - u0, dv = v1 - v0, long = Math.hypot(du, dv); put(side, (u0 + u1) / 2, (v0 + v1) / 2 - long / 2, 0.17, long, 0.1, out, wood, oak * 0.95, Math.atan2(-du, dv)); };
    h.box(x, y - 0.5, z, w, lower + 0.5, d, wall, tone, turn);
    if (near) {
      h.box(x, y - 0.5, z, w + 0.2, 0.92, d + 0.2, wall, tone * 0.8, turn);
      // Chaînes d'angle : de grosses pierres, une longue, une courte.
      for (const e of [-1, 1]) for (let k = 0; k < 7; k++) { const long = k % 2 ? 0.42 : 0.66, [px, pz] = at(e * (w / 2 - long / 2 + 0.05), d / 2 - 0.21); h.box(px, y + 0.42 + k * 0.46, pz, long, 0.45, 0.54, ashlar, tone * L(0.8, 1.15), turn); }
    }
    const rows = []; for (let row = 0; y + 1.7 + row * storey < y + height - 1; row++) rows.push(row ? Math.min(1.55 + row * storey, height - 1.75) : 1.55);
    if (tall) {
      const lime = R(0.6, 1), shade = paint.map(v => v * lime), top = height - storey, sills = rows.slice(1), rails = sills.length ? sills.map(v => v - 0.3) : [storey + top / 2];
      h.box(x, y + storey, z, W, top, D, plaster, shade, turn);
      for (let k = 0; k <= 4; k++) put(0, (k / 4 - 0.5) * W, storey, 0.21, top, 0.12, 0.38, wood);
      for (const v of [storey, ...rails, height - 0.22]) put(0, 0, v, W + 0.1, 0.22, 0.15, 0.39, wood);
      for (const e of [-1, 1]) {
        for (let k = 0; k <= 3; k++) put(e, (k / 3 - 0.5) * D, storey, 0.2, top, 0.12, 0.38, wood);
        for (const v of [storey, ...rails, height - 0.22]) put(e, 0, v, D + 0.1, 0.22, 0.14, 0.39, wood);
        if (near) for (const q of [-1, 1]) brace(e, q * D * 0.18, storey + 0.2, q * D * 0.48, rails[0], 0.37);
      }
      if (near) {
        // Sous les fenêtres, des écharpes ou des croix de Saint-André.
        for (let k = 0; k < 4; k++) { const u0 = (k / 4 - 0.5) * W + 0.1, u1 = u0 + W / 4 - 0.2, cross = own.next() < 0.35; if (cross || k < 2) brace(0, u0, storey + 0.2, u1, rails[0], 0.37); if (cross || k > 1) brace(0, u1, storey + 0.2, u0, rails[0], 0.37); }
        // Les solives dépassent sous le surplomb et le portent.
        for (let k = 0; k <= 6; k++) put(0, (k / 6 - 0.5) * (w - 0.2), storey - 0.24, 0.17, 0.24, 0.42, 0.2, wood);
      }
      gable(shade);
    } else gable(paint.map(v => v * 0.8));
    /** Le pignon : l'enduit, sa charpente et ses planches de rive, sous deux pans d'ardoises. */
    function gable(shade) {
      const half = (w + 1.7) / 2, slate_ = R(0.8, 1.2), out = (tall ? 0.38 : 0.03);
      h.roof(x, y + height - 0.03, z, w + 1.62, rise, tall ? D : d, plaster, shade, turn);
      h.slopes(x, y + height, z, w + 1.7, rise, d + 1.6, slate, slate_, turn);
      const edge = Math.hypot(half, rise), lean = Math.atan2(half, rise);
      for (const e of [-1, 1]) put(0, e * half / 2, rise / 2 + height - edge / 2 + 0.02, 0.24, edge + 0.1, 0.09, 0.82, wood, oak * 0.9, e * lean);
      h.box(x, y + height + rise + 0.1, z, 0.34, 0.14, d + 1.66, slate, slate_ * 0.8, turn);
      if (!near) return;
      const u = Math.min(1, half * 0.24), v = rise * (1 - u / half);
      for (const e of [-1, 1]) { put(0, e * u, height, 0.2, v, 0.1, out, wood); brace(0, e * (u + 0.1), height + v * 0.62, e * half * 0.72, height, out - 0.01); }
      put(0, 0, height + v * 0.78, u * 2, 0.18, 0.1, out, wood);
      const loft = Math.min(1.2, v * 0.78 - 0.5); if (loft > 0.7) opening(0, height + 0.32, u * 2 - 0.35, loft, out - 0.03, L(0, 1) < alive * 0.6, false, 0);
    }
    /** Une fenêtre : le verre, son cadre de pierre ou de bois, sa croisée, et parfois ses volets. */
    function opening(u, v, wide, high, out, on, stone, leaf) {
      const shut = !on && leaf > 0 && own.next() < 0.3, frame = stone ? ashlar : wood, k = stone ? tone : oak;
      if (on) { const [px, pz] = at(u, d / 2 + out); h.pane(px, y + v, pz, wide, high, 0.05, glow, Math.floor(L(0, 8)), turn); } else if (!shut) {
        put(0, u, v, wide, high, 0.05, out, glass, L(0.7, 1.2));
        // Éteinte, mais prête : une veilleuse peut la rallumer.
        const [px, pz] = at(u, d / 2 + out + 0.012); h.pane(px, y + v, pz, wide, high, 0.05, glow, Math.floor(L(0, 8)), turn).asleep = { x: px, z: pz };
      }
      if (!shut) { put(0, u, v, 0.07, high, 0.07, out + 0.02, wood, oak); put(0, u, v + high * 0.6, wide, 0.07, 0.07, out + 0.02, wood, oak); }
      const [thick, deep] = stone ? [0.2, 0.26] : [0.12, 0.17];
      put(0, u, v - thick * 0.8, wide + thick * 2 + 0.14, thick * 0.8, deep + 0.1, out + 0.03, frame, k * 1.05); put(0, u, v + high, wide + thick * 2, thick, deep, out, frame, k);
      if (!near) return;
      for (const e of [-1, 1]) put(0, u + e * (wide + thick) / 2, v, thick, high, deep, out, frame, k);
      if (!leaf) return;
      for (const e of [-1, 1]) {
        const far = shut ? wide / 4 : wide / 2 + thick + leaf / 2, size = shut ? wide / 2 - 0.02 : leaf, at_ = shut ? out + 0.03 : out + deep / 2 + 0.01;
        put(0, u + e * far, v, size, high, 0.05, at_, planks, oak * 1.1); for (const q of [0.14, 0.8]) put(0, u + e * far, v + high * q, size * 0.92, 0.055, 0.02, at_ + 0.035, bars, 1);
      }
    }
    if (near) { const [cx, cz] = at(w * 0.28, -d * 0.2), top = height + w * 0.8; h.box(cx, y + height, cz, 0.85, w * 0.8, 0.85, wall, tone * 0.85, turn); h.box(cx, y + top, cz, 1.05, 0.16, 1.05, ashlar, tone, turn); for (const e of [-1, 1]) { const [px, pz] = at(w * 0.28 + e * 0.22, -d * 0.2); h.cone(px, y + top + 0.16, pz, 0.32, 0.26, 0.42, sackcloth, [0.75, 0.42, 0.3], 7); } }
    else { const [cx, cz] = at(w * 0.28, -d * 0.2); h.box(cx, y + height, cz, 0.8, w * 0.8, 0.8, wall, tone * 0.85, turn); }
    // La porte : planches, pentures de fer, seuil et linteau de pierre.
    const door = -w * 0.2; put(0, door, 0, 1.3, 2.75, 0.1, 0.02, planks, oak);
    if (near) {
      for (const e of [-1, 1]) put(0, door + e * 0.78, 0, 0.27, 2.75, 0.3, 0, ashlar, tone * L(0.85, 1.05)); put(0, door, 2.75, 2.05, 0.36, 0.34, 0, ashlar, tone); put(0, door, -0.1, 1.9, 0.22, 0.95, 0.3, ashlar, tone * 0.9);
      for (const v of [0.45, 1.3, 2.2]) put(0, door - 0.1, v, 1.02, 0.08, 0.03, 0.085, bars, 1); put(0, door + 0.47, 1.12, 0.08, 0.24, 0.07, 0.1, bars, 1.4);
    }
    const blank = Math.floor(L(0, 4)), bays = [0, 1, 2, 3].filter(k => k !== blank);
    rows.forEach((v, row) => [0, 1, 2].forEach(k => {
      if (row === 0 && k === 0) return;
      const on = rng.next() < alive, u = row ? ((bays[k] + 0.5) / 4 - 0.5) * W : (k === 1 ? 0.08 : 0.33) * w, leaf = L(0, 1) < (row ? 0.35 : 0.6) ? Math.min(0.42, (row ? W / 4 - 0.2 : w * 0.25) / 2 - 0.62) : 0;
      opening(u, v, 0.92, 1.4, row ? 0.36 : 0.015, on, row === 0, leaf > 0.24 ? leaf : 0);
    }));
  };
  return house;
}
