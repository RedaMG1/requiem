// @ts-nocheck
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { paint } from '../scene/film';
import { loadImage, loadSkin, wear } from '../scene/textures';

/** Les matières de la ville, peintes par `node scripts/textures.mjs town`. La terre et les feuillages sont ceux du prologue. */
const SKINS = { wall: 'town-wall', plaster: 'town-plaster', slate: 'town-slate', paving: 'town-paving', trim: 'town-trim', earth: 'house-ground', leaf: 'house-foliage' };
/** Force du relief, matière par matière. */
const RELIEF = { wall: 0.7, plaster: 0.55, slate: 0.65, paving: 0.6, trim: 0.6, earth: 0.55, leaf: 0.6 };

/** Une seule matière de la ville, pour un lieu qui n'a pas besoin des autres. */
export async function loadStone(scene, name) {
  const skin = await loadSkin(scene, SKINS[name]), m = plainMaterial(scene, name, [1, 1, 1], 1, 1);
  // Peu de finesse en biais : au loin, le sol se fond comme sur un décor peint, et il coûte moins cher.
  for (const t of Object.values(skin)) { t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE; t.anisotropicFilteringLevel = 3; }
  wear(m, skin, RELIEF[name]);
  if (name !== 'leaf') paint(m);
  return m;
}

export async function loadTown(scene) {
  const names = Object.keys(SKINS), [panes, ...stones] = await Promise.all([loadImage(scene, 'town-panes-color', true), ...names.map(name => loadStone(scene, name))]);
  const town = Object.fromEntries(names.map((name, i) => [name, stones[i]]));
  // Les feuillages sont découpés, et prennent la même lumière des deux côtés.
  town.leaf.albedoTexture.hasAlpha = true; Object.assign(town.leaf, { transparencyMode: PBRMaterial.PBRMATERIAL_ALPHATEST, useAlphaFromAlbedoTexture: true, alphaCutOff: 0.42, backFaceCulling: false, twoSidedLighting: false, albedoColor: new Color3(0.8, 0.92, 0.6) });
  town.far = lend(town.wall, scene); town.far.name = 'far-wall';
  // Les fenêtres : la lueur vient de l'image, la chaleur de la couleur.
  town.glow = plainMaterial(scene, 'window', [0, 0, 0], 1, 0, [4.4, 2.05, 0.66]); town.glow.emissiveTexture = panes;
  // `wakers` : de quoi rallumer les fenêtres, un par décor bâti avec ces matières.
  return { matter: town, wakers: [] };
}

export function plainMaterial(scene, name, color, rough = 0.9, metal = 0, emissive?: readonly number[]) {
  const m = new PBRMaterial(name, scene);
  m.albedoColor = new Color3(...color);
  m.roughness = rough;
  m.metallic = metal;
  m.maxSimultaneousLights = 6;
  if (emissive) m.emissiveColor = new Color3(...emissive);
  return m;
}

const SHARED = ['roughness', 'metallic', 'maxSimultaneousLights', 'useRoughnessFromMetallicTextureAlpha', 'useRoughnessFromMetallicTextureGreen', 'useMetallnessFromMetallicTextureBlue', 'useAmbientOcclusionFromMetallicTextureRed', 'transparencyMode', 'useAlphaFromAlbedoTexture', 'alphaCutOff', 'backFaceCulling', 'twoSidedLighting'];
/** La même matière dans une autre scène du même moteur : les images restent uniques sur la carte graphique. */
export function lend(source, scene) {
  const m = new PBRMaterial(source.name, scene);
  m.albedoColor = source.albedoColor.clone(); m.emissiveColor = source.emissiveColor.clone();
  for (const key of SHARED) m[key] = source[key];
  for (const slot of ['albedoTexture', 'bumpTexture', 'metallicTexture', 'emissiveTexture']) {
    const from = source[slot]; if (!from) continue;
    const image = from.getInternalTexture(); image.incrementReferences();
    const t = new BaseTexture(scene, image); t.wrapU = from.wrapU; t.wrapV = from.wrapV; t.gammaSpace = from.gammaSpace; t.level = from.level; t.anisotropicFilteringLevel = from.anisotropicFilteringLevel; t.coordinatesIndex = 0; t.hasAlpha = from.hasAlpha;
    m[slot] = t;
  }
  if (source.name !== 'leaf' && source.albedoTexture) paint(m);
  return m;
}
