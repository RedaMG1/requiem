// @ts-nocheck
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Constants } from '@babylonjs/core/Engines/constants';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateLathe } from '@babylonjs/core/Meshes/Builders/latheBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { createRng } from '../core/rng';
import { createRoseWindow } from '../scene/arena';
import { lanternHead } from '../scene/costume';
import { Builder } from './build';
import { ALTARS, GARDEN, groundAt, PLACE, STAIRS } from './plan';
import { createGrowth, isClear } from './growth';
import { NIGHTLIGHTS, nearest } from './nightlights';
import { createQuarters } from './quarters';
import { lend, plainMaterial } from './stone';

/**
 * Le lieu entier. `stuff` : les matières de la ville, voir `loadTown`. `fight` : on rebâtit le même lieu dans la scène du combat ;
 * les images ne sont alors ni relues ni copiées, et l'on dégage la place de se battre et de filmer.
 */
export function createWorld(scene, stuff, fight = false) {
  const { wall, paving, earth, slate, far, plaster, trim, glow, leaf } = fight ? Object.fromEntries(Object.entries(stuff.matter).map(([name, m]) => [name, lend(m, scene)])) : stuff.matter;
  const rng = createRng(2024), R = (a, b) => a + (b - a) * rng.next();
  /** Les petites matières : une bande de la planche, et une teinte. Elles partagent un seul dessin. */
  const small = (band, base) => ({ material: trim, band, base });
  const wood = small('beam', [0.62, 0.56, 0.5]), planks = small('plank', [0.72, 0.66, 0.6]), bars = small('iron', [0.55, 0.55, 0.6]), glass = small('glass', [1, 1, 1]), dim = small('plain', [0.03, 0.038, 0.055]), sackcloth = small('sack', [1, 1, 1]), ashlar = small('stone', [0.86, 0.84, 0.82]);
  const iron = plainMaterial(scene, 'ironwork', [0.09, 0.085, 0.09], 0.45, 0.8);
  const meshes = [], casters = [];
  /** Emplacements de bougies : position, et vraies si elles brûlent déjà. */
  const candles = [];
  const candle = (x, y, z, lit = false, size = 1, pool = null) => candles.push({ x, y, z, lit, size, pool });
  const cluster = (x, y, z, n, spread, lit = false) => { for (let i = 0; i < n; i++) { const a = R(0, 6.28), r = Math.sqrt(rng.next()) * spread; candle(x + Math.cos(a) * r, y, z + Math.sin(a) * r, lit, R(0.7, 1.35)); } };
  const sleepers = [], growth = createGrowth(scene, leaf);
  const finish = (b, shadow = true) => { shrine(b); const out = b.build(); meshes.push(...out); sleepers.push(...b.sleepers); if (shadow) casters.push(...out.filter(m => m.material !== leaf)); return out; };
  /** La veilleuse de ce lieu, s'il en a une : une borne creusée d'une niche. Forme provisoire, à remplacer par le modèle d'Astra. */
  const shrine = b => NIGHTLIGHTS.forEach(({ x, z, a, group }, find) => {
    if (group !== b.name) return;
    const y = groundAt(x, z), c = Math.cos(a), s = Math.sin(a), cut = group === 'stairs' ? wall : ashlar, at = (u, out) => [x + u * c + out * s, z - u * s + out * c], put = (u, out, v, w, h, d, stuff, tint = 1) => { const [px, pz] = at(u, out); b.box(px, y + v, pz, w, h, d, stuff, tint, a); };
    put(0, 0, -0.1, 0.92, 0.28, 0.62, cut, 0.8); put(0, 0, 0.18, 0.74, 0.62, 0.46, wall, 0.95); put(0, 0.02, 0.8, 0.86, 0.1, 0.56, cut, 1.05);
    for (const e of [-1, 1]) put(e * 0.33, 0, 0.9, 0.13, 0.66, 0.44, cut, 0.95); put(0, -0.18, 0.9, 0.56, 0.66, 0.08, wall, 0.7); put(0, 0, 1.56, 0.9, 0.12, 0.56, cut, 1);
    b.roof(x, y + 1.68, z, 0.96, 0.4, 0.6, wall, 0.95, a);
    for (const [u, out, size] of [[0, 0.06, 0.62], [-0.16, 0.1, 0.42], [0.17, 0.02, 0.48]]) { const [px, pz] = at(u, out); candles.push({ x: px, y: y + 0.9, z: pz, lit: false, size, pool: y + 0.02, find }); }
  });

  // --- Sol, quai et jetée ---
  let b = new Builder(scene, 'ground');
  // La ville, fendue par le canal ; puis le quai, le port et son ponton, et le quai de l'est.
  b.box(-39.5, -6, -32, 129, 6, 66, paving, 0.9, 0, 0, 5.5); b.box(68.5, -6, -32, 71, 6, 66, paving, 0.9, 0, 0, 5.5); b.box(29, -6, -46.35, 8, 6, 37.3, paving, 0.9, 0, 0, 5.5);
  b.box(0, -6, 7.6, 25, 6, 13.6, paving, 1, 0, 0, 5.5);
  b.box(-29.6, -6, 7.6, 34.2, 6, 13.6, paving, 1, 0, 0, 5.5); b.box(-37, -1.2, 20.6, 3.3, 1.2, 13, paving, 1.05, 0, 0, 5.5);
  b.box(18.75, -6, 5.1, 12.5, 6, 8.6, paving, 1, 0, 0, 5.5);
  b.box(0, -1.2, 30.5, 5, 1.2, 33.5, paving, 1.05, 0, 0, 5.5);
  finish(b, false);
  b = new Builder(scene, 'quay');
  for (let i = 0; i < 9; i++) {
    const z = 45.4 - i * 3.9;
    for (const s of [-1, 1]) {
      b.box(s * 2.62, -1.4, z, 0.5, 2.3, 0.62, wall, R(0.75, 1));
      b.box(s * 2.62, 0.9, z, 0.66, 0.14, 0.78, wall, 0.95);
      candle(s * 2.62, 1.04, z);
      if (i < 8 && rng.next() < 0.72) b.box(s * 2.62, -1.2, z - 1.95, 0.34, R(1.45, 1.75), 3.2, wall, R(0.6, 0.85));
    }
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) b.cone(s * (5 + i * 2.1), 0, 13.3, 0.34, 0.42, 0.75, bars, 1, 8);
    b.box(s * 9.4, 0, 9.6, 1.5, 1.1, 1.2, wood, R(0.8, 1.3), R(-0.4, 0.4)); b.box(s * 10.4, 0, 8, 1.1, 0.9, 1.1, wood, R(0.8, 1.3), R(-0.4, 0.4));
    cluster(s * 7.6, 0.02, 11.8, 6, 0.9);
  }
  // Barques.
  for (const [x, z, a] of [[-6.5, 17, 0.5], [6.8, 19, -0.7], [-8, 26, 1.9], [9, 31, 0.3]]) {
    const hull = Array.from({ length: 9 }, (_, i) => { const t = i / 8 * 2 - 1; return [x + Math.sin(a) * t * 2.4, -0.72 + 0.42 * t * t, z + Math.cos(a) * t * 2.4]; });
    b.tube(hull, t => 0.12 + 0.62 * Math.sqrt(Math.max(0, 1 - (t * 2 - 1) ** 2)), wood, 0.8, 8);
  }
  finish(b);

  // --- Maisons ---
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
  b = new Builder(scene, 'alley');
  // Façades du quai et de la ruelle : elles cachent la place jusqu'au dernier moment.
  house(b, -11.2, -3.6, 8, 8.4, 7.2, 0, 0, 0.6, 0.6); house(b, 3.2, -4.2, 8.6, 8.6, 3.75, 0, 0, 0.6, 0.55); house(b, 12, -3.8, 8, 8.4, 6.6, 0); house(b, 62, -4.5, 8.6, 9, 8.2, 0); house(b, -20, -4.2, 8, 9, 8.6, 0);
  house(b, -10.4, -14.6, 9, 7.4, 8.8, Math.PI / 2); house(b, -6.6, -24.6, 9.4, 7.6, 9.2, Math.PI / 2, 0, 0.5);
  house(b, 6.6, -14.4, 9, 7.6, 7.4, -Math.PI / 2, 0, 0.5, 0.55); house(b, 6.6, -24.4, 9.4, 7.6, 9.6, -Math.PI / 2);
  // Un porche au bout de la ruelle : il cadre la cathédrale.
  for (const s of [-1, 1]) { b.box(s * 2.75, 0, -31, 1.1, 6.2, 1.6, wall, 0.95); b.box(s * 2.75, 6.2, -31, 1.4, 0.4, 1.9, wall, 1.1); }
  b.arch(-2.4, -31, 2.4, -31, 5.4, 2.6, 0.34, wall, 1); b.box(0, 8.1, -31, 7, 1.6, 1.5, wall, 0.9);
  for (const [x, z] of [[-6.2, -3], [-1.8, -9], [-2.2, -18], [2.2, -23], [-2.2, -28]]) cluster(x, 0.02, z, 3, 0.25);
  growth.ivy(b, -1.1, -5.2, -Math.PI / 2, 3.4, 2.7); growth.ivy(b, -2.78, -20.7, Math.PI / 2, 1.6, 3.1); growth.ivy(b, 2.78, -18.1, -Math.PI / 2, 1.4, 2.6);
  for (const [x0, z0, x1, z1] of [[-6.5, -13, -6.5, 0], [-1.25, -8, -1.25, 0], [2.6, -30, 2.6, -12], [-2.65, -30, -2.65, -20]]) growth.verge(b, x0, z0, x1, z1, 9);
  finish(b);
  // Autour de la place.
  b = new Builder(scene, 'square');
  // En combat, les deux maisons du sud sont dans le dos de la caméra : elles se cachent à part.
  const rear = fight ? new Builder(scene, 'rear') : b;
  for (const deg of [32, 60, 120, 148, 212, 240, 300, 328]) {
    const a = deg * Math.PI / 180, w = R(7.6, 8.8), r = PLACE.r + 4.6;
    house(deg === 32 || deg === 328 ? rear : b, PLACE.x + Math.sin(a) * r, PLACE.z + Math.cos(a) * r, w, 8, R(6.8, 9.8), a + Math.PI, 0, 0.45);
  }
  finish(b);
  if (fight) finish(rear);
  // La ville plus loin, jusqu'aux pentes de la cathédrale.
  b = new Builder(scene, 'town');
  for (let i = 0; i < 44; i++) {
    const s = i % 2 ? 1 : -1, z = R(-100, -8), x = s * (R(52, 74) + (z < -62 ? 0 : z < -26 ? 26 : 7)) + (z < -62 ? -s * R(4, 24) : 0);
    house(b, x, z, R(6.5, 9), R(7, 9), R(6, 11), R(-0.4, 0.4) + (rng.next() < 0.5 ? 0 : -s * Math.PI / 2), z < -62 ? R(0, 7) : 0, 0.3);
  }
  for (const [x, z] of [[-58, -13], [-52, -22], [-60, -25], [64, -15], [62, -25], [70, -22], [-53, -13], [73, -10]]) house(b, x, z, R(7, 9), 8, R(6, 10), R(-0.2, 0.2), 0, 0.35);
  finish(b, false);

  // --- Arbre de la place, chargé de bougies ---
  b = new Builder(scene, 'tree');
  const branch = (b, x, y, z, dx, dy, dz, length, thick, depth) => {
    const pts = [[x, y, z]]; let [px, py, pz] = [x, y, z];
    for (let i = 0; i < 5; i++) { dx += R(-0.22, 0.22); dz += R(-0.22, 0.22); dy += R(-0.12, 0.14); const l = Math.hypot(dx, dy, dz); px += dx / l * length / 5; py += dy / l * length / 5; pz += dz / l * length / 5; pts.push([px, py, pz]); }
    b.tube(pts, t => thick * (1 - 0.55 * t), wood, 0.75, 6);
    if (depth === 0) { if (rng.next() < 0.8) candle(px, py, pz, false, 0.7); return; }
    for (let k = 0; k < (depth > 1 ? 3 : 2); k++) { const a = R(0, 6.28); branch(b, px, py, pz, Math.cos(a) * 0.95, R(0.15, 0.8), Math.sin(a) * 0.95, length * R(0.6, 0.78), thick * 0.5, depth - 1); }
  };
  b.cone(0, 0, PLACE.z, 3.9, 3.7, 0.55, wall, 1, 14); b.cone(0, 0.5, PLACE.z, 3.3, 3.2, 0.12, earth, 0.7, 14);
  branch(b, 0, 0.5, PLACE.z, 0.05, 1, 0.04, 4.6, 0.5, 3);
  for (let i = 0; i < 16; i++) { const a = i / 16 * 6.28; candle(Math.sin(a) * 1.75, 0.55, PLACE.z + Math.cos(a) * 1.75); }
  finish(b);

  // --- Cloître ---
  b = new Builder(scene, 'cloister');
  const wallRun = (x0, z0, x1, z1, h, t = 0.8, tint = R(0.75, 0.95)) => { const l = Math.hypot(x1 - x0, z1 - z0); b.box((x0 + x1) / 2, 0, (z0 + z1) / 2, l, h, t, wall, tint, -Math.atan2(z1 - z0, x1 - x0)); };
  wallRun(-46.4, -56.4, -21.6, -56.4, 6.4); // Au sud, une porte vers les halles ; à l'ouest, une autre vers le verger.
  wallRun(-46.4, -31.6, -35.2, -31.6, 6.4); wallRun(-30.8, -31.6, -21.6, -31.6, 6.4, 0.8, 0.85); wallRun(-46.4, -56.4, -46.4, -38.6, 6.4); wallRun(-46.4, -35, -46.4, -31.6, 6.4, 0.8, 0.85);
  b.box(-33, 3.6, -31.6, 4.8, 2.8, 0.8, wall, 0.85); b.arch(-35.1, -31.6, -30.9, -31.6, 2.6, 1.1, 0.22, wall, 1.05); b.box(-46.4, 3.6, -36.8, 0.8, 2.8, 4, wall, 0.85); b.arch(-46.4, -38.5, -46.4, -35.1, 2.6, 1.1, 0.22, wall, 1.05);
  wallRun(-21.6, -56.4, -21.6, -46.6, 6.4); wallRun(-21.6, -41.4, -21.6, -31.6, 6.4);
  const [gx0, gx1, gz0, gz1] = [GARDEN.x0 + 0.4, GARDEN.x1 - 0.4, GARDEN.z0 + 0.4, GARDEN.z1 - 0.4], N = 4;
  // Pour se battre dans le jardin, on ouvre les deux côtés d'où la caméra regarde.
  const sides = fight ? [[gx0, gz0, gx1, gz0], [gx0, gz0, gx0, gz1]] : [[gx0, gz0, gx1, gz0], [gx0, gz1, gx1, gz1], [gx0, gz0, gx0, gz1], [gx1, gz0, gx1, gz1]];
  for (let i = 0; i < N; i++) for (const [ax, az, bx, bz] of sides) {
    const p = k => [ax + (bx - ax) * k / N, az + (bz - az) * k / N], [x0, z0] = p(i), [x1, z1] = p(i + 1);
    for (const [x, z] of i === N - 1 ? [p(i), p(i + 1)] : [p(i)]) { b.box(x, 0, z, 0.8, 0.9, 0.8, wall, 0.95); b.cone(x, 0.9, z, 0.42, 0.38, 2.3, wall, 1.1, 10); b.cone(x, 3.2, z, 0.42, 0.85, 0.35, wall, 1.1, 8); }
    b.arch(x0, z0, x1, z1, 3.5, 1.5, 0.17, wall, 1.05);
    const along = Math.abs(bx - ax) > 1; b.box((x0 + x1) / 2, 5.05, (z0 + z1) / 2, along ? Math.abs(x1 - x0) + 0.4 : 0.6, 0.9, along ? 0.6 : Math.abs(z1 - z0) + 0.4, wall, 0.95);
    if (i !== 1) b.box((x0 + x1) / 2, 0, (z0 + z1) / 2, along ? 2.3 : 0.5, 0.75, along ? 0.5 : 2.3, wall, 0.8);
  }
  b.box((gx0 + gx1) / 2, -0.02, (gz0 + gz1) / 2, gx1 - gx0, 0.06, gz1 - gz0, earth, [0.75, 0.95, 0.7], 0, 0, 5);
  // Toiture des galeries, inclinée vers le jardin.
  for (const [x, z, l, turn] of [[-34, -53, 25, 0], [-43, -44, 25, Math.PI / 2], ...(fight ? [] : [[-34, -35, 25, Math.PI], [-25, -44, 25, -Math.PI / 2]])]) { const n = new TransformNode('n', scene); n.position.set(x, 6.35, z); n.rotation.y = turn; addSlab(b, n, l, slate); }
  cluster(-24, 0.02, -39.6, 4, 0.5); cluster(-24, 0.02, -48.6, 4, 0.5); cluster(-44.6, 0.02, -34, 5, 0.7); cluster(-44.6, 0.02, -54, 5, 0.7);
  growth.meadow(b, gx0 + 0.5, gx1 - 0.5, gz0 + 0.5, gz1 - 0.5, 110, (x, z) => !fight || isClear('cloister', x, z, -5), 1.1); growth.ivy(b, -45.98, -42.4, Math.PI / 2, 3.2, 3.6); growth.ivy(b, -28, -55.98, 0, 3.6, 3.4); growth.verge(b, -46, -55.9, -46, -39.5, 12); growth.verge(b, -45, -56, -23, -56, 12);
  finish(b);

  // --- Cimetière ---
  const cleared = new Builder(scene, 'cleared');
  b = new Builder(scene, 'graves');
  b.box(34, -0.03, -44, 24, 0.07, 28, earth, 0.85, 0, 0, 5);
  wallRun(21.6, -58.4, 46.4, -58.4, 2.7); wallRun(21.6, -29.6, 36.4, -29.6, 2.7); wallRun(41.6, -29.6, 46.4, -29.6, 2.7, 0.8, 0.85); wallRun(46.4, -58.4, 46.4, -46.6, 2.7); wallRun(46.4, -41.4, 46.4, -29.6, 2.7, 0.8, 0.85); wallRun(21.6, -58.4, 21.6, -46.6, 2.7); wallRun(21.6, -41.4, 21.6, -29.6, 2.7);
  for (const s of [-46.8, -41.2]) { b.box(21.6, 0, s, 1.3, 4.3, 1.3, wall, 1); b.cone(21.6, 4.3, s, 1.8, 0, 1.2, wall, 0.9, 4, Math.PI / 4); }
  for (const [x, z] of [[36.6, -29.6], [41.4, -29.6], [46.4, -46.6], [46.4, -41.4]]) { b.box(x, 0, z, 1.1, 3.6, 1.1, wall, 1); b.cone(x, 3.6, z, 1.6, 0, 1, wall, 0.9, 4, Math.PI / 4); }
  for (let i = 0; i < 6; i++) for (let j = 0; j < 7; j++) {
    const x = 25.4 + i * 3.5 + R(-0.5, 0.5), z = -56 + j * 4 + R(-0.6, 0.6), free = Math.abs(z + 44) > 2.6 && Math.hypot(x - 41.5, z + 35) > 3.4;
    if (!free || rng.next() < 0.14) continue;
    const t = R(0.65, 1.05), tilt = R(-0.14, 0.14), kind = rng.next(), door = Math.abs(x - 39) < 2.8 && z > -34, count = candles.length, g = door || (fight && x > 28.6 && x < 42.2 && z > -51.5 && z < -31) ? cleared : b;
    g.box(x, -0.1, z, 1.15, 0.28, 0.6, ashlar, t);
    if (kind < 0.45) { g.box(x, 0.1, z, 0.85, R(1.1, 1.7), 0.2, ashlar, t, R(-0.12, 0.12), tilt); }
    else if (kind < 0.8) { g.box(x, 0.1, z, 0.2, 1.9, 0.2, ashlar, t, 0, tilt); g.box(x - tilt * 1.2, 1.25, z, 1.0, 0.2, 0.2, ashlar, t, 0, tilt); }
    else { g.cone(x, 0.1, z, 0.75, 0.4, 2.2, ashlar, t, 4, 0.78); g.cone(x, 2.3, z, 0.62, 0, 0.5, ashlar, t, 4, 0.78); }
    if (rng.next() < 0.45) cluster(x, 0.14, z + 0.65, 1 + Math.floor(rng.next() * 2), 0.25, rng.next() < 0.45);
    if (door) candles.length = count;
  }
  for (const [x, z] of [[25, -33], [43.5, -54], [44, -45]]) branch(b, x, 0, z, R(-0.1, 0.1), 1, R(-0.1, 0.1), 3.6, 0.32, 2);
  growth.meadow(b, 22.6, 45.6, -57.6, -30.4, 230, (x, z) => (Math.abs(z + 44) > 1.5 || x > 38) && (!fight || isClear('graves', x, z, -6)), 1.15); growth.ivy(b, 45.98, -51, -Math.PI / 2, 4, 2.3); growth.ivy(b, 30, -57.98, 0, 5, 2.4); growth.ivy(b, 22.02, -35, Math.PI / 2, 3.6, 2.2);
  finish(b);

  for (const m of cleared.build()) m.dispose();

  // --- Autels des flammes ---
  b = new Builder(scene, 'altars');
  for (const { x, z } of ALTARS) { b.cone(x, 0, z, 2.2, 2.0, 0.35, ashlar, 1, 8); b.cone(x, 0.35, z, 0.85, 0.65, 1.0, ashlar, 1.1, 8); b.cone(x, 1.35, z, 0.8, 1.7, 0.4, ashlar, 1.1, 10); }
  finish(b);

  // --- Remparts, grille et grand escalier ---
  b = new Builder(scene, 'stairs');
  for (const s of [-1, 1]) {
    b.box(s * 52, -1, -62.6, 93, 8.6, 1.8, wall, 0.75);
    for (let i = 0; i < 9; i++) b.box(s * (10 + i * 9), 0, -61.4, 1.5, 7, 1.6, wall, 0.85);
    b.box(s * 5.9, 0, GATE, 1.7, 7.2, 1.9, wall, 1); b.box(s * 5.9, 7.2, GATE, 2.1, 0.45, 2.3, wall, 1.1); b.cone(s * 5.9, 7.6, GATE, 2.3, 0, 2.4, wall, 0.95, 4, Math.PI / 4);
    b.box(s * 7.1, -1, -75.5, 1.7, 11.4, 23, wall, 0.8);
    // Rampe en gradins.
    for (let i = 0; i < 6; i++) { const z = -66.5 - i * 3.6, y = (i + 1) / 6 * STAIRS.top; b.box(s * 6.55, y - 2.2, z, 1.2, 3.3, 1.3, wall, 1); candle(s * 6.55, y + 1.1, z, false, 1.3); }
    b.box(s * 24, 0, -92, 33, STAIRS.top - 0.06, 60, wall, 0.62);
  }
  b.arch(-5.1, GATE, 5.1, GATE, 6.4, 3.2, 0.36, wall, 1.05);
  for (let i = 0; i < 24; i++) b.box(0, -0.4, STAIRS.z0 - (i + 0.5) * 21 / 24, 13, (i + 1) * STAIRS.top / 24 + 0.4, 21 / 24 + 0.02, paving, i % 2 ? 1.05 : 0.9, 0, 0, 5.5);
  b.box(0, 0, -103, 40, STAIRS.top, 34, paving, 1, 0, 0, 5.5);
  // Le parvis continue de chaque côté, derrière un garde-corps.
  for (const s of [-1, 1]) { b.box(s * 30, STAIRS.top - 0.05, -92, 22, 0.06, 60, paving, 0.8, 0, 0, 5.5); b.box(s * 14, STAIRS.top - 0.05, -78, 12, 0.06, 16.4, paving, 0.8, 0, 0, 5.5); b.box(s * 16.8, STAIRS.top, -91.6, 0.5, 1, 13.8, wall, 0.95); b.box(s * 16.8, STAIRS.top + 1, -91.6, 0.68, 0.14, 14, wall, 1.1); b.box(s * 12.4, STAIRS.top, -84.5, 9.2, 1, 0.5, wall, 0.95); b.box(s * 12.4, STAIRS.top + 1, -84.5, 9.4, 0.14, 0.68, wall, 1.1); }
  finish(b);

  // --- Cathédrale ---
  b = new Builder(scene, 'cathedral');
  const Y = STAIRS.top, F = -100;
  b.box(0, Y, F - 22, 27, 33, 42, far, 0.8); b.roof(0, Y + 33, F - 22, 28, 13, 43, slate, 0.8);
  b.box(0, Y, F + 0.2, 17, 12.4, 3.2, far, 0.95); b.roof(0, Y + 12.4, F + 0.4, 9, 6.4, 3.2, far, 1);
  b.roof(0, Y + 33, F - 0.6, 16, 9, 1.6, far, 0.95); b.cone(0, Y + 42, F - 0.6, 0.5, 0.3, 3.4, far, 1, 4);
  for (const s of [-1, 1]) {
    const x = s * 13.4;
    b.box(x, Y, F - 3.4, 9.6, 47, 9.6, far, 0.88);
    for (const [cx, cz] of [[-4.6, 4.6], [4.6, 4.6], [-4.6, -4.6], [4.6, -4.6]]) { b.box(x + cx, Y, F - 3.4 + cz, 1.9, 38, 1.9, far, 0.98); b.cone(x + cx, Y + 38, F - 3.4 + cz, 2.4, 0, 6, far, 0.95, 4, Math.PI / 4); b.cone(x + cx, Y + 47, F - 3.4 + cz, 1.5, 0, 6.5, far, 1, 8); }
    for (const y of [12.4, 24, 35.6, 46]) b.box(x, Y + y, F - 3.4, 11.4, 0.7, 11.4, far, 1.12);
    b.cone(x, Y + 47, F - 3.4, 9.6, 0, s < 0 ? 26 : 15, slate, 0.85, 8, Math.PI / 8);
    // Baies hautes : vides et noires, sauf une qui brille.
    for (const [y, h] of [[14.4, 7.6], [26, 7.6], [37.4, 7]]) for (const k of [-1.7, 1.7]) { b.box(x + k, Y + y, F + 1.45, 1.7, h, 0.12, dim, 1); b.arch(x + k - 0.95, F + 1.5, x + k + 0.95, F + 1.5, Y + y + h - 0.6, 1.7, 0.2, far, 1.15); for (const q of [-0.95, 0.95]) b.cone(x + k + q, Y + y, F + 1.5, 0.34, 0.34, h - 0.4, far, 1.1, 6); }
    // Contreforts et arcs-boutants.
    for (let i = 0; i < 4; i++) { const z = F - 13 - i * 8.5; b.box(s * 22, Y, z, 2, 19, 2.6, far, 0.8); b.cone(s * 22, Y + 19, z, 2.8, 0, 6, far, 0.9, 4, Math.PI / 4); b.tube([[s * 22, Y + 17.5, z], [s * 19.4, Y + 21.5, z], [s * 16.6, Y + 24, z], [s * 13.4, Y + 25, z]], 0.55, far, 0.85, 6); }
  }
  // Portails : trois voussures emboîtées, et la porte centrale entrouverte sur la lumière.
  for (const [x, w, h] of [[0, 5.2, 6.6], [-6.4, 3, 4.6], [6.4, 3, 4.6]]) {
    for (let k = 0; k < 3; k++) { const g = k * 0.42; b.arch(x - w / 2 - g, F + 1.9 + k * 0.28, x + w / 2 + g, F + 1.9 + k * 0.28, Y + h * 0.62, h * 0.55 + g, 0.24, far, 1.15); for (const q of [-1, 1]) b.cone(x + q * (w / 2 + g), Y, F + 1.9 + k * 0.28, 0.46, 0.42, h * 0.64, far, 1.15, 8); }
    b.box(x, Y, F + 1.82, w, h * 0.66, 0.1, wood, 0.55); b.box(x, Y + h * 0.66, F + 1.82, w * 0.72, h * 0.3, 0.1, far, 0.5);
  }
  b.box(0, Y, F + 1.9, 0.5, 4.3, 0.1, glow, 1);
  // La lumière qui s'élargit quand elle pousse les portes.
  const portal = CreatePlane('portal', { width: 1, height: 4.3 }, scene); portal.position.set(0, Y + 2.15, F + 1.98); portal.material = plainMaterial(scene, 'portal', [0, 0, 0], 1, 0, [3.4, 2.1, 1.05]); portal.material.backFaceCulling = false; portal.isPickable = false; portal.alwaysSelectAsActiveMesh = true; portal.setEnabled(false);
  // Galerie de colonnettes sous la rosace.
  for (let i = 0; i < 11; i++) b.cone(-7.5 + i * 1.5, Y + 13, F + 0.75, 0.34, 0.34, 3.3, far, 1.15, 6);
  b.box(0, Y + 16.3, F + 0.6, 17, 0.6, 1.3, far, 1.1);
  { const disc = CreateCylinder('disc', { height: 0.1, diameter: 14.6, tessellation: 40 }, scene); disc.rotation.x = Math.PI / 2; disc.position.set(0, Y + 25, F - 0.95); b.add(disc, dim, 0.4); }
  // Cercle de pierre de la rosace.
  for (const [r, t] of [[7.4, 0.55], [8.1, 0.4]]) b.tube(Array.from({ length: 41 }, (_, i) => [Math.sin(i / 40 * 6.2832) * r, Y + 25 + Math.cos(i / 40 * 6.2832) * r, F - 0.85]), t, far, 1.15, 6);
  for (const s of [-1, 1]) { cluster(s * 4.2, Y + 0.02, F + 4.2, 9, 1.1); cluster(s * 10.5, Y + 0.02, F + 3.8, 7, 1.0); }
  const minster = finish(b, false);
  const rose = createRoseWindow(scene);
  rose.unfreezeWorldMatrix(); rose.position.set(0, Y + 25, F - 0.72); rose.scaling.setAll(14.4 / 15); rose.computeWorldMatrix(true); rose.freezeWorldMatrix();
  rose.material.emissiveTexture.level = 1.7;
  rose.group = 'rose'; meshes.push(rose);

  // --- Les nouveaux lieux. Leur propre hasard : y toucher ne change rien à la première carte ---
  { const own = createRng(808), O = (a, c) => a + (c - a) * own.next(); createQuarters({ scene, fight, finish, house, branch, candle, cluster, R: O, rng: own, wall, paving, slate, wood, planks, bars, ashlar, small, earth, dim, growth }); }

  // --- La grille : deux vantaux de fer ---
  const leaves = [-1, 1].map(s => {
    const leaf = new TransformNode('leaf', scene); leaf.position.set(s * 5, 0, GATE);
    const g = new Builder(scene, `gate${s}`);
    for (let i = 0; i < 9; i++) { const x = -s * (0.25 + i * 0.56), h = 4.6 + 1.5 * Math.sin((i / 8) * 1.5); g.cone(x, 0.15, 0, 0.11, 0.11, h, bars, 1, 6); g.cone(x, h + 0.1, 0, 0.24, 0, 0.45, bars, 1, 4); }
    for (const y of [0.4, 2.6, 4.4]) g.box(-s * 2.5, y, 0, 4.8, 0.12, 0.12, bars, 1);
    for (const m of g.build()) { m.unfreezeWorldMatrix(); m.doNotSyncBoundingInfo = false; m.parent = leaf; meshes.push(m); casters.push(m); }
    return leaf;
  });

  if (fight) for (const m of meshes) if (m.name.startsWith('quay-')) m.dispose();
  // Chaque fenêtre éteinte attend la veilleuse la plus proche. La carte et le combat s'allument ensemble : ils partagent `stuff`.
  stuff.wakers.push(createWaker(sleepers.filter(({ mesh }) => !mesh.isDisposed())));
  return { meshes: meshes.filter(m => !m.isDisposed()), casters, candles, rose, leaves, minster, portal, stuff, materials: { wall, iron, wood }, kinds: { glow, slate, paving, wall } };
}
const GATE = -61;

/** Rend `(veilleuse, part)` : ses fenêtres s'allument de proche en proche quand `part` va de 0 à 1. */
function createWaker(sleepers) {
  const groups = sleepers.map(({ mesh, windows }) => {
    const full = Float32Array.from(mesh.getVerticesData('position')), now = full.slice();
    const hide = ({ start, count }) => { for (let i = 0; i < count; i++) now[start + i] = full[start + i % 3]; };
    for (const w of windows) { w.find = nearest(w.x, w.z); w.far = Math.hypot(w.x - NIGHTLIGHTS[w.find].x, w.z - NIGHTLIGHTS[w.find].z); w.on = false; hide(w); }
    mesh.setVerticesData(VertexBuffer.PositionKind, now, true);
    return { mesh, windows, full, now, hide };
  });
  const reach = NIGHTLIGHTS.map((_, k) => Math.max(1, ...groups.flatMap(g => g.windows.filter(w => w.find === k).map(w => w.far))));
  return (k, share) => {
    for (const { mesh, windows, full, now, hide } of groups) {
      let changed = false;
      for (const w of windows) { const on = share > 0 && w.find === k ? w.far <= share * reach[k] : w.find === k ? false : w.on; if (on === w.on) continue; w.on = on; changed = true; if (on) now.set(full.subarray(w.start, w.start + w.count), w.start); else hide(w); }
      if (changed) mesh.updateVerticesData(VertexBuffer.PositionKind, now, false);
    }
  };
}

/** Pan de toit incliné, le côté bas vers +z avant rotation. */
function addSlab(b, node, length, material) {
  const m = b.box(0, 0, 0, length, 0.24, 7.6, material, 0.8); const list = b.groups.get(material); list.pop();
  m.position.set(0, 0, 0); m.rotation.set(0.24, 0, 0); m.bakeCurrentTransformIntoVertices();
  m.parent = node; m.computeWorldMatrix(true); const w = m.getWorldMatrix().clone(); m.parent = null; m.bakeTransformIntoVertices(w); list.push(m); node.dispose();
}

/** Le veilleur errant : longue robe noire, mains jointes, et une lanterne de fer à la place de la tête. */
export function createWanderer(scene, materials) {
  const root = new TransformNode('wanderer', scene);
  const cloth = materials.shroud ??= plainMaterial(scene, 'shroud', [0.035, 0.032, 0.04], 0.8);
  cloth.backFaceCulling = false; cloth.twoSidedLighting = true;
  const profile = [[0.95, 0], [0.8, 0.5], [0.62, 1.2], [0.5, 2.0], [0.56, 2.5], [0.46, 2.82], [0.24, 2.98]];
  const robe = CreateLathe('robe', { shape: profile.map(([x, y]) => new Vector3(x, y, 0)), tessellation: 26 }, scene);
  const p = robe.getVerticesData('position');
  for (let i = 0; i < p.length; i += 3) { const a = Math.atan2(p[i], p[i + 2]), k = Math.max(0, 1 - p[i + 1] / 2.4), f = 1 + k * 0.16 * Math.sin(a * 9); p[i] *= f; p[i + 2] *= f * 0.9; if (p[i + 1] < 0.1) p[i + 1] += 0.1 * Math.sin(a * 5); }
  robe.setVerticesData('position', p); const n = []; VertexData.ComputeNormals(p, robe.getIndices(), n, { useRightHandedSystem: true }); robe.setVerticesData('normal', n);
  robe.material = cloth; robe.parent = root;
  const fire = plainMaterial(scene, 'lantern-fire', [0, 0, 0], 1, 0, [3.2, 1.3, 0.35]), iron = materials.lantern ??= plainMaterial(scene, 'lantern-iron', [0.16, 0.125, 0.095], 0.46, 0.85); // la flamme, elle, change avec l'humeur de chacun
  iron.backFaceCulling = false; iron.twoSidedLighting = true;
  const neck = new TransformNode('neck', scene); neck.parent = root; neck.position.set(0, 3.42, 0.04); neck.scaling.setAll(1.18);
  const { meshes: head } = lanternHead(scene, iron, cloth, fire, neck);
  const b = new Builder(scene, 'sleeves'); for (const s of [-1, 1]) b.tube([[s * 0.4, 2.62, 0.02], [s * 0.66, 2.2, 0.28], [s * 0.42, 1.92, 0.62], [s * 0.06, 1.86, 0.72]], t => 0.17 + 0.07 * t, cloth, 1, 9);
  // Tout le tissu en un seul maillage : trois dessins par veilleur, pas un de plus.
  const [collar, cage, flame] = head, bare = m => { m.setParent(null); m.bakeCurrentTransformIntoVertices(); m.setVerticesData('color', new Array(m.getTotalVertices() * 4).fill(1)); if (m.isUnIndexed) m.setIndices(Array.from({ length: m.getTotalVertices() }, (_, i) => i)); m.isUnIndexed = false; return m; };
  const veil = Mesh.MergeMeshes([robe, collar, ...b.build()].map(m => { m.unfreezeWorldMatrix(); m.doNotSyncBoundingInfo = false; return bare(m); }), true, true); veil.name = 'robe'; veil.material = cloth; veil.parent = root;
  const parts = [veil, cage, flame];
  for (const m of parts) { m.unfreezeWorldMatrix?.(); m.doNotSyncBoundingInfo = false; m.isPickable = false; m.receiveShadows = false; }
  return { root, parts, fire, flame };
}
