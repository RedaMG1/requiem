import { clamp } from './noise';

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
