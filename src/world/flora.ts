import { leaf, prop, type Leaf } from '../prologue/house/atlas';
import { add, lerp, type P2, type P3, scale, type Shape, smooth, unit, within, wobble } from '../prologue/house/shape';
import { rock } from '../prologue/house/walls';
import type { Kit } from './kit';

/** Tout ce qui pousse, et tout ce qu'on empile à la main au bord d'un chemin. */

type Height = (x: number, z: number) => number;

/** Une image découpée, dressée. `low` et `high` : prise au vent en bas et en haut. */
export function card(shape: Shape, center: P3, right: P3, up: P3, normal: P3 | ((p: P3) => P3), region: ReturnType<typeof leaf>, tint: P3, low: number, high: number): void {
  const at = (i: number, j: number) => {
    const p = add(add(center, scale(right, i)), scale(up, j)), [u, v] = within(region, (i + 1) / 2, (j + 1) / 2);
    return shape.point(p, typeof normal === 'function' ? normal(p) : normal, u, v, { tint: scale(tint, j < 0 ? 0.66 : 1.04), sway: j < 0 ? low : high });
  };
  const a = at(-1, -1), b = at(1, -1), c = at(1, 1), d = at(-1, 1);
  shape.quad(a, b, c, d);
}


/** Une touffe : deux images croisées. `h` et `w` : demi-hauteur, demi-largeur. */
export function tuft(shape: Shape, x: number, y: number, z: number, h: number, w: number, kind: Leaf, tint: P3, wind = 0.35): void {
  const a = shape.random(0, 3.1), lean = h * 0.22;
  // La normale penche un peu : une prairie toute droite serait éclairée comme une table.
  const n = unit([shape.random(-0.22, 0.22), 1, shape.random(-0.22, 0.22)]);
  for (const t of [a, a + 1.45]) card(shape, [x, y + h - 0.04, z], [Math.cos(t) * w, 0, Math.sin(t) * w], [shape.random(-lean, lean), h, shape.random(-lean, lean)], n, leaf(kind), tint, 0, h * wind);
}

export interface TreeLook {
  /** Longueur du tronc, et sa grosseur au pied. */
  readonly trunk: number;
  readonly girth: number;
  /** Où il penche. */
  readonly lean?: P2;
  /** Bouquets par bout de branche. 0 : un arbre mort. */
  readonly leaves: number;
  readonly leafSize?: number;
  /** 0 : vert ; 1 : roux. */
  readonly autumn?: number;
  readonly depth?: 2 | 3;
  /** Branches qui montent, ou qui s'étalent. */
  readonly rise?: readonly [number, number];
  readonly tint?: number;
  /** Rameaux qui pendent. */
  readonly weeping?: number;
}

/** Un arbre qui pousse branche par branche. Rend le bout de ses rameaux. */
export function tree(kit: Kit, slot: string, [x, y, z]: P3, look: TreeLook): P3[] {
  const wood = kit.on('wood', slot), twigs: P3[] = [], depth = look.depth ?? 3, [rise0, rise1] = look.rise ?? [0.45, 1.15], tint = look.tint ?? 0.62;
  const grow = (from: P3, toward: P3, length: number, thick: number, left: number) => {
    let at = from, dir = unit(toward);
    const root = left === depth, path = [at], steps = root ? 5 : left > 0 ? 4 : 3;
    for (let i = 0; i < steps; i++) {
      dir = unit(add(dir, [wood.random(-0.27, 0.27), wood.random(-0.14, 0.2) - (left < 1 ? 0.12 + (look.weeping ?? 0) : 0), wood.random(-0.27, 0.27)]));
      at = add(at, scale(dir, length / steps));
      path.push(at);
      if (left < 2) twigs.push(at);
    }
    // Le pied s'évase dans la terre.
    wood.tube(path, t => thick * (1 - 0.5 * t) * (root ? 1 + 0.75 * Math.exp(-t * 11) : 1), root ? 9 : left === 2 ? 5 : 3, { tint });
    if (left === 0) return;
    const n = root ? 5 : 3, spin = wood.random(0, 6.28);
    for (let k = 0; k < n; k++) {
      const a = spin + (k / n) * 6.28 + wood.random(-0.3, 0.3), start = root ? path[path.length - 1 - (k % 2)]! : path[2 + (k % (steps - 1))]!;
      grow(start, [Math.cos(a), wood.random(rise0, rise1), Math.sin(a)], length * wood.random(0.62, 0.85), thick * 0.5, left - 1);
    }
  };
  grow([x, y - 0.2, z], [look.lean?.[0] ?? 0.1, 1, look.lean?.[1] ?? 0.08], look.trunk, look.girth, depth);
  if (look.leaves <= 0) return twigs;
  const foliage = kit.on('foliage', slot), heart: P3 = [0, 1, 2].map(k => twigs.reduce((s, t) => s + t[k]!, 0) / twigs.length) as unknown as P3, size = look.leafSize ?? 0.5, autumn = look.autumn ?? 0.4;
  let spread = 0.5;
  for (const t of twigs) spread = Math.max(spread, Math.hypot(t[0] - heart[0], t[1] - heart[1], t[2] - heart[2]));
  const rounded = (p: P3): P3 => unit(add(unit([p[0] - heart[0], p[1] - heart[1] + 0.3, p[2] - heart[2]]), [0, 0.35, 0]));
  for (const twig of twigs) {
    const n = Math.floor(look.leaves + foliage.random());
    for (let k = 0; k < n; k++) {
      const p = add(twig, [foliage.random(-0.5, 0.5) * size * 1.7, foliage.random(-0.7, 0.6) * size, foliage.random(-0.5, 0.5) * size * 1.7]), s = size * foliage.random(0.75, 1.3), a = foliage.random(0, 6.28), tip = foliage.random(-0.6, 0.6), gold = Math.min(1, autumn * (0.45 + foliage.random() * 1.1));
      // Le cœur de l'arbre reste dans l'ombre.
      const inside = 1 - 0.55 * Math.exp(-((Math.hypot(p[0] - heart[0], p[1] - heart[1], p[2] - heart[2]) / (spread * 0.55)) ** 2));
      card(foliage, p, [Math.cos(a) * s, tip * s * 0.4, Math.sin(a) * s], [-Math.sin(a) * s * tip, s * 0.85, Math.cos(a) * s * tip], rounded, leaf(foliage.random() < 0.5 + (gold - 0.5) * 0.6 ? 'foliageB' : 'foliageA'), scale([lerp(0.75, 1.55, gold), lerp(0.95, 0.9, gold), lerp(0.7, 0.42, gold)], inside), 0.05, 0.1);
    }
  }
  return twigs;
}

/** Un buisson, ou un morceau de haie : des bouquets posés sur un dôme, des branches nues dessous. */
export function bush(kit: Kit, slot: string, x: number, z: number, height: Height, r: number, tall: number, autumn: number, count = 16): void {
  const foliage = kit.on('foliage', slot), y = height(x, z);
  for (let i = 0; i < count; i++) {
    const a = foliage.random(0, 6.28), up = foliage.random() ** 0.8, out = Math.sqrt(1 - up * up * 0.8) * r * foliage.random(0.55, 1), s = foliage.random(0.42, 0.72) * Math.min(1, r * 0.75), gold = autumn * foliage.random(0.5, 1.4), n = unit([Math.cos(a) * out, up * tall + 0.35, Math.sin(a) * out]);
    const p: P3 = [x + Math.cos(a) * out, y + 0.15 + up * tall, z + Math.sin(a) * out], t = a + 1.57 + foliage.random(-0.6, 0.6), tip = foliage.random(-0.4, 0.4), dark = 0.42 + 0.6 * up;
    card(foliage, p, [Math.cos(t) * s, tip * s * 0.4, Math.sin(t) * s], [-Math.sin(t) * tip * s, s * 0.9, Math.cos(t) * tip * s], n, leaf(gold > 0.55 ? 'foliageB' : 'foliageA'), scale([lerp(0.75, 1.45, gold), lerp(0.92, 0.88, gold), lerp(0.66, 0.44, gold)], dark), 0.03, 0.08);
  }
}

/** Clôture de bois, qui suit le terrain. `gaps` : lisses tombées. */
export function rail(shape: Shape, points: readonly P2[], height: Height, { gaps = 0, tall = 1.45 }: { gaps?: number; tall?: number } = {}): void {
  const on = (x: number, z: number, y: number): P3 => [x, height(x, z) + y, z];
  for (let s = 1; s < points.length; s++) {
    const [x0, z0] = points[s - 1]!, [x1, z1] = points[s]!, n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 2.2));
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = lerp(x0, x1, t), z = lerp(z0, z1, t), h = tall * shape.random(0.9, 1.08), tilt = 0.09 + gaps * 0.25;
      if (i < n || s === points.length - 1) shape.beam(on(x, z, -0.25), add(on(x, z, h), [shape.random(-tilt, tilt), 0, shape.random(-tilt, tilt)]), 0.15, 0.14, { rough: 0.02, tint: shape.random(0.75, 1.1), chamfer: 0, parts: 1 });
      if (i === n) continue;
      const x2 = lerp(x0, x1, (i + 1) / n), z2 = lerp(z0, z1, (i + 1) / n);
      for (const y of [0.36 * tall, 0.76 * tall]) {
        const fallen = shape.random() < gaps, end = fallen ? 0.06 : y + shape.random(-0.07, 0.07);
        shape.beam(on(x, z, y + shape.random(-0.07, 0.07)), on(x2, z2, end), 0.06, 0.13, { rough: 0.02, parts: 1, chamfer: 0, tint: shape.random(0.7, 1.1) });
      }
    }
  }
}

/** Muret de pierres sèches : deux faces bombées, et des pierres posées dessus. Il s'écroule par endroits. */
export function dryWall(kit: Kit, points: readonly P2[], height: Height, tall: number, ruin = 0.3, slot = ''): void {
  const shape = kit.on('wall', slot);
  let run = 0;
  for (let s = 1; s < points.length; s++) {
    const [x0, z0] = points[s - 1]!, [x1, z1] = points[s]!, length = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(length / 1.1)), nx = (z1 - z0) / length, nz = -(x1 - x0) / length;
    const rise = (x: number, z: number) => Math.max(0.12, tall * (1 - ruin * smooth(0.05, 0.6, wobble(x * 0.42, s, z * 0.42)) * 1.5) + wobble(x * 1.9, 1, z * 1.9) * 0.08);
    const spot = (u: number, side: number, v: number): P3 => {
      const x = lerp(x0, x1, u), z = lerp(z0, z1, u), h = rise(x, z), thick = 0.34 - v * 0.09 + wobble(x * 2.7, v * 3 + side, z * 2.7) * 0.06;
      return [x + nx * side * thick, height(x, z) - 0.25 + v * (h + 0.25), z + nz * side * thick];
    };
    for (const side of [1, -1]) shape.patch(n, 2, (u, v) => spot(side > 0 ? u : 1 - u, side, v), (u, v) => [(run + (side > 0 ? u : 1 - u) * length) / 5 + (side > 0 ? 0 : 0.4), v * 0.238 * Math.min(1, tall / 1.15)], (_, v, [x, , z]) => { const moss = Math.max(0, wobble(x * 0.7, 2, z * 0.7)) * 0.3, k = 0.62 + 0.4 * v; return { tint: [k * (1 - moss), k * (1 - moss * 0.35), k * (1 - moss * 1.1)] }; });
    shape.patch(n, 1, (u, v) => spot(u, v ? -1 : 1, 1), (u, v) => [(run + u * length) / 5, 0.05 + v * 0.1], { tint: 0.92 });
    for (let i = 0; i < length * 1.5; i++) {
      const u = shape.random(), x = lerp(x0, x1, u), z = lerp(z0, z1, u), h = rise(x, z), size = shape.random(0.2, 0.42), down = shape.random() < 0.18 + ruin * 0.3, side = shape.random() < 0.5 ? -1 : 1, out = down ? side * shape.random(0.4, 1.05) : shape.random(-0.1, 0.1), px = x + nx * out, pz = z + nz * out, t = shape.random(0.72, 1.05);
      rock(shape, [px, height(px, pz) + (down ? size * 0.2 : h + size * 0.12), pz], [size * 1.35, size * 0.62, size], Math.atan2(-(z1 - z0), x1 - x0) + shape.random(-0.35, 0.35), [t, t, t * 0.94], 0, shape.random(-0.12, 0.12));
    }
    run += length;
  }
}

/** Aller et retour : l'image se répète en miroir, sans raccord. */
const ripple = (t: number) => { const k = ((t % 2) + 2) % 2; return k < 1 ? k : 2 - k; };

/** Une pierre levée ou un rocher : une boule écrasée, bosselée, la mousse dessus. */
export function boulder(kit: Kit, x: number, z: number, height: Height, [w, h, d]: P3, turn = 0, slot = ''): void {
  const shape = kit.on('props', slot), y = height(x, z), c = Math.cos(turn), s = Math.sin(turn), region = prop('stone'), sides = w > 1 ? 10 : 7, rows = w > 1 ? 5 : 3;
  shape.patch(sides, rows, (u, v) => {
    const a = -u * 6.2832, b = v * 1.5708, r = Math.cos(b) * (1 + wobble(Math.cos(a) * 1.4 + x, b * 1.7, Math.sin(a) * 1.4 + z) * 0.3), lx = Math.cos(a) * r * w, lz = Math.sin(a) * r * d;
    return [x + lx * c + lz * s, y - h * 0.18 + Math.sin(b) * h * 1.15 * (1 + wobble(a, 3, x) * 0.05), z - lx * s + lz * c];
  }, (u, v) => within(region, ripple(u * w * 2.6), ripple(v * h * 1.3)), (_, v) => { const moss = smooth(0.45, 0.95, v) * 0.35, k = 0.55 + 0.5 * smooth(0, 0.3, v); return { tint: [k * (1 - moss), k * (1 - moss * 0.3), k * (1 - moss * 1.2)] }; });
}
