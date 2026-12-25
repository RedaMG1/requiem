import { LEAF_NAMES, type Leaf, PROP_NAMES, type Prop } from '../../src/prologue/house/atlas';
import { createRng } from '../../src/core/rng';
import { blur, cells, clamp, fractal, ridge, step } from './noise';
import { colorImage, createPicture, normalImage, type Picture, surfaceImage } from './picture';

export type Rgb = readonly [number, number, number];
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const dim = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];

export function set(p: Picture, i: number, [r, g, b]: Rgb, lift: number, rough: number, metal = 0): void {
  p.red[i] = clamp(r);
  p.green[i] = clamp(g);
  p.blue[i] = clamp(b);
  p.lift[i] = lift;
  p.rough[i] = clamp(rough, 0.05);
  p.metal[i] = metal;
}

export function fill(width: number, height: number, point: (x: number, y: number, i: number, p: Picture) => void): Picture {
  const p = createPicture(width, height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) point((x + 0.5) / width, (y + 0.5) / height, y * width + x, p);
  return p;
}

/** Les creux reçoivent moins de lumière : on compare chaque point à la hauteur moyenne autour de lui. */
export function hollow(p: Picture, radius: number, strength: number, dirt = 0.5): Picture {
  const around = blur(p.lift, p.width, p.height, radius);
  for (let i = 0; i < p.lift.length; i++) {
    const low = clamp((around[i]! - p.lift[i]!) * strength);
    p.open[i] = 1 - low * 0.85;
    const k = 1 - low * dirt;
    p.red[i]! *= k;
    p.green[i]! *= k;
    p.blue[i]! *= k;
  }
  return p;
}

/** Brins courts semés dans toutes les directions : paille dans la terre, éclats de bois. Donne une hauteur de 0 à 1. */
function strands(width: number, height: number, seed: number, count: number, length: readonly [number, number], thick: number, lean?: number): Float32Array {
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width, height });
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!, rng = createRng(seed);
  ctx.fillRect(0, 0, width, height);
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const x = rng.next() * width, y = rng.next() * height, a = lean === undefined ? rng.next() * Math.PI : lean + (rng.next() - 0.5) * 0.5, l = length[0] + rng.next() * (length[1] - length[0]), shade = Math.round(90 + rng.next() * 165);
    ctx.strokeStyle = `rgb(${shade},${shade},${shade})`;
    ctx.lineWidth = thick * (0.6 + rng.next() * 0.8);
    const bend = (rng.next() - 0.5) * l * 0.25;
    for (const dx of [-width, 0, width]) for (const dy of [-height, 0, height]) {
      if (x + dx < -l || x + dx > width + l || y + dy < -l || y + dy > height + l) continue;
      ctx.beginPath();
      ctx.moveTo(x + dx, y + dy);
      ctx.quadraticCurveTo(x + dx + Math.cos(a) * l * 0.5 - Math.sin(a) * bend, y + dy + Math.sin(a) * l * 0.5 + Math.cos(a) * bend, x + dx + Math.cos(a) * l, y + dy + Math.sin(a) * l);
      ctx.stroke();
    }
  }
  const { data } = ctx.getImageData(0, 0, width, height);
  return Float32Array.from({ length: width * height }, (_, i) => data[i * 4]! / 255);
}

/** Un mur entier, de bas en haut : moellons jusqu'au quart, torchis chaulé au-dessus, qui s'écaille. */
function paintWall(): Picture {
  const size = 1024, stones = cells(301, 11, 4), warp = fractal(302, 9, 9, 3), warp2 = fractal(303, 9, 9, 3), grit = fractal(304, 90, 90, 3), mottled = fractal(305, 6, 6, 5), soft = fractal(306, 12, 12, 3), stain = fractal(307, 22, 3, 4), flake = fractal(308, 7, 7, 5), crack = cells(309, 6), trowel = fractal(311, 7, 18, 3);
  const straw = strands(size, size, 312, 5200, [9, 34], 1.5);
  return hollow(fill(size, size, (x, y, i, p) => {
    const h = (1 - y) * 5, bend = (warp(x, y) - 0.5) * 0.1, bend2 = (warp2(x, y) - 0.5) * 0.1, g = grit(x, y), m = mottled(x, y);
    const edge = 1.25;
    if (h < edge) {
      const sx = x + bend, sy = y * 4 + bend2 * 1.5, [near, second, id] = stones(sx, sy), joint = step(0.05, 0.19, second - near);
      const face = 0.72 + id * 0.42 + (g - 0.5) * 0.5 + (m - 0.5) * 0.3;
      const rock = dim(mix([0.5, 0.47, 0.43], [0.56, 0.47, 0.36], (id * 3.7) % 1), face), mortar = dim([0.52, 0.45, 0.35], 0.72 + g * 0.45);
      set(p, i, mix(mortar, rock, joint), joint * 7 * (0.7 + id * 0.5) - near * 4.5 * joint + g * 2.6, 0.9 - joint * 0.08 + (g - 0.5) * 0.12);
      return;
    }
    const bare = step(0.645, 0.69, flake(x, y) + 0.09 * (1 - step(0, 0.5, h - edge)) + (g - 0.5) * 0.09), [a, b] = crack(x + bend * 0.8, y + bend2 * 0.8), split = (1 - step(0, 0.018, b - a)) * step(0.45, 0.62, soft(x + 0.3, y)) * (1 - bare);
    const s = straw[i]!, drip = step(0.52, 0.85, stain(x, y)) * 0.2, t = trowel(x, y);
    const lime = dim([0.8, 0.715, 0.585], (0.83 + (m - 0.5) * 0.34 + (t - 0.5) * 0.16 + (g - 0.5) * 0.14) * (1 - drip) * (1 - split * 0.55));
    const mud = mix(dim([0.52, 0.385, 0.255], 0.72 + g * 0.5 + (m - 0.5) * 0.3), [0.73, 0.6, 0.38], s > 0.3 ? s * 0.62 : 0);
    set(p, i, mix(lime, mud, bare), t * 9 + g * (1.1 + bare * 2.2) + (1 - bare) * 3.4 - split * 2 + (bare ? s * 2.2 : s * 0.35), 0.93 - (1 - bare) * 0.05);
  }), 9, 0.22, 0.6);
}

/** Bois de charpente : le fil court dans la longueur, noueux, fendu, marqué à l'herminette. */
function paintWood(): Picture {
  const width = 1024, height = 512, rng = createRng(320), wave = fractal(321, 5, 4, 3), fine = fractal(322, 9, 150, 3), fibre = fractal(323, 26, 230, 2), tone = fractal(324, 4, 5, 4), chop = fractal(325, 14, 7, 2), cracks = fractal(326, 5, 26, 3), where = fractal(327, 6, 6, 2);
  const knots = Array.from({ length: 9 }, () => ({ x: rng.next(), y: rng.next(), r: 0.014 + rng.next() * 0.02 }));
  return hollow(fill(width, height, (x, y, i, p) => {
    let pull = 0, core = 0;
    for (const k of knots) {
      const dx = ((x - k.x + 1.5) % 1) - 0.5, dy = ((y - k.y + 1.5) % 1) - 0.5, d = Math.hypot(dx * 0.55, dy * 0.5) / k.r;
      pull += (Math.sign(dy) * Math.exp(-d * d * 0.16) * k.r * 2.2) / (1 + Math.abs(dy) * 30);
      core = Math.max(core, 1 - step(0.55, 1.15, d + (fine(x * 0.2 + d, y) - 0.5) * 0.3));
    }
    const v = y + (wave(x, y) - 0.5) * 0.06 + pull, ring = ridge((((v * 21) % 1) + 1) % 1, 1.4), grain = fine(x, v) * 0.55 + fibre(x, v) * 0.45;
    const split = step(0.84, 0.95, ridge(cracks(x, v), 3)) * step(0.4, 0.6, where(x, y)), shade = 0.62 + grain * 0.5 + ring * 0.12 + (tone(x, y) - 0.5) * 0.5;
    const c = mix([0.42, 0.305, 0.2], [0.47, 0.4, 0.32], step(0.4, 0.75, tone(x + 0.4, y)));
    set(p, i, dim(c, shade * (1 - split * 0.72) * (1 - core * 0.5)), grain * 3.2 + ring * 0.9 + chop(x, y) * 7 - split * 6 + core * 1.5, 0.84 - ring * 0.06 + split * 0.1);
  }), 5, 0.2, 0.55);
}

/** Chaume : des milliers de brins couchés dans la pente, posés en rangs, noircis par la pluie. */
function paintThatch(): Picture {
  const size = 1024, rows = 6, wave = fractal(331, 10, 4, 3), lay = strands(size, size, 332, 26000, [40, 130], 2.1, Math.PI / 2), over = strands(size, size, 333, 7000, [30, 90], 2.4, Math.PI / 2), tuft = fractal(334, 44, 10, 3), age = fractal(335, 5, 5, 5), fine = fractal(336, 260, 24, 2);
  return hollow(fill(size, size, (x, y, i, p) => {
    const v = y * rows + (wave(x, y) - 0.5) * 0.7 + (tuft(x, y) - 0.5) * 0.4, down = ((v % 1) + 1) % 1, s = lay[i]! * 0.62 + over[i]! * 0.5, f = fine(x, y);
    const lip = step(0.72, 0.98, down), under = 1 - step(0.0, 0.14, down), old = age(x, y), shade = (0.52 + s * 0.5 + (f - 0.5) * 0.35) * (1 - under * 0.5) * (0.92 + lip * 0.16);
    set(p, i, dim(mix([0.6, 0.485, 0.31], [0.45, 0.405, 0.335], step(0.36, 0.66, old)), shade), s * 6 + down * 7 + tuft(x, y) * 7 + f * 1.4, 0.95);
  }), 7, 0.16, 0.6);
}

/** Terre battue, cailloux, brindilles. La teinte d'herbe vient des points du terrain. */
function paintGround(): Picture {
  const size = 1024, lumps = fractal(341, 9, 9, 5), grit = fractal(342, 120, 120, 3), pebbles = cells(343, 34), big = cells(344, 13), sparse = fractal(345, 5, 5, 3), twigs = strands(size, size, 346, 6500, [8, 34], 1.6), crumbs = fractal(347, 44, 44, 3);
  return hollow(fill(size, size, (x, y, i, p) => {
    const g = grit(x, y), l = lumps(x, y), c = crumbs(x, y), [near, , id] = pebbles(x + (c - 0.5) * 0.014, y + (g - 0.5) * 0.008), [far] = big(x + (c - 0.5) * 0.02, y), reach = 0.1 + id * 0.16, stone = (1 - step(reach, reach + 0.07, near)) * step(0.5, 0.6, sparse(x, y) + (id - 0.75) * 0.4), slab = (1 - step(0.13, 0.19, far)) * step(0.55, 0.6, sparse(x + 0.5, y)), twig = twigs[i]! * step(0.42, 0.6, sparse(x, y + 0.4));
    const soil = dim(mix([0.51, 0.435, 0.335], [0.43, 0.375, 0.295], l), 0.62 + g * 0.42 + c * 0.34), rock = dim([0.54, 0.5, 0.44], 0.62 + id * 0.25 + g * 0.3);
    const base = mix(soil, rock, Math.max(stone, slab));
    set(p, i, mix(base, [0.66, 0.54, 0.36], twig * 0.6), l * 16 + c * 6 + g * 2 + stone * (1 - near * 4) * 7 + slab * 5 + twig * 2.4, 0.95 - Math.max(stone, slab) * 0.12);
  }), 8, 0.14, 0.55);
}

/** Dalles de la pièce : inégales, polies au milieu, la terre dans les joints. */
function paintFloor(): Picture {
  const size = 1024, slabs = cells(351, 6), warp = fractal(352, 10, 10, 3), warp2 = fractal(353, 10, 10, 3), grit = fractal(354, 110, 110, 3), worn = fractal(355, 6, 6, 4), chips = fractal(358, 30, 30, 3), straw = strands(size, size, 359, 900, [10, 40], 1.8), spots = fractal(360, 5, 5, 3);
  return hollow(fill(size, size, (x, y, i, p) => {
    const u = x + (warp(x, y) - 0.5) * 0.05, v = y + (warp2(x, y) - 0.5) * 0.05, [near, second, id] = slabs(u, v), joint = step(0.035, 0.105, second - near + (chips(x, y) - 0.5) * 0.05), g = grit(x, y), w = worn(x, y);
    const rock = dim(mix([0.5, 0.46, 0.41], [0.545, 0.47, 0.375], (id * 5.3) % 1), 0.62 + id * 0.24 + g * 0.26 + (w - 0.5) * 0.4), dirt = dim([0.34, 0.275, 0.205], 0.7 + g * 0.5), s = straw[i]! * step(0.5, 0.62, spots(x, y));
    set(p, i, mix(mix(dirt, rock, joint), [0.68, 0.56, 0.36], s * 0.8), joint * 7 + id * 3 * joint - near * 1.5 + w * 7 + g * 1.7 + chips(x, y) * 2.4 + s * 2, 0.93 - joint * (0.14 + step(0.45, 0.7, w) * 0.2));
  }), 8, 0.2, 0.55);
}

/** Les seize petites matières. Chaque case est peinte pour elle-même ; on ne la répète pas. */
function paintProps(): Picture {
  const size = 1024, cell = size / 4, g = fractal(361, 90, 90, 3), m = fractal(362, 14, 14, 4), wide = fractal(363, 9, 9, 3), pit = cells(364, 60), blotch = fractal(365, 22, 22, 4);
  const recipe: Record<Prop, (u: number, v: number, x: number, y: number) => readonly [Rgb, number, number, number?]> = {
    wax: (_, __, x, y) => { const run = ridge(blotch(x, y * 0.25), 2); return [dim([0.87, 0.77, 0.58], 0.86 + (m(x, y) - 0.5) * 0.24 + run * 0.08), run * 5 + m(x, y) * 4, 0.42 + g(x, y) * 0.2]; },
    linen: (u, v, x, y) => { const warp = Math.sin(u * 400) * Math.sin(v * 400); return [dim([0.76, 0.71, 0.61], 0.82 + (m(x, y) - 0.5) * 0.3 + warp * 0.05), warp * 1.1 + wide(x, y) * 12 + g(x, y), 0.94]; },
    blanket: (u, v, x, y) => {
      // Carreaux de laine cousus dans de vieux habits : le rouge de la petite, le vert de la mère, le bleu du frère.
      const i = Math.floor(u * 6), j = Math.floor(v * 7), fu = (u * 6) % 1, fv = (v * 7) % 1, seam = Math.min(fu, 1 - fu, fv, 1 - fv), pick = Math.abs(Math.floor(Math.sin(i * 12.9 + j * 78.2) * 43758)) % 5;
      const cloth: Rgb = ([[0.42, 0.15, 0.12], [0.5, 0.43, 0.33], [0.2, 0.27, 0.22], [0.24, 0.27, 0.34], [0.46, 0.33, 0.2]] as const)[pick]!, knit = Math.sin(u * 330) * Math.sin(v * 330), stitch = seam < 0.07 ? 1 : 0;
      return [dim(cloth, (0.74 + g(x, y) * 0.36 + (m(x, y) - 0.5) * 0.35 + knit * 0.08) * (1 - stitch * 0.35)), knit * 1.5 + step(0, 0.16, seam) * 5 + wide(x, y) * 6, 0.97];
    },
    crust: (_, v, x, y) => { const burnt = step(0.35, 0.75, m(x, y)), flour = step(0.58, 0.72, blotch(x, y)), cut = ridge((v * 3.2) % 1, 9); return [mix(mix([0.62, 0.38, 0.17], [0.36, 0.19, 0.08], burnt), [0.86, 0.77, 0.6], clamp(flour * 0.55 + cut * 0.5)), blotch(x, y) * 7 + cut * 5 + g(x, y) * 2, 0.86]; },
    pottery: (_, v, x, y) => { const glaze = step(0.35, 0.42, v + (blotch(x, y) - 0.5) * 0.3); return [dim(mix([0.55, 0.33, 0.21], [0.45, 0.36, 0.23], glaze), 0.76 + g(x, y) * 0.26 + (m(x, y) - 0.5) * 0.3), Math.sin(v * 95) * 0.7 + m(x, y) * 3, 0.86 - glaze * 0.42]; },
    iron: (_, __, x, y) => { const rust = step(0.48, 0.66, blotch(x, y)); return [mix(dim([0.27, 0.26, 0.26], 0.7 + g(x, y) * 0.5), dim([0.34, 0.2, 0.12], 0.7 + g(x, y) * 0.5), rust * 0.75), m(x, y) * 6 + g(x, y) * 2 + rust, 0.52 + rust * 0.34, 0.85 - rust * 0.6]; },
    wicker: (u, v, x, y) => { const row = v * 13, k = Math.sin(u * 82 + (Math.floor(row) % 2) * Math.PI), round = Math.sin((row % 1) * Math.PI); return [dim([0.52, 0.38, 0.22], 0.4 + round * 0.5 + k * 0.14 + g(x, y) * 0.2), round * 6 + k * 4, 0.85]; },
    crumb: (_, __, x, y) => { const [near] = pit(x, y), hole = 1 - step(0.12, 0.4, near); return [dim([0.8, 0.68, 0.49], 0.84 + g(x, y) * 0.24 - hole * 0.16), -hole * 3 + g(x, y) * 2, 0.95]; },
    rings: (u, v, x, y) => { const r = Math.hypot(u - 0.5, v - 0.5) * (1 + (wide(x, y) - 0.5) * 0.2), ring = ridge((r * 22) % 1, 2); return [dim([0.6, 0.44, 0.28], (0.78 + ring * 0.2 + g(x, y) * 0.2) * (r > 0.44 ? 0.45 : 1)), ring * 2 + g(x, y) * 2, 0.9]; },
    wool: (u, v, x, y) => { const knit = Math.sin(u * 300) * Math.sin(v * 300); return [dim([0.46, 0.17, 0.13], 0.7 + g(x, y) * 0.4 + knit * 0.08), knit * 1.5 + wide(x, y) * 8, 0.96]; },
    apple: (u, v, x, y) => { const sun = clamp(0.5 + Math.sin(u * 6.28) * 0.5 + (m(x, y) - 0.5) * 0.9); return [mix([0.5, 0.43, 0.17], [0.46, 0.13, 0.08], sun * step(0, 0.6, v + 0.2)), m(x, y) * 2, 0.42]; },
    stone: (_, __, x, y) => { const lichen = step(0.56, 0.68, blotch(x, y)), [near] = pit(x * 0.4, y * 0.4); return [mix(dim([0.5, 0.48, 0.45], 0.7 + g(x, y) * 0.42 + (m(x, y) - 0.5) * 0.45), [0.55, 0.53, 0.38], lichen * 0.45), m(x, y) * 12 + g(x, y) * 3 - near * 3 + lichen, 0.93]; },
    coal: (_, __, x, y) => { const [near] = pit(x * 0.5, y * 0.5), ash = step(0.42, 0.66, blotch(x, y)); return [mix([0.075, 0.068, 0.065], [0.42, 0.395, 0.37], ash * 0.8), near * 9 + g(x, y) * 3, 0.97]; },
    herbs: (_, __, x, y) => [dim([0.34, 0.35, 0.2], 0.5 + g(x, y) * 0.9), g(x, y) * 7, 0.95],
    rope: (u, v, x, y) => { const twist = Math.sin((u * 30 + v * 12) * 6.28); return [dim([0.55, 0.45, 0.3], 0.7 + twist * 0.2 + g(x, y) * 0.2), twist * 4, 0.95]; },
    soil: (_, __, x, y) => { const [near] = pit(x * 0.5, y * 0.5), clod = 1 - step(0.2, 0.75, near); return [dim(mix([0.32, 0.265, 0.205], [0.23, 0.19, 0.15], m(x, y)), 0.55 + g(x, y) * 0.5 + clod * 0.35), clod * 9 + blotch(x, y) * 12 + g(x, y) * 3, 0.98]; },
  };
  return hollow(fill(size, size, (x, y, i, p) => {
    const column = Math.min(3, Math.floor(x * 4)), row = Math.min(3, Math.floor(y * 4)), [c, lift, rough, metal = 0] = recipe[PROP_NAMES[row * 4 + column]!]((x * size - column * cell) / cell, 1 - (y * size - row * cell) / cell, x, y);
    set(p, i, c, lift, rough, metal);
  }), 5, 0.14, 0.4);
}

/** Herbe, feuilles et linge, découpés dans la transparence. */
function paintFoliage(): Picture {
  const width = 1024, height = 512, cell = 256, canvas = document.createElement('canvas');
  Object.assign(canvas, { width, height });
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!, rng = createRng(371), R = (a: number, b: number) => a + (b - a) * rng.next();
  const rgb = (c: Rgb, k = 1, alpha = 1) => `rgba(${c.map(v => Math.round(clamp(v * k) * 255)).join(',')},${alpha})`;
  const blade = (x: number, base: number, tall: number, lean: number, wide: number, tone: string) => {
    ctx.fillStyle = tone;
    ctx.beginPath();
    ctx.moveTo(x - wide, base);
    ctx.quadraticCurveTo(x - wide * 0.6 + lean * 0.25, base - tall * 0.6, x + lean, base - tall);
    ctx.quadraticCurveTo(x + wide * 0.9 + lean * 0.35, base - tall * 0.55, x + wide, base);
    ctx.fill();
  };
  const leaf = (x: number, y: number, long: number, a: number, tone: Rgb) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    const shade = ctx.createLinearGradient(0, -long * 0.3, 0, long * 0.3);
    shade.addColorStop(0, rgb(tone, 1.18));
    shade.addColorStop(0.49, rgb(tone, 0.98));
    shade.addColorStop(0.51, rgb(tone, 0.74));
    shade.addColorStop(1, rgb(tone, 0.86));
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(long * 0.25, -long * 0.42, long * 0.75, -long * 0.34, long, 0);
    ctx.bezierCurveTo(long * 0.75, long * 0.34, long * 0.25, long * 0.42, 0, 0);
    ctx.fill();
    ctx.strokeStyle = rgb(tone, 1.35, 0.6);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-long * 0.12, 0);
    ctx.lineTo(long * 0.92, 0);
    ctx.stroke();
    ctx.restore();
  };
  const greens: readonly Rgb[] = [[0.47, 0.49, 0.24], [0.56, 0.53, 0.27], [0.41, 0.45, 0.22], [0.7, 0.59, 0.34], [0.64, 0.52, 0.29]];
  const pick = () => greens[Math.floor(R(0, greens.length))]!;
  const draw: Record<Leaf, () => void> = {
    grassTall: () => { for (let i = 0; i < 74; i++) blade(R(10, 246), 256, R(70, 236), R(-46, 46), R(2.2, 4.6), rgb(pick(), R(0.65, 1.1))); },
    grassShort: () => { for (let i = 0; i < 90; i++) blade(R(8, 248), 256, R(40, 215), R(-54, 54), R(2.6, 5.2), rgb(pick(), R(0.6, 1.08))); },
    weeds: () => { for (let i = 0; i < 17; i++) { const x = R(50, 206), h = R(130, 236), lean = R(-34, 34), tone: Rgb = [0.52, 0.42, 0.25]; blade(x, 256, h, lean, 2, rgb(tone, R(0.7, 1))); for (let k = 0; k < 10; k++) { const t = 1 - k * 0.035; ctx.fillStyle = rgb([0.62, 0.5, 0.31], R(0.7, 1.15)); ctx.beginPath(); ctx.ellipse(x + lean * t ** 1.6 + R(-4, 4), 256 - h * t + 4, 2.6, 5.5, R(-0.6, 0.6), 0, 7); ctx.fill(); } } },
    fern: () => { for (let i = 0; i < 15; i++) { const a = R(-2.75, -0.4), l = R(70, 170); for (let k = 2; k < 12; k++) { const t = k / 12, x = 128 + Math.cos(a) * l * t, y = 250 + Math.sin(a) * l * t * (1.15 - t * 0.3); for (const s of [-1, 1]) leaf(x, y, 23 * (1.15 - t), a + s * 1.05, [0.36, 0.4, 0.2]); } } },
    foliageA: () => bunch(0),
    foliageB: () => bunch(1),
    sheet: () => cloth([0.8, 0.765, 0.68]),
    dress: () => cloth([0.5, 0.2, 0.15]),
  };
  function bunch(kind: number): void {
    for (let i = 0; i < 5; i++) { const a = R(0, 6.28), l = R(60, 105); ctx.strokeStyle = rgb([0.24, 0.17, 0.12]); ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(128 + Math.cos(a) * l, 128 + Math.sin(a) * l); ctx.stroke(); }
    const tones: readonly Rgb[] = kind ? [[0.44, 0.44, 0.18], [0.56, 0.45, 0.17], [0.36, 0.4, 0.17], [0.6, 0.36, 0.13]] : [[0.38, 0.42, 0.18], [0.43, 0.45, 0.19], [0.32, 0.37, 0.16], [0.52, 0.45, 0.19]];
    for (let i = 0; i < 56; i++) { const a = R(0, 6.28), r = Math.sqrt(rng.next()) * 98; leaf(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, R(24, 38) * (r > 84 ? 0.8 : 1), R(0, 6.28), dim(tones[Math.floor(R(0, 4))]!, 0.62 + (i / 56) * 0.5)); }
  }
  function cloth(tone: Rgb): void {
    ctx.fillStyle = rgb(tone);
    ctx.fillRect(0, 0, 256, 256);
    if (tone[0] > 0.6) { for (let i = 0; i < 5; i++) { ctx.fillStyle = rgb([0.62, 0.55, 0.42], 1, 0.16); ctx.beginPath(); ctx.ellipse(R(20, 236), R(60, 240), R(8, 30), R(6, 22), R(0, 3), 0, 7); ctx.fill(); } return; }
    // La robe : un corsage, deux manches rentrées, une jupe qui s'évase.
    ctx.globalCompositeOperation = 'destination-in';
    ctx.beginPath();
    for (const [i, [x, y]] of ([[88, 0], [168, 0], [172, 80], [246, 256], [10, 256], [84, 80]] as const).entries()) if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = rgb(tone, 0.6);
    ctx.fillRect(82, 78, 92, 7);
    ctx.fillStyle = rgb(tone, 0.8);
    ctx.fillRect(150, 140, 46, 50);
  }
  LEAF_NAMES.forEach((name, index) => {
    ctx.save();
    ctx.translate((index % 4) * cell, Math.floor(index / 4) * cell);
    ctx.beginPath();
    ctx.rect(2, 2, cell - 4, cell - 4);
    ctx.clip();
    draw[name]();
    ctx.restore();
  });
  const { data } = ctx.getImageData(0, 0, width, height), g = fractal(372, 160, 80, 3), folds = fractal(373, 30, 5, 3);
  const cut = new Float32Array(width * height), p = fill(width, height, (x, y, i, picture) => {
    const alpha = data[i * 4 + 3]! / 255, cloth = y > 0.5 && x > 0.5, k = cloth ? 0.97 + g(x, y) * 0.06 : 0.86 + g(x, y) * 0.28, weave = cloth ? Math.sin(x * 2600) * Math.sin(y * 1300) * 0.04 : 0;
    set(picture, i, alpha > 0.02 ? dim([data[i * 4]! / 255, data[i * 4 + 1]! / 255, data[i * 4 + 2]! / 255], k + weave) : [0.36, 0.34, 0.18], cloth ? folds(x, y) * 9 + weave * 20 : (data[i * 4 + 1]! / 255) * 5, cloth ? 0.95 : 0.78);
    cut[i] = alpha;
  });
  p.alpha = cut;
  return p;
}

/** Les images de la maison. Le relief et la rugosité se contentent de la moitié des points. */
export function paintHouse(): Record<string, string> {
  const all = { wall: paintWall(), wood: paintWood(), thatch: paintThatch(), ground: paintGround(), floor: paintFloor(), props: paintProps(), foliage: paintFoliage() };
  const depth: Record<keyof typeof all, number> = { wall: 0.55, wood: 0.5, thatch: 0.55, ground: 0.5, floor: 0.5, props: 0.45, foliage: 0.4 };
  return Object.fromEntries((Object.keys(all) as (keyof typeof all)[]).flatMap(name => [
    [`house-${name}-color`, colorImage(all[name])],
    [`house-${name}-normal`, normalImage(all[name], 2, depth[name])],
    [`house-${name}-surface`, surfaceImage(all[name], 4)],
  ]));
}
