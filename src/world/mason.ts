import { prop } from '../prologue/house/atlas';
import { add, clamp, lerp, type P2, type P3, type Shape, within, wobble } from '../prologue/house/shape';
import type { Kit } from './kit';
import type { Home } from './town';

/** Bâtir en pierre et en bois, à l'échelle d'une ville. Rien n'est jamais tout à fait droit. */

/** Un léger désordre, le même pour deux pièces qui se touchent. */
const warp = (p: P3, amount: number): P3 => (amount ? [p[0] + wobble(p[0] * 0.6, p[1] * 0.6, p[2] * 0.6 + 9) * amount, p[1] + wobble(p[0] * 0.5 + 5, p[1] * 0.6, p[2] * 0.5) * amount * 0.5, p[2] + wobble(p[0] * 0.6 + 3, p[1] * 0.6 + 7, p[2] * 0.6) * amount] : p);

export interface Stone {
  readonly tint?: P3 | number;
  readonly turn?: number;
  readonly tilt?: number;
  /** Longueur couverte par l'image, en mètres. */
  readonly tile?: number;
  /** Combien les faces ondulent. */
  readonly rough?: number;
  /** Hauteur du sol : la mousse et l'ombre montent de là. */
  readonly foot?: number;
  /** Plus grand côté d'une facette. */
  readonly cell?: number;
}

/** L'humidité monte du sol, la pluie coule du haut. */
export function aged(p: P3, foot: number, tint: P3 | number = 1): P3 {
  const [r, g, b] = typeof tint === 'number' ? [tint, tint, tint] : tint, up = Math.max(0, p[1] - foot);
  const moss = clamp(Math.exp(-up / 0.7) * (0.55 + wobble(p[0] * 0.8, p[1] * 0.5, p[2] * 0.8) * 0.75) + Math.max(0, wobble(p[0] * 0.23, p[1] * 0.2, p[2] * 0.23) - 0.45) * 0.5);
  const k = (1 - 0.42 * Math.exp(-up / 0.32)) * (0.95 + wobble(p[0] * 0.35, p[1] * 0.28, p[2] * 0.35) * 0.15);
  return [r * k * (1 - moss * 0.36), g * k * (1 - moss * 0.14), b * k * (1 - moss * 0.46)];
}

/** Un bloc de maçonnerie, posé par le milieu de sa base. Les joints suivent les mètres du monde : ils se prolongent d'un bloc à l'autre. */
export function block(shape: Shape, x: number, y: number, z: number, w: number, h: number, d: number, { tint = 1, turn = 0, tilt = 0, tile = 4, rough = 0.03, foot = y, cell = 2.6 }: Stone = {}): void {
  const c = Math.cos(turn), s = Math.sin(turn), q = Math.cos(tilt), r = Math.sin(tilt);
  const at = (lx: number, ly: number, lz: number): P3 => { const tx = lx * q - ly * r, ty = lx * r + ly * q; return warp([x + tx * c + lz * s, y + ty, z - tx * s + lz * c], rough); };
  const [W, D] = [w / 2, d / 2], n = (l: number) => Math.max(1, Math.round(l / cell)), low = Math.min(0.5, h * 0.4);
  // Une rangée courte au pied, pour que l'ombre et la mousse s'y logent.
  const rows = h > 1.2 ? [0, low, ...Array.from({ length: n(h - low) }, (_, i) => low + ((h - low) * (i + 1)) / n(h - low))] : [0, h], row = (v: number) => rows[Math.round(v * (rows.length - 1))]!;
  const look = (_: number, __: number, p: P3) => ({ tint: aged(p, foot, tint) }), along = (p: P3) => p[0] * c - p[2] * s, across = (p: P3) => p[0] * s + p[2] * c;
  for (const [face, size] of [[1, w], [-1, w]] as const) shape.patch(n(size), rows.length - 1, (u, v) => at((u * 2 - 1) * W * face, row(v), D * face), (_, __, p) => [along(p) / tile, p[1] / tile], look);
  for (const face of [1, -1]) shape.patch(n(d), rows.length - 1, (u, v) => at(W * face, row(v), (1 - u * 2) * D * face), (_, __, p) => [across(p) / tile + 0.37, p[1] / tile], look);
  shape.patch(n(w), n(d), (u, v) => at((u * 2 - 1) * W, h, (1 - v * 2) * D), (_, __, p) => [along(p) / tile, across(p) / tile], (_, __, p) => ({ tint: aged([p[0], p[1] + 3, p[2]], foot, tint) }));
}

/** Fût, colonne ou flèche. */
export function shaft(shape: Shape, x: number, y: number, z: number, bottom: number, top: number, h: number, sides: number, { tint = 1, tile = 4, foot = y, turn = 0 }: Stone = {}): void {
  const around = Math.max(1, Math.round((Math.max(bottom, top) * 3.14) / tile));
  shape.patch(sides, h > 6 ? 3 : 1, (u, v) => { const a = -u * 6.2832 + turn, r = lerp(bottom, top, v) / 2; return [x + Math.cos(a) * r, y + v * h, z + Math.sin(a) * r]; }, (u, v) => [u * around, (y + v * h) / tile], (_, __, p) => ({ tint: aged(p, foot, tint) }));
}

/** Arc brisé entre deux points de même hauteur. */
export function ogive(shape: Shape, x0: number, z0: number, x1: number, z1: number, y: number, rise: number, radius: number, { tint = 1 }: Stone = {}, sides = 6, steps = 7): void {
  for (const [ax, az, bx, bz] of [[x0, z0, x1, z1], [x1, z1, x0, z0]] as const) {
    const path = Array.from({ length: steps }, (_, i): P3 => { const t = i / (steps - 1), k = 1 - Math.cos(t * 1.12), s = (0.5 * k) / (1 - Math.cos(1.12)); return [ax + (bx - ax) * s, y + (rise * Math.sin(t * 1.12)) / Math.sin(1.12), az + (bz - az) * s]; });
    shape.tube(path, () => radius, sides, { tint }, [4, 4]);
  }
}

/** Deux pans de toit. Le faîte, dans la profondeur, fléchit au milieu ; l'égout ondule. `at` place dans le monde. */
function gable(shape: Shape, at: (x: number, y: number, z: number) => P3, w: number, d: number, y: number, rise: number, sag: number, tint: number, nu: number, nv: number, tile = 3.2): void {
  const slant = Math.hypot(w / 2, rise);
  for (const side of [1, -1]) {
    const spot = (u: number, v: number, drop: number): P3 => {
      const lz = (1 - u * 2) * (d / 2) * side, bend = sag * Math.sin(clamp(u) * Math.PI) * (0.35 + 0.65 * v), px = side * (w / 2) * (1 - v), rough = wobble(lz * 0.8, v * 3, side * 5 + y) * 0.07 + (v === 0 ? wobble(lz * 1.7, 1, y) * 0.06 : 0);
      return at(px, y + rise * v - bend + rough - drop, lz);
    };
    shape.patch(nu, nv, (u, v) => spot(u, v, 0), (u, v) => [(u * d) / tile, (v * slant) / tile + side * 0.31], (u, v, p) => { const moss = clamp(wobble(p[0] * 0.4, p[1] * 0.4, p[2] * 0.4) * 1.1 - 0.1) * 0.3, k = tint * (0.86 + 0.14 * v + wobble(u * 5, v * 3, y) * 0.12); return { tint: [k * (1 - moss), k, k * (1 - moss * 1.2)] }; });
    // Le dessous, et l'épaisseur au bord.
    shape.patch(Math.ceil(nu / 2), 1, (u, v) => spot(1 - u, v, 0.16), (u, v) => [u, v], { tint: 0.22 });
    shape.patch(nu, 1, (u, v) => spot(u, 0, 0.16 * (1 - v)), (u, v) => [(u * d) / tile, v * 0.04], { tint: tint * 0.5 });
  }
}

/** L'image du mur : moellons dans le quart du bas, torchis au-dessus. */
const RUBBLE = 1.15, rubbleV = (y: number, band: number) => clamp((y - band * RUBBLE) / RUBBLE) * 0.238;
const limeV = (h: number) => { const t = ((h / 5) % 1.44 + 1.44) % 1.44; return 0.265 + (t < 0.72 ? t : 1.44 - t); };

const STOREY = 3.45;

/**
 * Une maison de ville : rez-de-chaussée de moellons, étage à colombages qui déborde sur la rue, toit de tuiles fatigué.
 * La façade est du côté +z avant rotation. `plain` : vue de loin seulement.
 */
export function townhouse(kit: Kit, home: Home, slot = '', plain = false, fight: 'always' | 'never' = 'always'): void {
  const options = { fight, casts: !plain }, wall = kit.on('wall', slot, options), wood = kit.on('wood', slot, options), tile = kit.on('tile', slot, options), glow = kit.on('glow', slot, { fight, casts: false });
  const { x, y, z, w, d, h, turn, alive } = home, c = Math.cos(turn), s = Math.sin(turn), seed = x * 0.37 + z * 0.53;
  // Chaque maison penche à sa façon, et l'étage avance.
  const lean: P2 = [wobble(seed, 1, 2) * 0.028, wobble(seed, 5, 2) * 0.02 + 0.008], tone = wall.random(0.72, 1.02), warm = wall.random(0.92, 1.06);
  const at = (lx: number, ly: number, lz: number): P3 => { const px = lx + lean[0] * ly, pz = lz + lean[1] * ly; return [x + px * c + pz * s, y + ly, z - px * s + pz * c]; };
  const jut = plain ? 0.2 : 0.38, tall = h > STOREY + 0.4, low = tall ? STOREY : h, cell = plain ? 4 : 1.5, n = (l: number) => Math.max(1, Math.round(l / cell));
  /** Un pan de mur : `side` 0 devant, puis en tournant. */
  const pan = (side: number, y0: number, y1: number, grow: number, upper: boolean) => {
    const W = w / 2 + grow, D = d / 2 + grow, long = side % 2 ? d + grow * 2 : w + grow * 2;
    const place = (u: number, ly: number): P3 => { const t = (u * 2 - 1); return side === 0 ? at(t * W, ly, D) : side === 1 ? at(W, ly, -t * D) : side === 2 ? at(-t * W, ly, -D) : at(-W, ly, t * D); };
    const paint = (_: number, __: number, p: P3) => { const ly = p[1] - y, eave = upper ? 1 - 0.45 * Math.exp(-(y1 - ly) / 0.4) : 1 - 0.5 * Math.exp(-(y1 - ly) / 0.25) * (tall ? 1 : 0.6), k = tone * eave; return { tint: aged(p, y, upper ? [k * warm, k * 0.96, k * 0.88] : k * 0.98) }; };
    if (upper) shape(n(long), n(y1 - y0), (u, v) => [((u + side * 0.29 + seed) * long) / 5, limeV(v * (y1 - y0) + 0.1)]);
    else for (let b = 0; b * RUBBLE < y1 - y0 - 0.01; b++) {
      const from = y0 + b * RUBBLE, to = Math.min(y1, from + RUBBLE), bump = plain ? 0 : 0.05;
      wall.patch(n(long), plain ? 1 : 2, (u, v) => { const p = place(u, lerp(from, to, v)); return warp(p, bump); }, (u, v) => [((u + side * 0.29 + b * 0.37 + seed) * long) / 5, rubbleV(lerp(from, to, v) - y0, b)], paint);
    }
    function shape(nu: number, nv: number, uv: (u: number, v: number) => P2) { wall.patch(nu, nv, (u, v) => { const p = place(u, lerp(y0, y1, v)); return plain ? p : warp(p, 0.06); }, uv, paint); }
  };
  for (let side = 0; side < 4; side++) {
    if (plain && side === 2) continue;
    // Sous les pans du toit, le mur s'arrête plus bas : le faîte fléchit, l'égout aussi.
    const under = side % 2 ? 0.34 : 0;
    pan(side, -0.4, tall ? low : low - under, 0, false);
    if (tall) pan(side, STOREY, h - under, jut, true);
  }
  // Pignons, devant et derrière.
  const rise = (w / 2) * home.steep * 1.35, half = w / 2 + (tall ? jut : 0), deep = d / 2 + (tall ? jut : 0);
  for (const face of plain ? [1] : [1, -1]) wall.patch(plain ? 1 : 4, 2, (u, v) => at((u * 2 - 1) * half * (1 - v) * face, h - 0.05 + rise * v * 0.985, deep * face), (u, v) => [((u - 0.5) * half * 2 * (1 - v) * face) / 5 + seed, limeV(v * rise + 0.3)], (_, v) => ({ tint: [tone * warm * (0.72 + 0.2 * v), tone * 0.96 * (0.72 + 0.2 * v), tone * 0.88 * (0.72 + 0.2 * v)] }));
  gable(tile, at, w + (tall ? jut * 2 : 0) + 1.1, d + (tall ? jut * 2 : 0) + 1.0, h - 0.42, rise + 0.55, wall.random(0.12, 0.34), wall.random(0.66, 0.95), plain ? 3 : 8, plain ? 2 : 5);
  // La souche de cheminée, un peu tordue.
  const chimney = at(w * 0.27, 0, -d * 0.18), top = h + rise * 0.55;
  block(wall, chimney[0], y + top - 1, chimney[2], 0.75, 2.5 + wall.random(0, 0.5), 0.7, { turn, tint: tone * 0.85, foot: -99, tile: 5, tilt: wall.random(-0.04, 0.04), cell: 9 });

  const beam = (a: P3, b: P3, wide: number, thick: number, shade = 1) => wood.beam(at(...a), at(...b), wide, thick, { rough: plain ? 0 : 0.03, parts: plain ? 1 : 2, chamfer: 0, ends: !plain, tint: 0.62 * shade * wood.random(0.85, 1.1), up: [s, 0, c] });
  const Z = deep + 0.03, X = half + 0.03;
  if (tall) {
    // Colombages : la structure se lit, avec ses écharpes. Les bouts des solives portent l'étage.
    const posts = plain ? 3 : 5;
    for (let k = 0; k <= posts; k++) { const px = (k / posts - 0.5) * 2 * (half - 0.1); beam([px, STOREY, Z], [px + wobble(k, seed, 1) * 0.08, h - 0.1, Z], 0.2, 0.14); }
    for (const q of plain ? [0, 1] : [0, 0.48, 1]) { const ly = lerp(STOREY + 0.1, h - 0.1, q); beam([-half, ly, Z], [half, ly + wobble(q, seed, 4) * 0.06, Z], 0.22, 0.17, 0.92); }
    if (!plain) {
      for (const e of [-1, 1]) beam([e * (half - 0.15), STOREY + 0.2, Z], [e * (half - (half * 2) / posts), h - 0.25, Z], 0.17, 0.1, 0.95);
      for (const e of [-1, 1]) {
        for (let k = 0; k <= 3; k++) { const pz = (k / 3 - 0.5) * 2 * (deep - 0.1); beam([e * X, STOREY, pz], [e * X, h - 0.42, pz], 0.2, 0.14); }
        for (const q of [0, 1]) { const ly = lerp(STOREY + 0.1, h - 0.48, q); beam([e * X, ly, -deep], [e * X, ly, deep], 0.22, 0.16, 0.92); }
        beam([e * X, STOREY + 0.2, deep - 0.2], [e * X, h - 0.5, deep * 0.4], 0.16, 0.1, 0.95);
      }
      for (let k = 0; k < 7; k++) { const px = (k / 6 - 0.5) * 2 * (w / 2 - 0.2); wood.beam(at(px, STOREY - 0.13, d / 2 - 0.1), at(px, STOREY - 0.13, d / 2 + jut + 0.12), 0.2, 0.22, { rough: 0.01, chamfer: 0, tint: 0.5 }); }
      // Dans le pignon : un poinçon et deux jambes.
      beam([0, h, Z], [0, h + rise * 0.9, Z], 0.18, 0.12);
      for (const e of [-1, 1]) beam([e * half * 0.55, h, Z], [e * half * 0.1, h + rise * 0.8, Z], 0.16, 0.1);
    }
  }
  // Rives du toit : deux planches qui suivent la pente.
  if (!plain) for (const e of [-1, 1]) wood.beam(at(e * (half + 0.5), h - 0.5, deep + 0.47), at(0, h + rise + 0.1, deep + 0.47), 0.07, 0.26, { rough: 0.02, parts: 2, chamfer: 0, tint: 0.5 });

  const pane = (lx: number, ly: number, lz: number, wide: number, high: number, side = 0) => {
    const out = (px: number, py: number, e = 0): P3 => (side === 0 ? at(lx + px, ly + py, lz + e) : at(side * (lz + e), ly + py, -side * (lx + px))), lit = wall.random() < alive;
    if (lit) { const a = [out(-wide / 2, 0), out(wide / 2, 0), out(wide / 2, high), out(-wide / 2, high)] as const; glow.facet(a[0], a[1], a[2], a[3], [[0, 0], [1, 0], [1, 1], [0, 1]]); }
    else if (!plain) { const r = prop('coal'); kit.on('props', slot, options).facet(out(-wide / 2, 0), out(wide / 2, 0), out(wide / 2, high), out(-wide / 2, high), [within(r, 0.02, 0.02), within(r, 0.2, 0.02), within(r, 0.2, 0.2), within(r, 0.02, 0.2)], { tint: [0.6, 0.75, 1] }); }
    if (plain) return;
    const bar = (ax: number, ay: number, bx: number, by: number, t: number, deepen = 0.05) => wood.beam(out(ax, ay, deepen), out(bx, by, deepen), t, 0.12, { rough: 0.006, chamfer: 0, ends: false, tint: 0.5, up: side === 0 ? [s, 0, c] : [c * side, 0, -s * side] });
    bar(-wide / 2, -0.05, -wide / 2, high + 0.05, 0.12); bar(wide / 2, -0.05, wide / 2, high + 0.05, 0.12); bar(-wide / 2 - 0.1, high + 0.05, wide / 2 + 0.1, high + 0.05, 0.15);
    bar(-wide / 2 - 0.16, -0.06, wide / 2 + 0.16, -0.06, 0.15, 0.1); bar(0, 0, 0, high, 0.055, 0.03); bar(-wide / 2, high * 0.55, wide / 2, high * 0.55, 0.05, 0.03);
    // Un volet sur deux est resté ouvert, l'autre pend un peu.
    for (const e of [-1, 1]) {
      if (wall.random() < 0.3) continue;
      const droop = wall.random() < 0.2 ? 0.07 : 0, a = out(e * (wide / 2 + 0.1), -droop, 0.1), b = out(e * (wide / 2 + 0.1 + wide * 0.46), droop, 0.13 + wall.random(0, 0.1)), up: P3 = [0, high, 0];
      const face: [P3, P3, P3, P3] = e > 0 ? [a, b, add(b, up), add(a, up)] : [b, a, add(a, up), add(b, up)];
      wood.facet(...face, [[0, 0], [0, 0.32], [0.45, 0.32], [0.45, 0]], { tint: [0.62, 0.66, 0.6] });
    }
  };
  if (plain) {
    for (const lx of [-0.28, 0.08, 0.32]) { if (tall) pane(lx * w, STOREY + 1, deep + 0.06, 0.9, 1.25); }
    pane(0.24 * w, 1.3, d / 2 + 0.06, 0.9, 1.2);
    return;
  }
  // Porte : un cadre, des planches, une marche usée.
  const doorX = -w * 0.2, front = d / 2 + 0.03;
  for (let k = 0; k < 4; k++) wood.beam(at(doorX - 0.45 + k * 0.3, 0, front), at(doorX - 0.45 + k * 0.3, 2.35, front), 0.29, 0.06, { rough: 0.006, chamfer: 0, tint: wood.random(0.42, 0.6), up: [s, 0, c] });
  for (const e of [-1, 1]) wood.beam(at(doorX + e * 0.68, 0, front + 0.04), at(doorX + e * 0.68, 2.5, front + 0.04), 0.18, 0.18, { rough: 0.012, chamfer: 0, tint: 0.5, up: [s, 0, c] });
  wood.beam(at(doorX - 0.85, 2.48, front + 0.05), at(doorX + 0.85, 2.52, front + 0.05), 0.22, 0.22, { rough: 0.014, chamfer: 0, tint: 0.52 });
  const [sx, , sz] = at(doorX, 0, front + 0.3);
  block(wall, sx, y - 0.1, sz, 1.5, 0.2, 0.55, { turn, tint: tone, foot: -9, tile: 20 });
  for (const lx of [0.1, 0.33]) pane(lx * w, 1.25, front, 0.82, 1.15);
  if (tall) for (const lx of [-0.3, 0.02, 0.32]) pane(lx * w, STOREY + 0.95, deep + 0.05, 0.86, 1.25);
  if (h > 8) pane(0, h + rise * 0.18, deep + 0.06, 0.66, 0.85);
  if (tall) for (const e of [-1, 1]) pane(0, STOREY + 0.95, half + 0.05, 0.8, 1.2, e);
}

/** Sol pavé, usé au milieu et sale au pied des murs. `wear` : 1 là où l'on passe, 0 contre les murs. */
export function paving(shape: Shape, x0: number, x1: number, z0: number, z1: number, tile: number, wear: (x: number, z: number) => number, tint = 1, y = 0, cell = 1.6): void {
  shape.patch(Math.round((x1 - x0) / cell), Math.round((z1 - z0) / cell), (u, v) => { const x = lerp(x0, x1, u), z = lerp(z1, z0, v), edge = u === 0 || u === 1 || v === 0 || v === 1 ? 0 : 1; return [x, y - 0.012 + wobble(x * 0.7, 1, z * 0.7) * 0.022 * edge, z]; }, (_, __, [x, , z]) => [x / tile, z / tile], (_, __, [x, , z]) => {
    const w = clamp(wear(x, z)), moss = clamp(wobble(x * 0.45, 6, z * 0.45) * 0.9 + 0.25) * (1 - w), k = tint * (0.55 + 0.42 * w + wobble(x * 0.22, 2, z * 0.22) * 0.1);
    return { tint: [k * (1 - moss * 0.3), k * (1 - moss * 0.1), k * (1 - moss * 0.4)] };
  });
}

/** Un tonneau cerclé. */
export function barrel(kit: Kit, x: number, y: number, z: number, r = 0.36, h = 0.95, slot = ''): void {
  const wood = kit.on('wood', slot), props = kit.on('props', slot), iron = prop('iron'), rings = prop('rings');
  wood.patch(10, 4, (u, v) => { const a = -u * 6.2832, k = r * (0.84 + 0.2 * Math.sin(v * Math.PI)); return [x + Math.cos(a) * k, y + v * h, z + Math.sin(a) * k]; }, (u, v) => [v * 0.35, u * 1.5], (_, v) => ({ tint: 0.55 + 0.25 * v }));
  for (const v of [0.14, 0.36, 0.64, 0.86]) { const k = r * (0.84 + 0.2 * Math.sin(v * Math.PI)) + 0.012; props.patch(10, 1, (u, t) => { const a = -u * 6.2832; return [x + Math.cos(a) * k, y + (v + (t - 0.5) * 0.06) * h, z + Math.sin(a) * k]; }, (u, t) => within(iron, u, t * 0.2)); }
  props.patch(10, 1, (u, v) => { const a = -u * 6.2832, k = r * 0.84 * (1 - v); return [x + Math.cos(a) * k, y + h - 0.03, z + Math.sin(a) * k]; }, (u, v) => { const a = -u * 6.2832; return within(rings, 0.5 + Math.cos(a) * 0.42 * (1 - v), 0.5 + Math.sin(a) * 0.42 * (1 - v)); }, { tint: 0.7 });
}

/** Une caisse de planches. */
export function crate(kit: Kit, x: number, y: number, z: number, w: number, h: number, d: number, turn: number, slot = ''): void {
  const wood = kit.on('wood', slot), c = Math.cos(turn), s = Math.sin(turn), at = (lx: number, ly: number, lz: number): P3 => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c], W = w / 2, D = d / 2;
  const n = Math.max(3, Math.round(h / 0.26));
  for (let k = 0; k < n; k++) { const ly = (k + 0.5) * (h / n), t = h / n - 0.015; for (const e of [-1, 1]) { wood.beam(at(-W, ly, e * D), at(W, ly, e * D), 0.05, t, { chamfer: 0, tint: wood.random(0.55, 0.85) }); wood.beam(at(e * W, ly, -D), at(e * W, ly, D), 0.05, t, { chamfer: 0, tint: wood.random(0.5, 0.8) }); } }
  for (let k = 0; k < 4; k++) wood.beam(at(-W + (k + 0.5) * (w / 4), h, -D), at(-W + (k + 0.5) * (w / 4), h, D), w / 4 - 0.015, 0.05, { chamfer: 0, tint: wood.random(0.6, 0.9) });
}

