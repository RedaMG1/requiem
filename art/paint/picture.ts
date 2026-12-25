import { blur, clamp } from './noise';

/** Image de travail : couleur, relief et réaction à la lumière de chaque point, entre 0 et 1. */
export interface Picture {
  readonly width: number;
  readonly height: number;
  readonly red: Float32Array;
  readonly green: Float32Array;
  readonly blue: Float32Array;
  /** Hauteur, en points de l'image. */
  readonly lift: Float32Array;
  readonly metal: Float32Array;
  readonly rough: Float32Array;
  /** Lumière qui arrive dans les creux : 1 en plein jour. */
  readonly open: Float32Array;
  /** Découpe : absente, l'image est pleine. */
  alpha?: Float32Array;
}

export function createPicture(width: number, height: number): Picture {
  const layer = (value = 0) => new Float32Array(width * height).fill(value);
  return { width, height, red: layer(), green: layer(), blue: layer(), lift: layer(), metal: layer(), rough: layer(0.8), open: layer(1) };
}

export type Rgb = readonly [number, number, number];
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const dim = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];

/** Peint un point : couleur, hauteur, rugosité, métal. */
export function set(p: Picture, i: number, [r, g, b]: Rgb, lift: number, rough: number, metal = 0): void {
  p.red[i] = clamp(r);
  p.green[i] = clamp(g);
  p.blue[i] = clamp(b);
  p.lift[i] = lift;
  p.rough[i] = clamp(rough, 0.05);
  p.metal[i] = metal;
}

/** Peint toute une image, point par point. `x` et `y` vont de 0 à 1. */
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

type Rgba = [number, number, number, number?];

/** Réduit de `shrink` en faisant la moyenne, puis donne une image PNG. */
function toImage({ width, height }: Picture, shrink: number, read: (index: number) => Rgba, alpha?: Float32Array): string {
  const w = width / shrink, h = height / shrink;
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width: w, height: h });
  const ctx = canvas.getContext('2d')!;
  const data = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sum = [0, 0, 0];
      for (let j = 0; j < shrink; j++) for (let i = 0; i < shrink; i++) {
        const value = read((y * shrink + j) * width + x * shrink + i);
        for (let k = 0; k < 3; k++) sum[k]! += value[k]!;
      }
      const at = (y * w + x) * 4;
      for (let k = 0; k < 3; k++) data.data[at + k] = clamp(sum[k]! / shrink ** 2) * 255 + 0.5;
      data.data[at + 3] = (alpha?.[y * shrink * width + x * shrink] ?? 1) * 255;
    }
  }
  ctx.putImageData(data, 0, 0);
  return canvas.toDataURL('image/png');
}

export const colorImage = (p: Picture, shrink = 1) => toImage(p, shrink, i => [p.red[i]!, p.green[i]!, p.blue[i]!], p.alpha);

/** Rouge : creux. Vert : rugosité. Bleu : métal. C'est l'ordre du format glTF. */
export const surfaceImage = (p: Picture, shrink = 1) => toImage(p, shrink, i => [p.open[i]!, p.rough[i]!, p.metal[i]!]);

/** Pente du relief, en couleurs. `strength` 1 : une marche d'un point sur un point fait 45 degrés. */
export function normalImage(p: Picture, shrink = 1, strength = 1): string {
  const { width, height, lift } = p;
  const at = (x: number, y: number) => lift[((y + height) % height) * width + ((x + width) % width)]!;
  return toImage(p, shrink, i => {
    const x = i % width, y = Math.floor(i / width);
    const dx = (at(x - 1, y) - at(x + 1, y)) * 0.5 * strength;
    const dy = (at(x, y - 1) - at(x, y + 1)) * 0.5 * strength;
    const length = Math.hypot(dx, dy, 1);
    // Le vert monte vers le haut de l'image, comme les coordonnées de texture du jeu.
    return [(dx / length + 1) / 2, (-dy / length + 1) / 2, (1 / length + 1) / 2];
  });
}
