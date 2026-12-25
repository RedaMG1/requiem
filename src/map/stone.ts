// @ts-nocheck
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';

export function plainMaterial(scene, name, color, rough = 0.9, metal = 0, emissive) {
  const m = new PBRMaterial(name, scene);
  m.albedoColor = new Color3(...color);
  m.roughness = rough;
  m.metallic = metal;
  m.maxSimultaneousLights = 6;
  if (emissive) m.emissiveColor = new Color3(...emissive);
  return m;
}
