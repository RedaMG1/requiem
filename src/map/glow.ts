import { Constants } from '@babylonjs/core/Engines/constants';
import { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import type { InternalTexture } from '@babylonjs/core/Materials/Textures/internalTexture';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import type { Scene } from '@babylonjs/core/scene';
import { SHEET_BRIGHT, SHEET_TALL } from '../scene/film';

/**
 * La chaleur des fenêtres. Une vraie lampe derrière chaque vitre coûterait bien trop cher : leur lumière est peinte une fois
 * dans une petite image du lieu vu du ciel, et chaque pierre, chaque personnage la lit d'un seul coup.
 */
export interface Pane { readonly x: number; readonly y: number; readonly z: number; /** Vers où elle donne. */ readonly nx: number; readonly nz: number; readonly area: number }

/** Le morceau de monde couvert, en mètres, et la finesse de l'image. */
export interface Region { readonly x: number; readonly z: number; readonly metres: number; readonly pixels: number }
export const TOWN: Region = { x: -82, z: -114, metres: 166, pixels: 512 };
/** Force des fenêtres de la ville. */
export const PANES = 3.6;
/** Jusqu'où une fenêtre éclaire, en mètres. */
const REACH = 8.5;

/** Additionne la lumière des fenêtres dans l'image, et sait en retirer une. */
export function createGlowSheet(region = TOWN) {
  const N = region.pixels, step = region.metres / N, light = new Float32Array(N * N), east = new Float32Array(N * N), south = new Float32Array(N * N), high = new Float32Array(N * N), pixels = new Uint8Array(N * N * 4);
  const code = (i: number) => {
    const l = light[i]!, o = i * 4; if (l < 1e-4) { pixels[o] = 0; pixels[o + 1] = pixels[o + 2] = 128; return; }
    pixels[o] = Math.min(255, Math.sqrt(l / SHEET_BRIGHT) * 255); pixels[o + 1] = 128 + east[i]! / l * 127; pixels[o + 2] = 128 + south[i]! / l * 127; pixels[o + 3] = Math.min(255, high[i]! / l / SHEET_TALL * 255);
  };
  const add = ({ x, y, z, nx, nz, area }: Pane, on = true) => {
    const u = (x - region.x) / step, v = (z - region.z) / step, r = REACH / step;
    for (let j = Math.max(0, Math.floor(v - r)); j <= Math.min(N - 1, v + r); j++) for (let i = Math.max(0, Math.floor(u - r)); i <= Math.min(N - 1, u + r); i++) {
      const dx = (i + 0.5 - u) * step, dz = (j + 0.5 - v) * step, d2 = dx * dx + dz * dz; if (d2 > REACH * REACH) continue;
      // Rien derrière le mur ; autour de la vitre, la façade en prend un peu.
      const out = dx * nx + dz * nz, side = Math.min(1, Math.max(0, (out + 0.45) / 0.9)); if (!side) continue;
      const edge = 1 - d2 / (REACH * REACH), power = (on ? area : -area) * side * edge * edge / (1 + d2 / 3.2), d = Math.sqrt(d2) + 0.6, k = j * N + i;
      light[k]! += power; east[k]! -= power * dx / d; south[k]! -= power * dz / d; high[k]! += power * y;
      code(k);
    }
  };
  return { add, pixels, light };
}

/** L'image du lieu, tenue à jour quand une veilleuse rallume des fenêtres. */
export function createWarmth(scene: Scene, panes: readonly Pane[], region = TOWN) {
  const sheet = createGlowSheet(region); for (const pane of panes) sheet.add(pane);
  const texture = new RawTexture(sheet.pixels, region.pixels, region.pixels, Constants.TEXTUREFORMAT_RGBA, scene, false, false, Constants.TEXTURE_BILINEAR_SAMPLINGMODE);
  texture.wrapU = texture.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE;
  return { texture, change(pane: Pane, on: boolean): void { sheet.add(pane, on); }, refresh(): void { texture.update(sheet.pixels); } };
}
/** La même image, lue par une autre scène du même moteur. */
export function lendGlow(scene: Scene, image: InternalTexture): BaseTexture { image.incrementReferences(); return new BaseTexture(scene, image); }
