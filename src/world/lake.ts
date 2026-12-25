import { Constants } from '@babylonjs/core/Engines/constants';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { MirrorTexture } from '@babylonjs/core/Materials/Textures/mirrorTexture';
import type { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Plane } from '@babylonjs/core/Maths/math.plane';
import { Vector2, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { Weather } from './moods';

export const WATER_Y = -0.9;

const VERTEX = `precision highp float; attribute vec3 position; uniform mat4 world; uniform mat4 viewProjection; varying vec3 vWorld;
void main() { vec4 p = world * vec4(position, 1.0); vWorld = p.xyz; gl_Position = viewProjection * p; }`;
/** De près, un vrai reflet, étiré par les rides. De loin, ou sur un appareil lent, juste le ciel. */
const FRAGMENT = `precision highp float; varying vec3 vWorld; uniform sampler2D mirror; uniform sampler2D noise; uniform vec2 screen; uniform vec3 eye; uniform float time; uniform float live; uniform vec3 low; uniform vec3 top; uniform vec4 fog;
void main() {
  vec2 uv = gl_FragCoord.xy / screen; float reach = distance(eye, vWorld);
  vec2 n = texture2D(noise, vWorld.xz * 0.11 + vec2(time * 0.012, time * 0.02)).rg + texture2D(noise, vWorld.xz * 0.37 - vec2(time * 0.03, time * 0.014)).gb - 1.0;
  float calm = 1.0 / (1.0 + reach * 0.035);
  vec2 bend = n * vec2(0.02, 0.055) * (0.35 + 0.65 * calm);
  float view = clamp(normalize(eye - vWorld).y, 0.0, 1.0);
  vec3 r = mix(low, top, clamp(view * 1.6 + n.x * 0.35, 0.0, 1.0)) * (0.85 + 0.3 * n.y);
  if (live > 0.5) r = min(texture2D(mirror, uv + bend).rgb * 0.4 + texture2D(mirror, uv + bend * 1.9 + vec2(0.0, 0.012)).rgb * 0.3 + texture2D(mirror, uv + bend * 1.4 - vec2(0.0, 0.016)).rgb * 0.3, vec3(3.0));
  float fresnel = 0.12 + 0.88 * pow(1.0 - view, 3.0);
  vec3 c = vec3(0.0022, 0.0045, 0.0065) + top * 0.04 + r * fresnel * 0.92;
  gl_FragColor = vec4(mix(c, fog.rgb, 1.0 - exp(-pow(reach * fog.a * 0.62, 2.0))), 1.0); }`;

export interface Lake {
  readonly mesh: Mesh;
  /** Ce qui se reflète. */
  readonly reflected: AbstractMesh[];
  /** Prépare un morceau au dessin du reflet, qui a ses propres réglages. */
  rehearse(ready: () => void): void;
  /** Le reflet redessine le décor : on ne le calcule que là où il se voit. */
  mirror(on: boolean): void;
  /** L'appareil suit-il ? */
  allow(on: boolean): void;
  update(eye: { x: number; y: number; z: number }, time: number): void;
  weather(now: Weather['now']): void;
}

/** `simple` : sans vrai reflet, et sans l'image qu'il demande. */
export function createLake(scene: Scene, noise: Texture, simple = false): Lake {
  const engine = scene.getEngine(), mirror = new MirrorTexture('lake', simple ? 16 : { ratio: 0.5 }, scene, false, engine.getCaps().textureHalfFloatRender ? Constants.TEXTURETYPE_HALF_FLOAT : Constants.TEXTURETYPE_UNSIGNED_BYTE);
  mirror.mirrorPlane = new Plane(0, -1, 0, WATER_Y);
  mirror.renderList = [];
  mirror.renderParticles = false;
  const mesh = CreateGround('lake', { width: 900, height: 700 }, scene);
  mesh.position.set(0, WATER_Y, 20);
  const material = new ShaderMaterial('lake', scene, { vertexSource: VERTEX, fragmentSource: FRAGMENT }, { attributes: ['position'], uniforms: ['world', 'viewProjection', 'screen', 'eye', 'time', 'live', 'low', 'top', 'fog'], samplers: ['mirror', 'noise'] });
  material.setTexture('mirror', mirror);
  material.setTexture('noise', noise);
  mesh.material = material;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.freezeWorldMatrix();
  const screen = new Vector2();
  let wanted = false, allowed = !simple;
  const apply = () => {
    const targets = scene.customRenderTargets, at = targets.indexOf(mirror), on = wanted && allowed;
    if (on && at < 0) targets.push(mirror);
    if (!on && at >= 0) targets.splice(at, 1);
    material.setFloat('live', on ? 1 : 0);
  };
  apply();
  return {
    mesh, reflected: mirror.renderList,
    rehearse(ready) {
      const pass = engine.currentRenderPassId, { clipPlane } = scene;
      engine.currentRenderPassId = mirror.renderPassId;
      scene.clipPlane = mirror.mirrorPlane;
      // Dans un miroir, la gauche et la droite s'échangent : les matières ont un programme pour ça.
      (scene as unknown as { _mirroredCameraPosition: Vector3 | null })._mirroredCameraPosition = Vector3.Zero();
      ready();
      (scene as unknown as { _mirroredCameraPosition: Vector3 | null })._mirroredCameraPosition = null;
      scene.clipPlane = clipPlane;
      engine.currentRenderPassId = pass;
    },
    mirror(on) { if (on !== wanted) { wanted = on; apply(); } },
    allow(on) { if (!simple && on !== allowed) { allowed = on; apply(); } },
    update(eye, time) {
      screen.set(engine.getRenderWidth(), engine.getRenderHeight());
      material.setVector2('screen', screen);
      material.setVector3('eye', eye as never);
      material.setFloat('time', time);
    },
    weather({ low, top, fog }) {
      material.setArray3('low', low as unknown as number[]);
      material.setArray3('top', top as unknown as number[]);
      material.setArray4('fog', fog as unknown as number[]);
    },
  };
}
