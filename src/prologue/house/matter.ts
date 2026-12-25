import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';
import { createMaterial } from '../../scene/materials';
import { loadSkin, wear } from '../../scene/textures';

/** Le vent : chaque point bouge selon sa prise, écrite dans `sway`. */
class Wind extends MaterialPluginBase {
  time = 0;
  force = 1;

  constructor(material: PBRMaterial) {
    super(material, 'HouseWind', 210, { HOUSEWIND: false });
    this._enable(true);
  }

  override getClassName(): string {
    return 'HouseWind';
  }

  override prepareDefines(defines: Record<string, unknown>): void {
    defines.HOUSEWIND = true;
  }

  override getAttributes(attributes: string[]): void {
    attributes.push('sway');
  }

  override getUniforms(): { ubo: { name: string; size: number; type: string }[]; vertex: string } {
    return { ubo: [{ name: 'gust', size: 2, type: 'vec2' }], vertex: '#ifdef HOUSEWIND\nuniform vec2 gust;\n#endif' };
  }

  override bindForSubMesh(ubo: UniformBuffer): void {
    ubo.updateFloat2('gust', this.time, this.force);
  }

  override getCustomCode(shader: string): Record<string, string> | null {
    if (shader !== 'vertex') return null;
    return {
      CUSTOM_VERTEX_DEFINITIONS: '#ifdef HOUSEWIND\nattribute float sway;\n#endif',
      CUSTOM_VERTEX_UPDATE_POSITION: `#ifdef HOUSEWIND
        { float slow = sin(gust.x * 0.9 + position.x * 0.35 + position.z * 0.22) * 0.6 + sin(gust.x * 0.43 + position.z * 0.4) * 0.4;
          float quick = sin(gust.x * 3.1 + position.x * 2.3 + position.y * 1.9 + position.z * 1.7);
          positionUpdated += vec3(slow * 0.9 + quick * 0.22, quick * 0.1 - abs(slow) * 0.12, slow * 0.5 - quick * 0.18) * sway * gust.y; }
        #endif`,
    };
  }
}

export interface Matter {
  wall: PBRMaterial;
  wood: PBRMaterial;
  thatch: PBRMaterial;
  ground: PBRMaterial;
  floor: PBRMaterial;
  props: PBRMaterial;
  foliage: PBRMaterial;
  wind: { time: number; force: number };
}

/** Toutes les matières éclairées de la maison. La teinte de chaque pièce est portée par ses points. */
export async function loadMatter(scene: Scene): Promise<Matter> {
  const make = async (name: string, relief: number, options: { twoSided?: boolean; cut?: boolean } = {}) => {
    const material = createMaterial(scene, `house-${name}`, { color: Color3.White(), roughness: 1, metallic: 1, twoSided: options.twoSided ?? false });
    material.maxSimultaneousLights = 4;
    const skin = await loadSkin(scene, `house-${name}`);
    wear(material, skin, relief);
    for (const texture of [skin.color, skin.slope, skin.surface]) texture.anisotropicFilteringLevel = 8;
    if (options.cut) {
      skin.color.hasAlpha = true;
      material.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
      material.useAlphaFromAlbedoTexture = true;
      material.alphaCutOff = 0.42;
    }
    return material;
  };
  const [wall, wood, thatch, ground, floor, props, foliage] = await Promise.all([make('wall', 1.1), make('wood', 1), make('thatch', 1.1, { twoSided: true }), make('ground', 1), make('floor', 1), make('props', 0.8, { twoSided: true }), make('foliage', 0.6, { twoSided: true, cut: true })]);
  return { wall, wood, thatch, ground, floor, props, foliage, wind: new Wind(foliage) };
}
