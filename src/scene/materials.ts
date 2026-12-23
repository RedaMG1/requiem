import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';

export interface Surface {
  color: Color3;
  roughness?: number;
  metallic?: number;
  emissive?: Color3;
  twoSided?: boolean;
}

/** Tous les matériaux passent par ici, pour réagir de la même façon aux lumières. */
export function createMaterial(scene: Scene, name: string, { color, roughness = 0.9, metallic = 0, emissive, twoSided = false }: Surface): PBRMaterial {
  const material = new PBRMaterial(name, scene);
  material.albedoColor = color;
  material.roughness = roughness;
  material.metallic = metallic;
  material.emissiveColor = emissive ?? Color3.Black();
  material.backFaceCulling = !twoSided;
  material.twoSidedLighting = twoSided;
  material.maxSimultaneousLights = 6;
  return material;
}
