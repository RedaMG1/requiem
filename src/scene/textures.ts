import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { Scene } from '@babylonjs/core/scene';
import { readFile } from '../files';

/** Une matière peinte par `scripts/textures.mjs` : couleur, pente du relief, et façon de briller. */
export interface Skin {
  color: Texture;
  slope: Texture;
  /** Rouge : creux. Vert : rugosité. Bleu : métal. */
  surface: Texture;
}

/** Une seule image de `public/textures`. `seen` : une couleur, et non une mesure. */
export async function loadImage(scene: Scene, name: string, seen = false): Promise<Texture> {
  const bytes = await readFile(`textures/${name}.webp`);
  return new Promise((done, failed) => {
    const texture: Texture = new Texture(`data:${name}`, scene, {
      buffer: bytes, mimeType: 'image/webp', samplingMode: Texture.TRILINEAR_SAMPLINGMODE,
      onLoad: () => done(texture), onError: message => failed(new Error(message ?? name)),
    });
    // Seules les couleurs suivent la courbe de l'écran. Le reste, ce sont des mesures.
    texture.gammaSpace = seen;
    texture.anisotropicFilteringLevel = 4;
  });
}

export async function loadSkin(scene: Scene, name: string): Promise<Skin> {
  const [color, slope, surface] = await Promise.all([loadImage(scene, `${name}-color`, true), loadImage(scene, `${name}-normal`), loadImage(scene, `${name}-surface`)]);
  return { color, slope, surface };
}

/** Trame de tissu, vue de près. Elle se répète `scale` fois sur l'image du costume. */
export async function loadWeave(scene: Scene, scale: number): Promise<Texture> {
  const weave = await loadImage(scene, 'weave');
  weave.uScale = weave.vScale = scale;
  return weave;
}

/** Donne une peau à une matière. Sa rugosité et son métal deviennent des multiplicateurs. */
export function wear(material: PBRMaterial, { color, slope, surface }: Skin, relief = 1): void {
  material.albedoTexture = color;
  material.bumpTexture = slope;
  slope.level = relief;
  material.metallicTexture = surface;
  Object.assign(material, { useRoughnessFromMetallicTextureAlpha: false, useRoughnessFromMetallicTextureGreen: true, useMetallnessFromMetallicTextureBlue: true, useAmbientOcclusionFromMetallicTextureRed: true });
}
