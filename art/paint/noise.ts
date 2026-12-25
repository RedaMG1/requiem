import { createRng } from '../../src/core/rng';

/** Bruit doux entre 0 et 1, qui se répète tous les `columns` × `rows` : aucune couture. */
export type Noise = (x: number, y: number) => number;

const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const wrap = (n: number, size: number) => ((n % size) + size) % size;

/** `x` et `y` vont de 0 à 1 sur toute l'image. */
export function noise(seed: number, columns: number, rows: number): Noise {
  const rng = createRng(seed);
  const values = Float32Array.from({ length: columns * rows }, () => rng.next());
  const at = (i: number, j: number) => values[wrap(j, rows) * columns + wrap(i, columns)]!;
  return (x, y) => {
    const u = x * columns, v = y * rows;
    const i = Math.floor(u), j = Math.floor(v), a = smooth(u - i), b = smooth(v - j);
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
}

/** Plusieurs tailles de bruit superposées, moyenne 0,5. */
export function fractal(seed: number, columns: number, rows: number, octaves = 4): Noise {
  const layers = Array.from({ length: octaves }, (_, i) => noise(seed + i * 101, columns * 2 ** i, rows * 2 ** i));
  const total = 2 - 2 ** (1 - octaves);
  return (x, y) => layers.reduce((sum, layer, i) => sum + layer(x, y) * 0.5 ** i, 0) / total;
}

/** Crêtes fines là où le bruit passe par son milieu : plis, rayures, veines. */
export const ridge = (value: number, sharpness = 1) => (1 - Math.abs(value * 2 - 1)) ** sharpness;

/** Distances au premier et au deuxième point les plus proches, et numéro du premier entre 0 et 1. Sert aux craquelures et aux pierres. */
export function cells(seed: number, size: number, rows = size): (x: number, y: number) => [near: number, second: number, id: number] {
  const rng = createRng(seed);
  const points = Float32Array.from({ length: size * rows * 2 }, () => rng.next());
  return (x, y) => {
    const u = x * size, v = y * rows;
    const i = Math.floor(u), j = Math.floor(v);
    let near = 9, second = 9, id = 0;
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        const k = (wrap(j + dj, rows) * size + wrap(i + di, size)) * 2;
        const d = Math.hypot(i + di + points[k]! - u, j + dj + points[k + 1]! - v);
        if (d < near) [near, second, id] = [d, near, (points[k]! * 7.13) % 1];
        else if (d < second) second = d;
      }
    }
    return [near, second, id];
  };
}

export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
/** 0 avant `from`, 1 après `to`, en douceur. */
export const step = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** Flou carré, en deux passes, qui se répète aux bords. */
export function blur(source: Float32Array, width: number, height: number, radius: number): Float32Array {
  const pass = (from: Float32Array, columns: number, rows: number, stepX: number, stepY: number) => {
    const out = new Float32Array(from.length);
    for (let y = 0; y < rows; y++) {
      let sum = 0;
      const at = (x: number) => from[y * stepY + wrap(x, columns) * stepX]!;
      for (let x = -radius; x <= radius; x++) sum += at(x);
      for (let x = 0; x < columns; x++) {
        out[y * stepY + x * stepX] = sum / (radius * 2 + 1);
        sum += at(x + radius + 1) - at(x - radius);
      }
    }
    return out;
  };
  return pass(pass(source, width, height, 1, width), height, width, width, 1);
}
