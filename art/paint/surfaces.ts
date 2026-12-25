import { cells, clamp, fractal, noise, ridge, step } from './noise';
import { createPicture, type Picture } from './picture';

const SIZE = 512;

/** Remplit une image carrée qui se répète. */
function fill(size: number, point: (x: number, y: number, i: number, picture: Picture) => void): Picture {
  const picture = createPicture(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) point(x / size, y / size, y * size + x, picture);
  return picture;
}

/** Rayures : de courts traits droits, dans quelques directions. */
function scratches(size: number, seed: number, count: number): Float32Array {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillRect(0, 0, size, size);
  let state = seed;
  const next = () => ((state = (state * 16807) % 2147483647) / 2147483647);
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const x = next() * size, y = next() * size, angle = next() * 0.9 + (next() < 0.3 ? 1.6 : 0.2), length = 10 + next() ** 2 * 150;
    ctx.globalAlpha = 0.12 + next() ** 2 * 0.7;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 0.5 + next() ** 4 * 1.1;
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      ctx.beginPath();
      ctx.moveTo(x + dx, y + dy);
      ctx.quadraticCurveTo(x + dx + Math.cos(angle) * length * 0.5 + next() * 3, y + dy + Math.sin(angle) * length * 0.5, x + dx + Math.cos(angle) * length, y + dy + Math.sin(angle) * length);
      ctx.stroke();
    }
  }
  const { data } = ctx.getImageData(0, 0, size, size);
  return Float32Array.from({ length: size * size }, (_, i) => data[i * 4]! / 255);
}

/** Acier forgé, porté longtemps : bosses du marteau, rayures, et la rouille dans les creux. */
export function paintIron(): Picture {
  const hammer = cells(11, 9), dents = fractal(12, 5, 5, 3), stain = fractal(13, 7, 7, 5), pits = fractal(14, 60, 60, 2), smear = fractal(15, 4, 26, 3);
  const lines = scratches(SIZE, 4242, 150);
  return fill(SIZE, (x, y, i, p) => {
    const [near] = hammer(x, y);
    const rust = step(0.62, 0.8, stain(x, y) * 0.8 + pits(x, y) * 0.26);
    const line = lines[i]!;
    p.lift[i] = near * near * 2.4 + dents(x, y) * 9 - line * 0.8 + rust * (pits(x, y) - 0.2) * 2.4;
    const shade = 0.8 + smear(x, y) * 0.2 + line * 0.16 - rust * 0.42;
    p.red[i] = shade * (1 + rust * 0.02);
    p.green[i] = shade * (1 - rust * 0.34);
    p.blue[i] = shade * (1 - rust * 0.55);
    p.metal[i] = clamp(1 - rust * 0.72);
    p.rough[i] = clamp(0.26 + smear(x, y) * 0.24 + stain(x, y) * 0.14 - line * 0.1 + rust * 0.42, 0.18, 1);
    p.open[i] = clamp(1 - rust * 0.25);
  });
}

/** Porcelaine cirée : lisse, à peine ondulée, avec quelques veines fines et la suie des cierges. */
export function paintWax(): Picture {
  const crackle = cells(21, 5), wave = fractal(23, 5, 5, 3), soot = fractal(24, 5, 5, 5), where = fractal(27, 4, 4, 2), pores = noise(28, 128, 128);
  const bend = fractal(25, 10, 10, 3), bend2 = fractal(26, 10, 10, 3);
  return fill(SIZE, (x, y, i, p) => {
    const [a, b] = crackle(x + (bend(x, y) - 0.5) * 0.16, y + (bend2(x, y) - 0.5) * 0.16);
    // Une veine s'efface par endroits : un vernis ne craque jamais partout.
    const crack = (1 - step(0, 0.022, b - a)) * step(0.46, 0.62, where(x, y));
    const smoke = step(0.45, 0.8, soot(x, y));
    p.lift[i] = wave(x, y) * 12 - crack * 0.9 + pores(x, y) * 0.35;
    const shade = (0.86 + wave(x, y) * 0.16) * (1 - crack * 0.4) * (1 - smoke * 0.1);
    p.red[i] = shade;
    p.green[i] = shade * (1 - crack * 0.12 - smoke * 0.03);
    p.blue[i] = shade * (1 - crack * 0.22 - smoke * 0.07);
    p.rough[i] = clamp(0.36 + soot(x, y) * 0.26 + crack * 0.3 + pores(x, y) * 0.06, 0.2, 1);
    p.open[i] = 1 - crack * 0.4;
  });
}

/** Trame du tissu, vue de près : une serge, un fil sur deux en biais. */
export function paintWeave(): Picture {
  const size = 256, threads = 32;
  const uneven = fractal(31, 32, 32, 2), fuzz = fractal(32, 90, 90, 2);
  return fill(size, (x, y, i, p) => {
    const u = x * threads, v = y * threads;
    const over = (Math.floor(u) + Math.floor(v) * 3) % 4 < 2;
    const round = (t: number) => Math.sin((t % 1) * Math.PI) ** 0.7;
    p.lift[i] = (over ? round(u) : round(v) * 0.8) * 2.2 * (0.7 + uneven(x, y) * 0.6) + ridge(fuzz(x, y), 2) * 0.8;
    p.red[i] = clamp(0.5 + (p.lift[i]! - 1.7) * 0.09);
    p.rough[i] = 0.5;
  });
}
