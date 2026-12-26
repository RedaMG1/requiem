import { createRng } from '../../src/core/rng';
import { BANDS, PANES, SHEET } from '../../src/map/trim';
import { strands } from './house';
import { blur, cells, clamp, fractal, ridge, step } from './noise';
import { colorImage, dim, fill, hollow, mix, normalImage, type Picture, type Rgb, set, surfaceImage } from './picture';

const SIZE = 1024;
const pick = <T>(list: readonly T[], at: number): T => list[Math.min(list.length - 1, Math.floor(at * list.length))]!;

interface Stone { x0: number; x1: number; y0: number; y1: number; tone: number; hue: number; tiltX: number; tiltY: number; out: number }

/** Quatre mètres de mur : des assises de hauteurs inégales, et parfois deux petites pierres l'une sur l'autre. */
function layStones(seed: number): { rows: number[]; stones: Stone[][] } {
  const rng = createRng(seed), R = (a: number, b: number) => a + (b - a) * rng.next();
  const heights: number[] = [];
  for (let sum = 0; sum < 0.93;) { const h = R(0.045, 0.108); heights.push(h); sum += h; }
  const total = heights.reduce((a, b) => a + b, 0), rows = [0];
  for (const h of heights) rows.push(rows.at(-1)! + h / total);
  const stone = (x0: number, x1: number, y0: number, y1: number): Stone => ({ x0, x1, y0, y1, tone: R(0.7, 1.14), hue: rng.next(), tiltX: R(-1, 1), tiltY: R(-1, 1), out: R(0, 1) });
  const stones = heights.map((_, r) => {
    const y0 = rows[r]!, y1 = rows[r + 1]!, tall = y1 - y0, list: Stone[] = [], shift = rng.next();
    const cuts = [0];
    while (cuts.at(-1)! < 1) cuts.push(cuts.at(-1)! + tall * R(0.95, 2.7));
    const last = cuts.at(-1)!;
    for (let i = 0; i + 1 < cuts.length; i++) {
      const a = cuts[i]! / last + shift, b = cuts[i + 1]! / last + shift;
      if (tall > 0.075 && rng.next() < 0.22) { const m = y0 + tall * R(0.38, 0.62); list.push(stone(a, b, y0, m), stone(a, b, m, y1)); } else list.push(stone(a, b, y0, y1));
    }
    return list;
  });
  return { rows, stones };
}

const ROCKS: readonly Rgb[] = [[0.5, 0.485, 0.465], [0.55, 0.5, 0.43], [0.44, 0.44, 0.45], [0.52, 0.46, 0.41], [0.57, 0.545, 0.5], [0.47, 0.455, 0.42]];

/** Murs de la ville : pierres taillées à la main, joints de chaux, coulures et mousse. */
function paintWall(): Picture {
  const { rows, stones } = layStones(501), wander = fractal(502, 14, 14, 3), wander2 = fractal(503, 14, 14, 3), chip = fractal(504, 60, 60, 3), grit = fractal(505, 180, 180, 2), pit = cells(506, 90), face = fractal(507, 26, 26, 4), chisel = fractal(508, 70, 24, 2), stain = fractal(509, 18, 3, 4), damp = fractal(510, 4, 4, 4), moss = fractal(511, 40, 40, 3);
  return hollow(fill(SIZE, SIZE, (x, y, i, p) => {
    const g = grit(x, y), c = chip(x, y), f = face(x, y), sx = x + (wander(x, y) - 0.5) * 0.017, sy = (y + (wander2(x, y) - 0.5) * 0.014 + 1) % 1;
    let r = 0; while (r < stones.length - 1 && sy >= rows[r + 1]!) r++;
    let best: Stone | null = null, edge = -9, fx = 0, fy = 0;
    for (const s of stones[r]!) {
      if (sy < s.y0 || sy >= s.y1) continue;
      const u = s.x0 + ((((sx - s.x0) % 1) + 1) % 1); if (u >= s.x1) continue;
      const w = (s.x1 - s.x0) / 2, h = (s.y1 - s.y0) / 2, dx = u - s.x0 - w, dy = sy - s.y0 - h, round = 0.012;
      const qx = Math.abs(dx) - w + round, qy = Math.abs(dy) - h + round, d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - round;
      best = s; edge = -d * SIZE; fx = dx / w; fy = dy / h;
    }
    const s = best!, e = edge + (c - 0.5) * 9, joint = step(1.6, 6.5, e), round = step(0, 26, e), [near, , rare] = pit(x + (c - 0.5) * 0.012, y + (g - 0.5) * 0.006), hole = (1 - step(0.02, 0.1 + rare * 0.24, near)) * step(0.62, 0.72, rare) * step(0.42, 0.62, f) * 0.75;
    const wet = step(0.5, 0.78, stain(x, y)) * 0.75 + step(0.56, 0.75, damp(x, y)) * 0.35, green = step(0.5, 0.66, moss(x, y) * 0.5 + damp(x + 0.4, y + 0.2) * 0.5) * (1 - step(4, 26, e)) * 0.85;
    const shade = s.tone * (0.74 + (f - 0.5) * 0.55 + g * 0.3 + (chisel(x + s.hue, y) - 0.5) * 0.2 + round * 0.1) * (1 - hole * 0.4);
    const rock = dim(mix(pick(ROCKS, s.hue), pick(ROCKS, (s.hue * 7.3) % 1), step(0.4, 0.7, f) * 0.5), shade), lime = dim([0.47, 0.435, 0.37], 0.6 + g * 0.42 + (c - 0.5) * 0.4);
    set(p, i, dim(mix(mix(lime, rock, joint), [0.2, 0.225, 0.13], green * (0.55 + g * 0.45)), 1 - wet * 0.3),
      joint * (5.5 + s.out * 4) + round * 4 + (fx * s.tiltX + fy * s.tiltY) * 2.4 * joint + f * 7 + (chisel(x + s.hue, y) - 0.5) * 3 + g * 1.6 - hole * 3 + green * 2,
      0.93 - wet * 0.3 - joint * 0.04 + green * 0.08);
  }), 7, 0.17, 0.62);
}

/** Enduit de chaux entre les colombages : taché, fendu, tombé par plaques sur le torchis. */
function paintPlaster(): Picture {
  const grit = fractal(521, 150, 150, 3), cloud = fractal(522, 5, 5, 5), trowel = fractal(523, 9, 22, 3), flake = fractal(524, 6, 6, 5), rim = fractal(525, 44, 44, 3), drip = fractal(526, 26, 3, 4), crack = cells(527, 5), fine = cells(528, 13), where = fractal(529, 7, 7, 3), bend = fractal(530, 12, 12, 3), soot = fractal(531, 3, 3, 3);
  const straw = strands(SIZE, SIZE, 532, 4200, [12, 46], 1.7);
  return hollow(fill(SIZE, SIZE, (x, y, i, p) => {
    const g = grit(x, y), m = cloud(x, y), t = trowel(x, y), b = (bend(x, y) - 0.5) * 0.09, s = straw[i]!, f = flake(x, y) + (rim(x, y) - 0.5) * 0.11;
    const bare = step(0.668, 0.684, f), lip = step(0.62, 0.668, f) * (1 - bare), [a1, a2] = crack(x + b, y + b * 0.8), [b1, b2] = fine(x - b, y + b);
    const split = Math.max((1 - step(0, 0.02, a2 - a1)) * step(0.44, 0.56, where(x, y)), (1 - step(0, 0.035, b2 - b1)) * step(0.58, 0.68, where(x + 0.5, y)) * 0.8) * (1 - bare);
    const run = step(0.5, 0.8, drip(x, y)) * 0.3, dark = step(0.45, 0.75, soot(x, y)) * 0.25;
    const lime = dim(mix([0.63, 0.56, 0.455], [0.555, 0.515, 0.45], step(0.35, 0.65, m)), (0.86 + (m - 0.5) * 0.5 + (t - 0.5) * 0.24 + (g - 0.5) * 0.18) * (1 - run) * (1 - dark) * (1 - split * 0.6) * (1 - lip * 0.16));
    const mud = mix(dim([0.4, 0.3, 0.205], 0.6 + g * 0.55 + (m - 0.5) * 0.4), [0.6, 0.49, 0.32], s > 0.35 ? s * 0.55 : 0);
    set(p, i, mix(lime, mud, bare), (1 - bare) * 7 + lip * 1.6 + t * 10 + m * 9 + g * (1 + bare * 3) + (bare ? s * 3 : 0) - split * 3.4, 0.94 - run * 0.35);
  }), 7, 0.2, 0.6);
}

/** Ardoises posées une à une : bords cassés, pièces glissées, lichen. */
function paintSlate(): Picture {
  const rows = 16, columns = 13, rng = createRng(541), at = (r: number, c: number) => ((r + rows) % rows) * columns + ((c % columns) + columns) % columns;
  const one = Array.from({ length: rows * columns }, () => ({ tone: 0.62 + rng.next() * 0.55, hue: rng.next(), low: rng.next() < 0.1 ? 0.2 + rng.next() * 0.22 : rng.next() * 0.1, side: (rng.next() - 0.5) * 0.3, tilt: rng.next() - 0.5, thick: 0.6 + rng.next() * 0.8 }));
  const grit = fractal(542, 170, 170, 2), grain = fractal(543, 60, 9, 3), chip = fractal(544, 70, 70, 3), lichen = fractal(545, 48, 48, 4), old = fractal(546, 4, 4, 4), wet = fractal(547, 14, 3, 3);
  const tones: readonly Rgb[] = [[0.3, 0.325, 0.37], [0.27, 0.29, 0.34], [0.33, 0.345, 0.365], [0.29, 0.325, 0.33], [0.345, 0.325, 0.32]];
  return hollow(fill(SIZE, SIZE, (x, y, i, p) => {
    const v = y * rows, r = Math.floor(v), n = chip(x, y), g = grit(x, y);
    /** L'ardoise d'un rang à cet endroit : numéro, distance au bord de côté, place dans sa hauteur. */
    const find = (row: number) => {
      const u = x * columns + (((row % 2) + 2) % 2) * 0.5, c = Math.floor(u), here = one[at(row, c)]!, next = one[at(row, c + 1)]!, fu = u - c, left = here.side, right = 1 + next.side;
      if (fu < left) return { s: one[at(row, c - 1)]!, e: left - fu, k: (fu + 1 - one[at(row, c - 1)]!.side) / (1 + left - one[at(row, c - 1)]!.side) };
      if (fu > right) return { s: next, e: fu - right, k: (fu - right) / (1 - right + 1) };
      return { s: here, e: Math.min(fu - left, right - fu), k: (fu - left) / (right - left) };
    };
    const above = find(r - 1), hang = r + above.s.low - Math.max(0, 0.13 - above.e) * 1.1 + (n - 0.5) * 0.12 + (above.k - 0.5) * above.s.tilt * 0.2;
    const own = v < hang ? above : find(r), down = v < hang ? v - r + 1 : v - r, s = own.s, gap = step(0.012, 0.05, own.e + (n - 0.5) * 0.03), lip = v < hang ? step(0.1, 0, hang - v) : 0, hidden = v < hang ? 0 : 1 - step(0, 0.16, v - hang);
    const spot = step(0.66, 0.73, lichen(x, y) + (old(x, y) - 0.5) * 0.3), shade = s.tone * (0.78 + (grain(x + s.hue, y) - 0.5) * 0.4 + g * 0.26) * (1 - hidden * 0.6) * (0.45 + gap * 0.55) * (1 + lip * 0.25);
    set(p, i, mix(dim(pick(tones, s.hue), shade), dim([0.47, 0.475, 0.4], 0.7 + g * 0.5), spot * 0.55), down * 7 * s.thick + gap * 3 + (own.k - 0.5) * s.tilt * 5 + grain(x + s.hue, y) * 2.2 + g * 0.8 + spot * 1.4, 0.64 - step(0.45, 0.7, wet(x, y)) * 0.2 + spot * 0.25 + (g - 0.5) * 0.1);
  }), 6, 0.2, 0.6);
}

/** Dalles des rues, usées au milieu. L'eau reste dans les creux : elle rend la lumière de la lanterne. */
function paintPaving(): Picture {
  const slabs = cells(561, 9), bend = fractal(562, 16, 16, 3), bend2 = fractal(563, 16, 16, 3), chip = fractal(564, 70, 70, 3), grit = fractal(565, 170, 170, 2), worn = fractal(566, 22, 22, 4), pool = fractal(567, 5, 5, 4), pit = cells(568, 80), crack = cells(569, 7), where = fractal(570, 6, 6, 3), moss = fractal(571, 50, 50, 3);
  return hollow(fill(SIZE, SIZE, (x, y, i, p) => {
    const u = x + (bend(x, y) - 0.5) * 0.034, v = y + (bend2(x, y) - 0.5) * 0.034, [near, second, id] = slabs(u, v), g = grit(x, y), w = worn(x, y), gap = second - near + (chip(x, y) - 0.5) * 0.06;
    const joint = step(0.045, 0.12, gap), round = step(0.05, 0.42, gap), [hole, , rare] = pit(x + (w - 0.5) * 0.012, y + (g - 0.5) * 0.006), dent = (1 - step(0.02, 0.1 + rare * 0.24, hole)) * step(0.66, 0.76, rare) * step(0.44, 0.62, w) * 0.7, [a, b] = crack(x - (bend(x, y) - 0.5) * 0.1, y), split = (1 - step(0, 0.014, b - a)) * step(0.52, 0.62, where(x, y)) * joint;
    const deep = pool(x, y) + (1 - joint) * 0.09 - round * 0.03 + (w - 0.5) * 0.06, wet = step(0.52, 0.62, deep), still = step(0.6, 0.66, deep), tone = 0.72 + id * 0.42;
    const rock = dim(mix([0.475, 0.455, 0.45], pick([[0.44, 0.44, 0.46], [0.52, 0.475, 0.42], [0.47, 0.45, 0.455], [0.41, 0.41, 0.42]] as const, (id * 5.7) % 1), 0.75), tone * (0.74 + (w - 0.5) * 0.5 + g * 0.28 + round * 0.08) * (1 - dent * 0.35) * (1 - split * 0.55));
    const soil = mix(dim([0.27, 0.235, 0.19], 0.6 + g * 0.7), [0.2, 0.235, 0.125], step(0.48, 0.62, moss(x, y)) * 0.75);
    set(p, i, dim(mix(soil, rock, joint), 1 - wet * 0.34), (joint * 6 + round * 3.5 + id * 2.5 * joint + w * 5 + g * 1.4 - dent * 2.5 - split * 3) * (1 - still * 0.86) + still * 5, 0.86 - round * 0.1 - wet * 0.36 - still * 0.26);
  }), 7, 0.18, 0.6);
}

/** La planche des petites matières : une bande par matière, voir `src/map/trim.ts`. */
function paintTrim(): Picture {
  const grain = fractal(581, 12, 190, 3), fibre = fractal(582, 40, 260, 2), wave = fractal(583, 5, 14, 3), tone = fractal(584, 6, 24, 4), adze = fractal(585, 22, 20, 2), crack = fractal(586, 6, 60, 3), where = fractal(587, 7, 14, 2), g = fractal(588, 180, 180, 2), m = fractal(589, 18, 18, 4), folds = fractal(590, 26, 5, 3), blotch = fractal(591, 26, 26, 4);
  const rng = createRng(592), knots = Array.from({ length: 16 }, () => ({ x: rng.next(), y: rng.next() * 0.41, r: 0.007 + rng.next() * 0.011 })), boards = Array.from({ length: 5 }, () => ({ tone: 0.72 + rng.next() * 0.5, shift: rng.next(), cut: rng.next(), lift: rng.next() * 3 }));
  /** Le fil du bois, qui contourne les nœuds. `far` décale d'une planche à l'autre. */
  const wood = (x: number, y: number, far: number) => {
    let pull = 0, core = 0;
    for (const k of knots) { const dx = ((x - k.x + 1.5) % 1) - 0.5, dy = y - k.y; if (Math.abs(dy) > 0.08 || Math.abs(dx) > 0.12) continue; const d = Math.hypot(dx * 0.6, dy) / k.r; pull += Math.sign(dy) * Math.exp(-d * d * 0.2) * k.r * 0.9; core = Math.max(core, 1 - step(0.5, 1.05, d)); }
    const v = y + (wave(x + far, y) - 0.5) * 0.022 + pull, line = grain(x + far, v) * 0.55 + fibre(x + far, v) * 0.45, split = step(0.8, 0.95, ridge(crack(x + far, v), 3)) * step(0.42, 0.6, where(x + far, y));
    return { line, split, core, shade: (0.55 + line * 0.72 + (tone(x + far, y) - 0.5) * 0.55) * (1 - split * 0.7) * (1 - core * 0.5) };
  };
  return hollow(fill(SHEET, SHEET, (x, y, i, p) => {
    const py = y * SHEET, inside = (name: keyof typeof BANDS) => py >= BANDS[name].top && py < BANDS[name].top + BANDS[name].tall, across = (name: keyof typeof BANDS) => (py - BANDS[name].top) / BANDS[name].tall, n = g(x, y);
    if (inside('beam')) {
      const w = wood(x, y, 0), edge = Math.min(across('beam'), 1 - across('beam')), worn = 1 - step(0, 0.1, edge + (n - 0.5) * 0.04);
      set(p, i, dim(mix([0.4, 0.3, 0.205], [0.4, 0.355, 0.3], step(0.42, 0.7, tone(x + 0.4, y))), w.shade * (1 + worn * 0.22)), w.line * 4 + adze(x, y) * 9 - w.split * 7 + w.core * 2 - worn * 5, 0.86 + w.split * 0.1);
    } else if (inside('plank')) {
      const at = across('plank') * 5, k = Math.min(4, Math.floor(at)), f = at - k, b = boards[k]!, w = wood(x, y, b.shift), gap = 1 - step(0.02, 0.055, Math.min(f, 1 - f) + (n - 0.5) * 0.02), end = Math.abs((((x - b.cut) % 0.5) + 0.5) % 0.5 - 0.25), butt = 1 - step(0.0012, 0.0035, end);
      const nail = 1 - step(0.55, 1, Math.hypot((end - 0.012) * SHEET, (Math.abs(f - 0.5) - 0.24) * 51) / 3.4), open = Math.max(gap, butt);
      set(p, i, mix(dim(mix([0.43, 0.325, 0.22], [0.43, 0.385, 0.325], step(0.4, 0.68, tone(x + b.shift, y))), w.shade * b.tone * (1 - open * 0.8)), [0.16, 0.12, 0.1], nail * 0.85), (1 - open) * 7 + b.lift + w.line * 3.4 - w.split * 5 + nail * 2.5 + (0.5 - Math.abs(f - 0.5)) * 3, 0.85 + open * 0.1 - nail * 0.25, nail * 0.5);
    } else if (inside('glass')) {
      const u = x * 16, v = across('glass') * 2, a = u + v, b = u - v, lead = Math.min(Math.abs(a - Math.round(a)), Math.abs(b - Math.round(b))), bar = 1 - step(0.035, 0.075, lead), id = Math.abs(Math.sin(Math.floor(a) * 12.9 + ((Math.floor(b) % 32) + 32) % 32 * 78.2) * 437.58) % 1;
      set(p, i, mix(dim(mix([0.1, 0.13, 0.15], [0.12, 0.145, 0.12], id), 0.6 + id * 0.7 + (m(x, y) - 0.5) * 0.5), [0.2, 0.2, 0.21], bar), bar * 3.5 + id * (u % 1) * 2.2 + m(x, y) * 3, bar ? 0.55 : 0.24 + id * 0.16, bar * 0.6);
    } else if (inside('linen')) {
      const weave = Math.sin(x * SHEET * 1.5708) * Math.sin(py * 1.5708), f = folds(x, y), dirt = step(0.5, 0.75, blotch(x, y));
      set(p, i, dim([0.62, 0.565, 0.47], (0.72 + f * 0.36 + n * 0.14 + weave * 0.04) * (1 - dirt * 0.3)), f * 26 + weave * 0.6 + n, 0.96);
    } else if (inside('sack')) {
      const weave = Math.sin(x * SHEET * 0.7854) * Math.sin(py * 0.7854), f = m(x, y);
      set(p, i, dim([0.47, 0.375, 0.255], 0.62 + weave * 0.16 + n * 0.3 + (f - 0.5) * 0.4), weave * 2.2 + f * 12, 0.97);
    } else if (inside('iron')) {
      const rust = step(0.46, 0.68, blotch(x, y));
      set(p, i, mix(dim([0.29, 0.285, 0.295], 0.65 + n * 0.5), dim([0.31, 0.195, 0.125], 0.6 + n * 0.7), rust * 0.7), m(x, y) * 9 + n * 2 + rust, 0.5 + rust * 0.35, 0.8 - rust * 0.6);
    } else if (inside('stone')) {
      const v = across('stone'), cut = Math.abs(((x * 2 + 0.5) % 1) - 0.5) / 2 * SHEET, joint = 1 - step(1.2, 4.2, cut + (n - 0.5) * 3), block = Math.floor(x * 2 + 0.5) % 2, edge = 1 - step(0, 0.09, Math.min(v, 1 - v) + (m(x, y) - 0.5) * 0.1), dress = Math.sin((x * 1.7 + v * 0.16) * 640 + adze(x, y) * 5), f = m(x, y), chip = step(0.6, 0.72, blotch(x, y)) * edge, soot = step(0.5, 0.78, where(x + 0.3, y));
      set(p, i, dim(mix([0.565, 0.54, 0.49], [0.5, 0.485, 0.47], (block * 0.37) % 1), (0.82 + (f - 0.5) * 0.5 + n * 0.2 + dress * 0.014 + edge * 0.1 + ((block * 0.61) % 1 - 0.5) * 0.18) * (1 - joint * 0.5) * (1 - chip * 0.35) * (1 - soot * 0.28)), (1 - joint) * 4 + f * 6 + dress * 0.24 + n * 1.4 - edge * 3 - chip * 4, 0.9 - soot * 0.12);
    } else set(p, i, dim([0.75, 0.75, 0.75], 0.85 + n * 0.3), n * 1.5, 0.9);
  }), 5, 0.18, 0.55);
}

/** Les fenêtres éclairées, vues de la rue : verres sertis de plomb, rideaux, et une bougie posée quelque part derrière. */
function paintPanes(): Picture {
  const { width, height, columns, rows } = PANES, ripple = fractal(601, 90, 45, 3), smoke = fractal(602, 14, 7, 4), rng = createRng(603);
  const views = Array.from({ length: columns * rows }, (_, i) => ({ cx: 0.25 + rng.next() * 0.5, cy: 0.52 + rng.next() * 0.26, left: [0, 0.34, 0.2, 0, 0.42, 0.16, 0, 0.3][i]!, right: [0, 0.3, 0, 0.26, 0.12, 0.36, 0.4, 0.3][i]!, square: i % 3 === 1, dead: rng.next(), da: 1 + Math.floor(rng.next() * 3), db: Math.floor(rng.next() * 5), sill: i % 2 }));
  return fill(width, height, (x, y, i, p) => {
    const c = Math.min(columns - 1, Math.floor(x * columns)), r = Math.min(rows - 1, Math.floor(y * rows)), u = x * columns - c, v = y * rows - r, view = views[r * columns + c]!, wave = ripple(x, y);
    const a = view.square ? u * 4 : u * 3.5 + v * 4, b = view.square ? v * 6 : u * 3.5 - v * 4 + 8, la = Math.abs(a - Math.round(a)), lb = Math.abs(b - Math.round(b)), lead = 1 - step(0.045, 0.1, Math.min(la, lb)), id = Math.abs(Math.sin(Math.floor(a) * 12.9 + Math.floor(b) * 78.2 + c * 5 + r * 9) * 437.58) % 1;
    // Chaque verre penche un peu à sa façon : la lueur y glisse d'un losange à l'autre.
    const du = u - view.cx + (id - 0.5) * 0.12 + (wave - 0.5) * 0.07, dv = (v - view.cy) * 1.45 + (id * 7.3 % 1 - 0.5) * 0.12, d = Math.hypot(du, dv);
    let light = 0.2 + 0.72 * Math.exp(-d * d * 5.5) + 0.55 * Math.exp(-d * d * 60);
    const fold = (t: number) => 0.62 + 0.2 * Math.sin(t * 52 + v * 3) + 0.1 * Math.sin(t * 23), swag = 0.05 * Math.sin(v * 3.1), hem = 0.012;
    if (view.left && u < view.left + swag) light *= 0.44 * fold(u) * (1 - 0.35 * step(view.left + swag - hem, view.left + swag, u));
    if (view.right && 1 - u < view.right + swag) light *= 0.44 * fold(1 - u) * (1 - 0.35 * step(view.right + swag - hem, view.right + swag, 1 - u));
    // Sur le rebord, dedans : une cruche ou un bougeoir, à contre-jour.
    const o = u - (view.cx > 0.5 ? 0.3 : 0.7), low = 1 - v, jug = view.sill ? Math.abs(o) < 0.075 * (0.7 + 0.5 * Math.sin(clamp(low / 0.24) * Math.PI)) && low < 0.25 : Math.abs(o) < (low < 0.05 ? 0.085 : 0.022) && low < 0.2;
    if (jug) light *= 0.16;
    if (view.dead < 0.45 && Math.floor(a) === view.da && Math.floor(b) === view.db + (view.square ? 0 : 5)) light *= 0.12; // un carreau remplacé par du bois
    light *= (0.8 + id * 0.34) * (0.86 + (smoke(x, y) - 0.5) * 0.7 + (wave - 0.5) * 0.25) * (1 - lead * 0.86);
    const k = clamp(light) ** 0.62; // l'image est lue avec la courbe de l'écran
    set(p, i, [k, k * (0.9 + 0.1 * light), k * (0.78 + 0.22 * light)], 0, 1);
  });
}

/**
 * Pose la couleur comme au pinceau : chaque point se rapproche de `amount` de la teinte autour de lui.
 * Les blocs et les joints se lisent toujours, sans le grain d'une photo. C'est le rendu demandé par Reda le 26/12/2026.
 */
function wash(p: Picture, radius: number, amount: number, within?: (y: number) => readonly [number, number]): Picture {
  const { width, height } = p;
  for (const layer of [p.red, p.green, p.blue]) {
    // La moyenne se fait sur la lumière, pas sur les chiffres de l'image : les joints noirs ne salissent pas la pierre.
    const light = layer.map(v => v ** 2.2);
    let around: Float32Array = light;
    if (within) {
      around = new Float32Array(light.length);
      for (let y = 0; y < height;) { const [from, to] = within(y); let sum = 0; for (let i = from * width; i < to * width; i++) sum += light[i]!; around.fill(sum / ((to - from) * width), from * width, to * width); y = to; }
    } else around = blur(light, width, height, radius);
    for (let i = 0; i < layer.length; i++) layer[i] = (light[i]! + (around[i]! - light[i]!) * amount) ** (1 / 2.2);
  }
  return p;
}
/** Sur la planche, chaque bande garde sa propre teinte. */
const bandAt = (y: number): readonly [number, number] => { const { top, tall } = Object.values(BANDS).find(b => y >= b.top && y < b.top + b.tall)!; return [top, top + tall]; };

/** Les images de la ville. Le relief et la rugosité se contentent de la moitié des points. */
export function paintTown(): Record<string, string> {
  const all = { wall: wash(paintWall(), 22, 0.55), plaster: wash(paintPlaster(), 22, 0.5), slate: wash(paintSlate(), 22, 0.55), paving: wash(paintPaving(), 22, 0.55), trim: wash(paintTrim(), 0, 0.4, bandAt) };
  const depth: Record<keyof typeof all, number> = { wall: 0.62, plaster: 0.5, slate: 0.6, paving: 0.55, trim: 0.5 };
  return Object.fromEntries([
    ...(Object.keys(all) as (keyof typeof all)[]).flatMap(name => [
      [`town-${name}-color`, colorImage(all[name])],
      [`town-${name}-normal`, normalImage(all[name], 2, depth[name])],
      [`town-${name}-surface`, surfaceImage(all[name], 2)],
    ]),
    ['town-panes-color', colorImage(paintPanes())],
  ]);
}
