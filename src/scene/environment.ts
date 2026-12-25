import { Constants } from '@babylonjs/core/Engines/constants';
import { HDRFiltering } from '@babylonjs/core/Materials/Textures/Filtering/hdrFiltering';
import '@babylonjs/core/Materials/Textures/baseTexture.polynomial';
import { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { MirrorTexture } from '@babylonjs/core/Materials/Textures/mirrorTexture';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Plane } from '@babylonjs/core/Maths/math.plane';
import { Vector2, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { ReflectionProbe } from '@babylonjs/core/Probes/reflectionProbe';
import type { Scene } from '@babylonjs/core/scene';
import { createRng } from '../core/rng';
import { PAVING_METRES } from './nave';

/** Au-delà, l'appareil ne sait pas préparer ces reflets : on s'en passe. */
const PATIENCE_MS = 2500;

async function until(ready: () => boolean, patienceMs: number, what: string): Promise<void> {
  const deadline = performance.now() + patienceMs;
  while (!ready()) {
    if (performance.now() > deadline) throw new Error(what);
    await new Promise(done => setTimeout(done, 10));
  }
}

/**
 * Photographie la nef une fois au chargement, pour que le métal, la cire et la porcelaine
 * la reflètent. Aucun coût ensuite, à part une lecture d'image par point éclairé.
 */
export async function captureSurroundings(scene: Scene, meshes: readonly AbstractMesh[], at = new Vector3(0, 2.6, 0.5)): Promise<void> {
  const probe = new ReflectionProbe('surroundings', 128, scene, true, true, true);
  probe.position = at;
  probe.renderList!.push(...meshes);
  probe.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
  // Seulement ce que l'appareil photographie : attendre toute la scène préparerait des programmes jamais utilisés.
  await until(() => probe.cubeTexture.isReadyForRendering(), 20_000, 'la nef n’est pas prête');
  probe.cubeTexture.render();
  const filter = new HDRFiltering(scene.getEngine(), { quality: Constants.TEXTURE_FILTERING_QUALITY_MEDIUM });
  await filter.prefilter(probe.cubeTexture);
  // On garde l'image, pas l'appareil : sinon la nef se photographierait à chaque dessin.
  const picture = new BaseTexture(scene, probe.cubeTexture.getInternalTexture());
  picture.name = 'surroundings';
  picture.lodGenerationScale = 0.8;
  picture.gammaSpace = false;
  scene.reflectionProbes?.splice(scene.reflectionProbes.indexOf(probe), 1);
  scene.textures.splice(scene.textures.indexOf(probe.cubeTexture), 1);
  // La lumière moyenne se calcule en relisant l'image. Certains téléphones ne savent pas le faire : on n'attend pas sans fin.
  await until(() => picture.sphericalPolynomial !== null, PATIENCE_MS, 'lecture de l’environnement impossible');
  scene.environmentTexture = picture;
}

/** Bruit doux qui se répète, partagé par la brume et le sol mouillé. */
export function noiseTexture(scene: Scene): Texture {
  const size = 128;
  const rng = createRng(77);
  const layers = [4, 8, 16, 32].map((cells, i) => ({
    cells, weight: 0.5 ** (i + 1), values: Float32Array.from({ length: cells * cells }, () => rng.next()),
  }));
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const sample = (x: number, y: number, shift: number) =>
    layers.reduce((sum, { cells, weight, values }) => {
      const u = (x / size) * cells, v = (y / size) * cells;
      const i = Math.floor(u), j = Math.floor(v), a = smooth(u - i), b = smooth(v - j);
      const at = (p: number, q: number) => values[(((q + shift) % cells) * cells + ((p + shift) % cells))]!;
      return sum + weight * ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b);
    }, 0);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) data.set([sample(x, y, 0) * 270, sample(x, y, 1) * 270, sample(x, y, 2) * 270, 255], (y * size + x) * 4);
  const texture = RawTexture.CreateRGBATexture(data, size, size, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  texture.wrapU = texture.wrapV = Texture.WRAP_ADDRESSMODE;
  texture.gammaSpace = false;
  return texture;
}

const FLAT_VERTEX = `
precision highp float;
attribute vec3 position;
uniform mat4 world; uniform mat4 viewProjection;
varying vec3 vWorld;
void main() { vec4 p = world * vec4(position, 1.0); vWorld = p.xyz; gl_Position = viewProjection * p; }`;

const MIST_FRAGMENT = `
precision highp float;
varying vec3 vWorld;
uniform sampler2D noise; uniform float time; uniform float glow; uniform vec3 eye;
void main() {
  vec2 p = vWorld.xz * 0.045;
  float a = texture2D(noise, p + vec2(time * 0.0065, time * 0.004)).r;
  float b = texture2D(noise, p * 2.3 - vec2(time * 0.009, -time * 0.0035)).g;
  float density = smoothstep(0.38, 0.95, a * 0.62 + b * 0.5);
  float reach = distance(vWorld, eye);
  float fade = smoothstep(1.5, 6.0, reach) * (1.0 - smoothstep(15.0, 27.0, reach));
  float side = smoothstep(2.0, 7.0, abs(vWorld.x));
  vec3 color = mix(vec3(0.105, 0.12, 0.16), vec3(0.34, 0.16, 0.06) * (0.25 + 0.75 * glow), side);
  gl_FragColor = vec4(color * density * fade * 0.5, 1.0);
}`;

export interface Mist {
  update(glow: number, nowMs: number): void;
  setEnabled(enabled: boolean): void;
}

/** Deux nappes de brume basse, qui glissent l'une sur l'autre. */
export function createMist(scene: Scene, noise: Texture): Mist {
  const layers = [0.12, 0.34].map(y => {
    const layer = CreateGround('mist', { width: 38, height: 38 }, scene);
    layer.position.set(0, y, -4);
    return layer;
  });
  const mesh = Mesh.MergeMeshes(layers, true)!;
  const material = new ShaderMaterial('mist', scene, { vertexSource: FLAT_VERTEX, fragmentSource: MIST_FRAGMENT }, {
    attributes: ['position'], uniforms: ['world', 'viewProjection', 'time', 'glow', 'eye'], samplers: ['noise'], needAlphaBlending: true,
  });
  material.alphaMode = Constants.ALPHA_ADD;
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.setTexture('noise', noise);
  mesh.material = material;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.freezeWorldMatrix();
  return {
    update(glow, nowMs) {
      material.setFloat('time', nowMs * 0.001);
      material.setFloat('glow', glow);
      material.setVector3('eye', scene.activeCamera!.position);
    },
    setEnabled: enabled => mesh.setEnabled(enabled),
  };
}

const WET_FRAGMENT = `
precision highp float;
varying vec3 vWorld;
uniform sampler2D mirror; uniform sampler2D noise; uniform sampler2D surface; uniform sampler2D slope; uniform vec2 screen; uniform vec3 eye;
void main() {
  vec2 uv = gl_FragCoord.xy / screen;
  // L'eau est là où les dalles sont peintes mouillées, et le reflet suit leur relief.
  vec2 slab = vWorld.xz / PAVING;
  vec3 grain = texture2D(noise, vWorld.xz * 0.31).rgb - 0.5;
  grain.xy = grain.xy * 0.5 + (texture2D(slope, slab).xy - 0.5) * 1.1;
  float puddle = smoothstep(0.78, 0.3, texture2D(surface, slab).g);
  vec3 view = normalize(eye - vWorld);
  float grazing = pow(1.0 - clamp(view.y, 0.0, 1.0), 3.0);
  vec2 bend = grain.xy * mix(0.026, 0.006, puddle);
  // Le reflet s'étire vers le spectateur, comme sur une pierre humide.
  vec3 sum = vec3(0.0);
  sum += texture2D(mirror, uv + bend).rgb * 0.34;
  sum += texture2D(mirror, uv + bend + vec2(0.0, 0.012)).rgb * 0.22;
  sum += texture2D(mirror, uv + bend - vec2(0.0, 0.012)).rgb * 0.22;
  sum += texture2D(mirror, uv + bend + vec2(0.003, 0.03)).rgb * 0.11;
  sum += texture2D(mirror, uv + bend - vec2(0.003, 0.03)).rgb * 0.11;
  float strength = (0.1 + 1.1 * grazing) * mix(0.22, 1.15, puddle);
  gl_FragColor = vec4(min(sum, vec3(3.0)) * strength, 1.0);
}`;

export interface WetFloor {
  update(): void;
  setEnabled(enabled: boolean): void;
}

/** Reflets sur les dalles. Seuls quelques maillages choisis y apparaissent, en basse résolution. */
export function createWetFloor(scene: Scene, noise: Texture, reflected: readonly AbstractMesh[], paving: PBRMaterial): WetFloor {
  const engine = scene.getEngine();
  const mirror = new MirrorTexture('floor', { ratio: 0.36 }, scene, false, engine.getCaps().textureHalfFloatRender ? Constants.TEXTURETYPE_HALF_FLOAT : Constants.TEXTURETYPE_UNSIGNED_BYTE);
  mirror.mirrorPlane = new Plane(0, -1, 0, 0);
  mirror.renderList = [...reflected];
  mirror.renderParticles = false;
  const mesh = CreateGround('wet', { width: 30, height: 40 }, scene);
  mesh.position.set(0, 0.03, -4);
  const material = new ShaderMaterial('wet', scene, { vertexSource: FLAT_VERTEX, fragmentSource: WET_FRAGMENT.replace('PAVING', PAVING_METRES.toFixed(1)) }, {
    attributes: ['position'], uniforms: ['world', 'viewProjection', 'screen', 'eye'], samplers: ['mirror', 'noise', 'surface', 'slope'], needAlphaBlending: true,
  });
  material.alphaMode = Constants.ALPHA_ADD;
  material.disableDepthWrite = true;
  material.setTexture('mirror', mirror);
  material.setTexture('surface', paving.metallicTexture!);
  material.setTexture('slope', paving.bumpTexture!);
  material.setTexture('noise', noise);
  mesh.material = material;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.freezeWorldMatrix();
  const screen = new Vector2();
  const setEnabled = (enabled: boolean) => {
    mesh.setEnabled(enabled);
    const targets = scene.customRenderTargets;
    const at = targets.indexOf(mirror);
    if (enabled && at < 0) targets.push(mirror);
    if (!enabled && at >= 0) targets.splice(at, 1);
  };
  setEnabled(true);
  return {
    update() {
      screen.set(engine.getRenderWidth(), engine.getRenderHeight());
      material.setVector2('screen', screen);
      material.setVector3('eye', scene.activeCamera!.position);
    },
    setEnabled,
  };
}
