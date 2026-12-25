import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import type { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Constants } from '@babylonjs/core/Engines/constants';
import type { Material } from '@babylonjs/core/Materials/material';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';
import { createMaterial } from '../scene/materials';
import { loadSkin, wear } from '../scene/textures';
import { SWAY_SCALE, TINT_SCALE } from './kit';
import type { MatterId } from './types';

/** Le vent : la prise de chaque point voyage dans la transparence de sa teinte. */
class Breeze extends MaterialPluginBase {
  time = 0;
  force = 1;

  constructor(material: PBRMaterial) {
    super(material, 'WorldBreeze', 210, { WORLDBREEZE: false });
    this._enable(true);
  }
  override getClassName(): string {
    return 'WorldBreeze';
  }
  override prepareDefines(defines: Record<string, unknown>): void {
    defines.WORLDBREEZE = true;
  }
  override getUniforms(): { ubo: { name: string; size: number; type: string }[]; vertex: string } {
    return { ubo: [{ name: 'gust', size: 2, type: 'vec2' }], vertex: '#ifdef WORLDBREEZE\nuniform vec2 gust;\n#endif' };
  }
  override bindForSubMesh(ubo: UniformBuffer): void {
    ubo.updateFloat2('gust', this.time, this.force);
  }
  override getCustomCode(shader: string): Record<string, string> | null {
    if (shader !== 'vertex') return null;
    return {
      CUSTOM_VERTEX_UPDATE_POSITION: `#ifdef WORLDBREEZE
        { float hold = color.a * ${SWAY_SCALE.toFixed(2)};
          // Une vague lente traverse l'herbe, et chaque brin tremble un peu pour lui-même.
          float wave = sin(gust.x * 0.85 + position.x * 0.24 + position.z * 0.17) * 0.6 + sin(gust.x * 0.41 + position.z * 0.33 - position.x * 0.12) * 0.4;
          float quick = sin(gust.x * 3.1 + position.x * 2.3 + position.y * 1.9 + position.z * 1.7);
          positionUpdated += vec3(wave * 0.95 + quick * 0.2, quick * 0.08 - abs(wave) * 0.14, wave * 0.45 - quick * 0.16) * hold * gust.y; }
        #endif`,
    };
  }
}

const FLAT = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec2 uv; attribute vec4 color;
uniform mat4 viewProjection; uniform vec3 eye; uniform float time;`;

/** Nappes de brume : des carrés tournés vers l'œil, qui s'effacent quand on les traverse. */
const MIST_VERTEX = `${FLAT}
uniform vec3 right; varying vec2 vUV; varying float vNear; varying float vSeed;
void main() {
  float size = color.r * 20.0, seed = normal.z; vec3 p = position;
  p.x += sin(time * 0.05 + seed * 12.0) * 2.4; p.z += cos(time * 0.037 + seed * 7.0) * 1.6;
  vNear = smoothstep(3.0, 13.0, distance(p, eye)) * (1.0 - smoothstep(70.0, 150.0, distance(p, eye))); vSeed = seed;
  p += right * sign(normal.x) * size + vec3(0.0, sign(normal.y) * size * 0.26, 0.0); vUV = uv * 2.0 - 1.0;
  gl_Position = viewProjection * vec4(p, 1.0);
}`;
const MIST_FRAGMENT = `precision highp float;
varying vec2 vUV; varying float vNear; varying float vSeed; uniform sampler2D noise; uniform vec4 mist; uniform float time;
void main() {
  float r = length(vUV), n = texture2D(noise, vUV * vec2(0.23, 0.09) + vSeed * 3.0 + vec2(time * 0.006, 0.0)).r;
  float a = (1.0 - smoothstep(0.1, 1.0, r)) * smoothstep(0.16, 0.8, n + 0.22 * (1.0 - r)) * vNear * mist.a * 0.42;
  gl_FragColor = vec4(mist.rgb * a, a);
}`;

/** Un ruisseau sombre qui descend vers l'ouest : des rides qui filent, et un peu de ciel. */
const BROOK_VERTEX = `${FLAT}
varying vec3 vWorld; varying vec2 vUV;
void main() { vWorld = position; vUV = uv; gl_Position = viewProjection * vec4(position, 1.0); }`;
const BROOK_FRAGMENT = `precision highp float;
varying vec3 vWorld; varying vec2 vUV; uniform sampler2D noise; uniform vec3 eye; uniform float time; uniform vec3 above; uniform vec4 fog;
void main() {
  vec2 q = vec2(vWorld.x * 0.16 + time * 0.13, vWorld.z * 0.42);
  vec3 a = texture2D(noise, q).rgb, b = texture2D(noise, q * vec2(2.1, 1.7) + vec2(time * 0.21, 0.4)).gbr;
  vec2 n = (a.xy + b.xy - 1.0) * 0.55; vec3 d = eye - vWorld; float reach = length(d); d /= reach;
  float fresnel = 0.05 + 0.95 * pow(1.0 - clamp(dot(d, normalize(vec3(n.x, 1.0, n.y))), 0.0, 1.0), 4.0);
  float foam = smoothstep(0.72, 0.95, a.z * 0.55 + b.z * 0.6) * 0.1;
  vec3 c = vec3(0.035, 0.032, 0.022) * (above.g * 1.6 + 0.08) + above * (fresnel * 0.6 + foam);
  gl_FragColor = vec4(mix(c, fog.rgb, 1.0 - exp(-pow(reach * fog.a, 2.0))), 0.9);
}`;

/** Les images du monde : celles de la maison, et deux pour la ville. */
const SKINS: Partial<Record<MatterId, { file: string; relief: number; twoSided?: boolean; cut?: boolean; dull?: number }>> = {
  wall: { file: 'house-wall', relief: 1.1, twoSided: true },
  wood: { file: 'house-wood', relief: 1 },
  thatch: { file: 'house-thatch', relief: 1.1, twoSided: true },
  ashlar: { file: 'town-ashlar', relief: 1 },
  tile: { file: 'town-tile', relief: 1.1, twoSided: true },
  slab: { file: 'house-floor', relief: 1 },
  ground: { file: 'house-ground', relief: 1, dull: 0.35 },
  props: { file: 'house-props', relief: 0.8, twoSided: true },
  foliage: { file: 'house-foliage', relief: 0.6, twoSided: true, cut: true, dull: 0.12 },
};

export interface Matters {
  readonly of: Readonly<Record<MatterId, Material>>;
  /** Le vent, l'œil et l'heure, à chaque image. */
  update(eye: { x: number; y: number; z: number }, right: { x: number; y: number; z: number }, time: number, wind: number): void;
  /** L'heure a changé. */
  weather(now: { mist: Float32Array; above: Float32Array; fog: Float32Array }): void;
}

/** Prépare toutes les matières d'une scène. Dans une deuxième scène du même moteur, les images sont partagées, pas recopiées. */
export async function createMatters(scene: Scene, noise: Texture): Promise<Matters> {
  const bright = Color3.White().scale(TINT_SCALE);
  const lit = await Promise.all(Object.entries(SKINS).map(async ([id, { file, relief, twoSided = false, cut = false, dull }]) => {
    const material = createMaterial(scene, `world-${id}`, { color: bright, roughness: 1, metallic: 1, twoSided }), skin = await loadSkin(scene, file);
    wear(material, skin, relief);
    // Ni l'herbe ni la terre ne brillent : sans ça, un soleil bas les blanchit.
    if (dull) material.metallicF0Factor = dull;
    for (const texture of [skin.color, skin.slope, skin.surface]) texture.anisotropicFilteringLevel = 8;
    if (cut) {
      skin.color.hasAlpha = true;
      material.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
      material.useAlphaFromAlbedoTexture = true;
      material.alphaCutOff = 0.42;
      // Un brin d'herbe s'éclaire pareil des deux côtés : retourné, il serait noir.
      material.twoSidedLighting = false;
    }
    return [id, material] as const;
  }));
  const glow = createMaterial(scene, 'world-glow', { color: Color3.Black(), roughness: 1, emissive: new Color3(2.6, 1.15, 0.34) });
  const flat = (name: string, vertexSource: string, fragmentSource: string, uniforms: string[]) => {
    const material = new ShaderMaterial(name, scene, { vertexSource, fragmentSource }, { attributes: ['position', 'normal', 'uv', 'color'], uniforms: ['viewProjection', 'eye', 'time', ...uniforms], samplers: ['noise'], needAlphaBlending: true });
    material.backFaceCulling = false;
    material.disableDepthWrite = true;
    material.setTexture('noise', noise as BaseTexture as Texture);
    return material;
  };
  const mist = flat('world-mist', MIST_VERTEX, MIST_FRAGMENT, ['right', 'mist']), brook = flat('world-brook', BROOK_VERTEX, BROOK_FRAGMENT, ['above', 'fog']);
  mist.alphaMode = Constants.ALPHA_PREMULTIPLIED;
  const of = Object.assign(Object.fromEntries(lit), { glow, mist, brook }) as unknown as Record<MatterId, Material>, breeze = new Breeze(of.foliage as PBRMaterial);
  return {
    of,
    update(eye, right, time, wind) {
      breeze.time = time;
      breeze.force = wind;
      for (const m of [mist, brook]) {
        m.setVector3('eye', eye as never);
        m.setFloat('time', time);
      }
      mist.setVector3('right', right as never);
    },
    weather({ mist: haze, above, fog }) {
      mist.setArray4('mist', haze as unknown as number[]);
      brook.setArray3('above', above as unknown as number[]);
      brook.setArray4('fog', fog as unknown as number[]);
    },
  };
}
