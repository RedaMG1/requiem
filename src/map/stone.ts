// @ts-nocheck
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { createRng } from '../core/rng';

const SIZE = 512;

/** Bruit qui se répète, de 0 à 1. */
function noise(seed, cells) {
  const rng = createRng(seed);
  const v = Float32Array.from({ length: cells * cells }, () => rng.next());
  const s = t => t * t * (3 - 2 * t);
  return (x, y) => {
    const u = (x / SIZE) * cells, w = (y / SIZE) * cells, i = Math.floor(u), j = Math.floor(w), a = s(u - i), b = s(w - j);
    const at = (p, q) => v[(((q % cells) + cells) % cells) * cells + (((p % cells) + cells) % cells)];
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
}

/** Fabrique couleur et relief à partir d'une hauteur et d'une teinte. */
function bake(scene, name, sample, bump) {
  const height = new Float32Array(SIZE * SIZE), color = new Uint8Array(SIZE * SIZE * 4), normal = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const { h, c } = sample(x, y), i = y * SIZE + x;
    height[i] = h;
    color.set([c[0] * 255, c[1] * 255, c[2] * 255, 255].map(n => Math.max(0, Math.min(255, n))), i * 4);
  }
  const at = (x, y) => height[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)];
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const dx = (at(x - 1, y) - at(x + 1, y)) * bump, dy = (at(x, y - 1) - at(x, y + 1)) * bump, l = Math.hypot(dx, dy, 1);
    normal.set([(dx / l * 0.5 + 0.5) * 255, (dy / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255, 255], (y * SIZE + x) * 4);
  }
  const make = (data, gamma) => {
    const t = RawTexture.CreateRGBATexture(data, SIZE, SIZE, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
    t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
    t.gammaSpace = gamma;
    t.anisotropicFilteringLevel = 8;
    return t;
  };
  const material = new PBRMaterial(name, scene);
  material.albedoTexture = make(color, true);
  material.bumpTexture = make(normal, false);
  material.metallic = 0;
  material.maxSimultaneousLights = 6;
  return material;
}

/** Murs : assises de pierres inégales, joints creusés. */
export function wallMaterial(scene) {
  const rng = createRng(5), rows = 9, soft = noise(1, 40), grit = noise(8, 170), fine = (x, y) => soft(x, y) * 0.5 + grit(x, y) * 0.5, wide = noise(2, 6);
  const cuts = Array.from({ length: rows }, () => { const n = 4 + Math.floor(rng.next() * 3), a = Array.from({ length: n }, (_, i) => (i + (rng.next() - 0.5) * 0.5) / n); return a.map(v => ((v + 1) % 1)).sort((p, q) => p - q); });
  const tone = Array.from({ length: rows * 8 }, () => 0.75 + rng.next() * 0.5);
  const m = bake(scene, 'wall', (x, y) => {
    const row = Math.floor((y / SIZE) * rows), fy = ((y / SIZE) * rows) % 1, u = x / SIZE, list = cuts[row];
    let k = list.findLastIndex(v => v <= u); if (k < 0) k = list.length - 1;
    const left = list[k], right = list[(k + 1) % list.length] + (k === list.length - 1 ? 1 : 0), uu = u < left ? u + 1 : u;
    const edge = Math.min((uu - left) * SIZE, (right - uu) * SIZE, fy * SIZE / rows, (1 - fy) * SIZE / rows) + (fine(x, y) - 0.5) * 4;
    const joint = Math.min(1, Math.max(0, (edge - 1.5) / 5)), g = fine(x, y) * 0.6 + wide(x, y) * 0.4;
    const t = tone[row * 8 + k] * (0.7 + 0.5 * g) * (0.42 + 0.58 * joint);
    return { h: joint * 0.8 + g * 0.45, c: [0.5 * t, 0.47 * t, 0.47 * t] };
  }, 2.6);
  m.roughness = 0.93;
  return m;
}

/** Sol : dalles irrégulières, polies par les pas, mouillées par endroits. */
export function pavingMaterial(scene, name, base, cells = 9, rough = 0.62) {
  const rng = createRng(cells * 13), points = Array.from({ length: cells * cells }, () => [rng.next(), rng.next(), 0.72 + rng.next() * 0.5]), soft = noise(3, 40), grit = noise(9, 170), fine = (x, y) => soft(x, y) * 0.45 + grit(x, y) * 0.55, wide = noise(4, 5);
  const m = bake(scene, name, (x, y) => {
    const u = (x / SIZE) * cells, v = (y / SIZE) * cells, i = Math.floor(u), j = Math.floor(v);
    let d1 = 9, d2 = 9, tone = 1;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const p = points[(((j + b) % cells + cells) % cells) * cells + ((i + a) % cells + cells) % cells];
      const d = Math.hypot(i + a + 0.15 + p[0] * 0.7 - u, j + b + 0.15 + p[1] * 0.7 - v);
      if (d < d1) { d2 = d1; d1 = d; tone = p[2]; } else if (d < d2) d2 = d;
    }
    const joint = Math.min(1, Math.max(0, (d2 - d1 - 0.025) / 0.1)), g = fine(x, y) * 0.55 + wide(x, y) * 0.45, t = tone * (0.7 + 0.5 * g) * (0.46 + 0.54 * joint);
    return { h: joint * 0.7 + g * 0.3, c: base.map(n => n * t) };
  }, 2.2);
  m.roughness = rough;
  return m;
}

/** Enduit usé, taché par la pluie. */
export function plasterMaterial(scene) {
  const grit = noise(21, 170), soft = noise(22, 14), drip = noise(23, 40);
  const m = bake(scene, 'plaster', (x, y) => { const g = grit(x, y), s = soft(x, y), t = 0.62 + 0.42 * s + 0.16 * (g - 0.5) - 0.22 * Math.max(0, drip(x, y * 0.12) - 0.55); return { h: g * 0.35 + s * 0.9, c: [0.4 * t, 0.355 * t, 0.31 * t] }; }, 1.6);
  m.roughness = 0.95;
  return m;
}
/** Ardoises en rangs décalés. */
export function slateMaterial(scene) {
  const rng = createRng(6), rows = 12, cols = 10, tone = Array.from({ length: rows * cols }, () => 0.65 + rng.next() * 0.6), grit = noise(24, 170);
  const m = bake(scene, 'slate', (x, y) => { const v = y / SIZE * rows, r = Math.floor(v), u = x / SIZE * cols + (r % 2) * 0.5, c = Math.floor(u) % cols, fu = u % 1, fv = v % 1, gap = Math.min(fu, 1 - fu) * 9, t = tone[r * cols + c] * (0.8 + 0.4 * grit(x, y)) * Math.min(1, 0.45 + gap); return { h: fv * 0.8 + Math.min(1, gap) * 0.35, c: [0.15 * t, 0.165 * t, 0.21 * t] }; }, 2.4);
  m.roughness = 0.5;
  return m;
}

export function plainMaterial(scene, name, color, rough = 0.9, metal = 0, emissive) {
  const m = new PBRMaterial(name, scene);
  m.albedoColor = new Color3(...color);
  m.roughness = rough;
  m.metallic = metal;
  m.maxSimultaneousLights = 6;
  if (emissive) m.emissiveColor = new Color3(...emissive);
  return m;
}

/** La même matière dans une autre scène du même moteur : les images restent uniques sur la carte graphique. */
export function lend(source, scene) {
  const m = new PBRMaterial(source.name, scene);
  m.albedoColor = source.albedoColor.clone(); m.roughness = source.roughness; m.metallic = source.metallic; m.maxSimultaneousLights = source.maxSimultaneousLights;
  for (const slot of ['albedoTexture', 'bumpTexture']) {
    const from = source[slot]; if (!from) continue;
    const image = from.getInternalTexture(); image.incrementReferences();
    const t = new BaseTexture(scene, image); t.wrapU = from.wrapU; t.wrapV = from.wrapV; t.gammaSpace = from.gammaSpace; t.anisotropicFilteringLevel = from.anisotropicFilteringLevel; t.coordinatesIndex = 0;
    m[slot] = t;
  }
  return m;
}
