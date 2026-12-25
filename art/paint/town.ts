import { createRng } from '../../src/core/rng';
import { dim, fill, hollow, mix, type Rgb, set } from './house';
import { cells, clamp, fractal, step } from './noise';
import { colorImage, normalImage, type Picture, surfaceImage } from './picture';

/** Pierre de taille : des assises droites de hauteurs inégales, des blocs jamais pareils, les arêtes mangées par la pluie. */
function paintAshlar(): Picture {
  const size = 1024, rng = createRng(401), warp = fractal(402, 8, 8, 3), warp2 = fractal(403, 8, 8, 3), grit = fractal(404, 110, 110, 3), wide = fractal(405, 5, 5, 4), chips = fractal(406, 34, 34, 3), drip = fractal(407, 26, 3, 4), pits = cells(408, 46), veins = fractal(409, 18, 60, 3);
  const heights = [0.13, 0.115, 0.14, 0.105, 0.135, 0.12, 0.13, 0.125], edges = heights.reduce<number[]>((a, h) => [...a, a.at(-1)! + h], [0]);
  const rows = heights.map(() => { const n = 4 + Math.floor(rng.next() * 2), shift = rng.next(); return Array.from({ length: n }, (_, i) => ((i + shift + (rng.next() - 0.5) * 0.42) / n + 1) % 1).sort((a, b) => a - b); });
  const tone = Array.from({ length: 64 }, () => rng.next()), slant = Array.from({ length: 64 }, () => (rng.next() - 0.5) * 2);
  return hollow(fill(size, size, (x, y, i, p) => {
    const u = (x + (warp(x, y) - 0.5) * 0.016 + 1) % 1, v = (y + (warp2(x, y) - 0.5) * 0.016 + 1) % 1;
    let r = edges.findIndex(e => e > v) - 1; if (r < 0) r = heights.length - 1;
    const list = rows[r]!; let k = list.findLastIndex(c => c <= u); if (k < 0) k = list.length - 1;
    const left = list[k]!, right = list[(k + 1) % list.length]! + (k === list.length - 1 ? 1 : 0), a = u < left ? u + 1 : u, id = tone[(r * 7 + k) % 64]!, g = grit(x, y);
    const gap = Math.min(a - left, right - a, v - edges[r]!, edges[r + 1]! - v) + (chips(x, y) - 0.5) * 0.009, joint = step(0.0012, 0.0085, gap), round = step(0.002, 0.024, gap);
    const [near] = pits(x, y), hole = (1 - step(0.04, 0.05 + 0.2 * chips(x, y), near)) * step(0.56, 0.74, wide(x + 0.3, y)) * 0.6, run = step(0.5, 0.85, drip(x, y));
    const warm: Rgb = [0.53, 0.485, 0.415], cold: Rgb = [0.485, 0.462, 0.42], rock = dim(mix(warm, cold, step(0.25, 0.75, (id * 3.3) % 1)), (0.8 + id * 0.19 + (g - 0.5) * 0.3 + (wide(x, y) - 0.5) * 0.42 + (veins(x, y) - 0.5) * 0.12) * (1 - run * 0.2) * (1 - hole * 0.35));
    set(p, i, mix(dim([0.4, 0.36, 0.3], 0.62 + g * 0.5), rock, joint), joint * 3.4 + round * 4.6 + slant[(r * 5 + k) % 64]! * (a - left) * 14 * joint + g * 2 + chips(x, y) * 2.6 + wide(x, y) * 5 - hole * 3, 0.93 - joint * 0.06 + run * 0.02);
  }), 7, 0.18, 0.6);
}

/** Petites tuiles plates, posées à la main : aucune n'est d'aplomb, la mousse prend dans les creux. */
function paintTile(): Picture {
  const size = 1024, rows = 14, columns = 12, rng = createRng(421), jut = Array.from({ length: rows * columns }, () => [rng.next(), rng.next(), rng.next(), rng.next()] as const), grit = fractal(422, 120, 120, 3), wide = fractal(423, 4, 4, 5), mossy = fractal(424, 7, 7, 5), edge = fractal(425, 60, 60, 2);
  return hollow(fill(size, size, (x, y, i, p) => {
    const v = y * rows, at = (row: number) => { const r = ((row % rows) + rows) % rows, u = x * columns + (r % 2) * 0.5, c = Math.floor(u) % columns; return { r, u: u % 1, j: jut[r * columns + c]! }; };
    // Chaque tuile descend un peu plus ou un peu moins que sa voisine, et recouvre celle d'en dessous.
    let row = Math.floor(v), t = at(row), down = v - row;
    const lip = 0.1 * (at(row - 1).j[0] - 0.35) + (edge(x, y) - 0.5) * 0.05 + (at(row - 1).u - 0.5) * (at(row - 1).j[1] - 0.5) * 0.16;
    if (down < lip) { row--; t = at(row); down += 1; }
    const side = Math.min(t.u, 1 - t.u) + (edge(x, y) - 0.5) * 0.03, gap = step(0.012, 0.05, side), under = 1 - step(lip, lip + 0.16, v - Math.floor(v)), over = down > 1 ? 1 : 0, g = grit(x, y), [, , hue, shade] = t.j;
    const clay = mix([0.4, 0.235, 0.165], [0.27, 0.225, 0.2], step(0.2, 0.8, hue)), old = mix(clay, [0.36, 0.33, 0.29], step(0.4, 0.75, wide(x, y)) * 0.55), moss = step(0.54, 0.72, mossy(x, y) + (1 - gap) * 0.1 + (over ? 0 : under) * 0.08);
    const c = dim(mix(old, [0.27, 0.28, 0.14], moss * 0.5), (0.68 + shade * 0.4 + (g - 0.5) * 0.4) * (0.35 + 0.65 * gap) * (1 - (over ? 0 : under) * 0.45));
    set(p, i, c, down * 9 + gap * 4 + shade * 2.4 + (t.u - 0.5) * (t.j[1] - 0.5) * 7 + g * 1.8 + moss * (2 + g * 3), clamp(0.86 + moss * 0.1 - shade * 0.06));
  }), 8, 0.17, 0.6);
}

/** Les images de la ville : les murs de la cathédrale et des remparts, et les toits. */
export function paintTown(): Record<string, string> {
  const all = { ashlar: paintAshlar(), tile: paintTile() };
  return Object.fromEntries((Object.keys(all) as (keyof typeof all)[]).flatMap(name => [
    [`town-${name}-color`, colorImage(all[name])],
    [`town-${name}-normal`, normalImage(all[name], 2, 0.5)],
    [`town-${name}-surface`, surfaceImage(all[name], 4)],
  ]));
}
