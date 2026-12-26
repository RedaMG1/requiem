// @ts-nocheck
import { Constants } from '@babylonjs/core/Engines/constants';
import { MirrorTexture } from '@babylonjs/core/Materials/Textures/mirrorTexture';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Plane } from '@babylonjs/core/Maths/math.plane';
import { Matrix, Quaternion, Vector2, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { createRng } from '../core/rng';
import { createWaxMaterial, FLAME_FRAGMENT, FLAME_VERTEX, glowMaterial, POOL_FRAGMENT, POOL_VERTEX } from '../scene/candles';

export const HAZE = [0.03, 0.055, 0.105];
export const WATER_Y = -0.9;
const VERT = `precision highp float; attribute vec3 position; uniform mat4 world; uniform mat4 viewProjection; varying vec3 vWorld;
void main() { vec4 p = world * vec4(position, 1.0); vWorld = p.xyz; gl_Position = viewProjection * p; }`;

/** Ciel de nuit : une lueur froide derrière la cathédrale, des nuages lents, quelques étoiles. */
export function createSky(scene, noise) {
  const dome = CreateSphere('sky', { diameter: 760, segments: 20, sideOrientation: Mesh.BACKSIDE }, scene);
  const m = new ShaderMaterial('sky', scene, { vertexSource: VERT, fragmentSource: `precision highp float; varying vec3 vWorld; uniform sampler2D noise; uniform vec3 eye; uniform float time;
void main() {
  vec3 d = normalize(vWorld - eye); float h = max(d.y, 0.0);
  vec3 c = mix(vec3(${HAZE.join(',')}), vec3(0.007, 0.016, 0.045), pow(h, 0.5));
  vec3 aim = normalize(vec3(0.0, 0.26, -1.0)); float halo = max(dot(d, aim), 0.0);
  vec2 p = d.xz / (d.y + 0.22) * 0.09; float a = texture2D(noise, p + time * 0.0011).r; float b = texture2D(noise, p * 2.7 - time * 0.0016).g;
  float cloud = smoothstep(0.42, 0.95, a * 0.62 + b * 0.5);
  float lit = pow(halo, 9.0);
  c += vec3(0.07, 0.115, 0.19) * pow(halo, 26.0) * 0.9 + vec3(0.045, 0.075, 0.125) * lit;
  c += cloud * (vec3(0.026, 0.042, 0.075) + vec3(0.13, 0.19, 0.28) * lit) * smoothstep(0.02, 0.2, d.y);
  vec2 g = floor(d.xz / (d.y + 0.35) * 460.0); float s = fract(sin(dot(g, vec2(12.98, 78.23))) * 43758.5);
  c += vec3(0.6, 0.7, 0.85) * step(0.9982, s) * (1.0 - cloud) * smoothstep(0.12, 0.5, d.y) * (0.5 + 0.5 * sin(time * 2.0 + s * 900.0));
  gl_FragColor = vec4(c, 1.0); }` }, { attributes: ['position'], uniforms: ['world', 'viewProjection', 'eye', 'time'], samplers: ['noise'] });
  m.backFaceCulling = false; m.disableDepthWrite = true; m.setTexture('noise', noise);
  dome.material = m; dome.isPickable = false; dome.alwaysSelectAsActiveMesh = true; dome.renderingGroupId = 0; dome.applyFog = false;
  return { dome, update(eye, t) { dome.position.copyFrom(eye); m.setVector3('eye', eye); m.setFloat('time', t); } };
}

/** Eau noire : elle reflète la cathédrale et les flammes, étirées par de petites rides. */
export function createWater(scene, noise, reflected) {
  const engine = scene.getEngine();
  const mirror = new MirrorTexture('water', { ratio: 0.5 }, scene, false, engine.getCaps().textureHalfFloatRender ? Constants.TEXTURETYPE_HALF_FLOAT : Constants.TEXTURETYPE_UNSIGNED_BYTE);
  mirror.mirrorPlane = new Plane(0, -1, 0, WATER_Y); mirror.renderList = reflected; mirror.renderParticles = false;
  const mesh = CreateGround('sea', { width: 700, height: 700 }, scene); mesh.position.set(0, WATER_Y, 60);
  const m = new ShaderMaterial('sea', scene, { vertexSource: VERT, fragmentSource: `precision highp float; varying vec3 vWorld; uniform sampler2D mirror; uniform sampler2D noise; uniform vec2 screen; uniform vec3 eye; uniform float time; uniform float live;
void main() {
  vec2 uv = gl_FragCoord.xy / screen; float reach = distance(eye, vWorld);
  vec2 n = texture2D(noise, vWorld.xz * 0.11 + vec2(time * 0.012, time * 0.02)).rg + texture2D(noise, vWorld.xz * 0.37 - vec2(time * 0.03, time * 0.014)).gb - 1.0;
  float calm = 1.0 / (1.0 + reach * 0.035);
  vec2 bend = n * vec2(0.02, 0.055) * (0.35 + 0.65 * calm);
  vec3 r = texture2D(mirror, uv + bend).rgb * 0.4 + texture2D(mirror, uv + bend * 1.9 + vec2(0.0, 0.012)).rgb * 0.3 + texture2D(mirror, uv + bend * 1.4 - vec2(0.0, 0.016)).rgb * 0.3;
  r = mix(vec3(0.05, 0.068, 0.1) * (0.6 + 0.8 * n.x), r, live);
  float view = clamp(normalize(eye - vWorld).y, 0.0, 1.0);
  float fresnel = 0.12 + 0.88 * pow(1.0 - view, 3.0);
  vec3 c = vec3(0.0022, 0.0045, 0.0065) + min(r, vec3(3.0)) * fresnel * 0.92;
  float f = 1.0 - exp(-pow(reach * 0.0052, 2.0));
  gl_FragColor = vec4(mix(c, vec3(${HAZE.join(',')}), f), 1.0); }` }, { attributes: ['position'], uniforms: ['world', 'viewProjection', 'screen', 'eye', 'time', 'live'], samplers: ['mirror', 'noise'] });
  m.setTexture('mirror', mirror); m.setTexture('noise', noise); mesh.material = m; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; mesh.freezeWorldMatrix();
  const screen = new Vector2(); let on = null, live = true;
  // Le reflet redessine le décor : on ne le calcule que si l'eau est à l'écran, et si l'appareil suit.
  const apply = () => { const t = scene.customRenderTargets, i = t.indexOf(mirror), want = on && live; if (want && i < 0) t.push(mirror); if (!want && i >= 0) t.splice(i, 1); mesh.setEnabled(on); m.setFloat('live', live ? 1 : 0); };
  const enable = want => { if (want === on) return; on = want; apply(); };
  enable(true);
  return { mesh, mirror, enable, reflect(want) { live = want; apply(); }, update(eye, t) { screen.set(engine.getRenderWidth(), engine.getRenderHeight()); m.setVector2('screen', screen); m.setVector3('eye', eye); m.setFloat('time', t); } };
}

/** Nappes de brume basse, sur tout le lieu. */
export function createHaze(scene, noise) {
  const layers = [0.25, 0.7, 1.25].map(y => { const g = CreateGround('haze', { width: 150, height: 190 }, scene); g.position.set(0, y, -30); return g; });
  const mesh = Mesh.MergeMeshes(layers, true);
  const m = new ShaderMaterial('haze', scene, { vertexSource: VERT, fragmentSource: `precision highp float; varying vec3 vWorld; uniform sampler2D noise; uniform float time; uniform vec3 eye;
void main() {
  vec2 p = vWorld.xz * 0.035; float a = texture2D(noise, p + vec2(time * 0.008, time * 0.005)).r; float b = texture2D(noise, p * 2.6 - vec2(time * 0.011, -time * 0.004) + vWorld.y).g;
  float density = smoothstep(0.42, 0.95, a * 0.62 + b * 0.5); float reach = distance(vWorld, eye);
  float fade = smoothstep(2.0, 9.0, reach) * (1.0 - smoothstep(38.0, 75.0, reach));
  float grave = smoothstep(18.0, 26.0, vWorld.x) * smoothstep(-27.0, -32.0, vWorld.z) * smoothstep(-62.0, -56.0, vWorld.z);
  grave = max(grave, 0.8 * smoothstep(-47.0, -52.0, vWorld.x) * smoothstep(-31.0, -35.0, vWorld.z) * smoothstep(-58.0, -54.0, vWorld.z));
  float sea = smoothstep(8.0, 18.0, vWorld.z);
  gl_FragColor = vec4(vec3(0.085, 0.115, 0.16) * density * fade * (0.36 + 0.9 * grave - 0.2 * sea), 1.0); }` }, { attributes: ['position'], uniforms: ['world', 'viewProjection', 'time', 'eye'], samplers: ['noise'], needAlphaBlending: true });
  m.alphaMode = Constants.ALPHA_ADD; m.backFaceCulling = false; m.disableDepthWrite = true; m.setTexture('noise', noise);
  mesh.material = m; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; mesh.freezeWorldMatrix();
  return { setEnabled: on => mesh.setEnabled(on), update(eye, t) { m.setFloat('time', t); m.setVector3('eye', eye); } };
}

/** Toutes les bougies du lieu. Chacune s'allume seule quand on lui dit. */
export function createLights(scene, spots, name) {
  const rng = createRng(31), count = spots.length;
  const wax = CreateCylinder('wax', { height: 1, diameterTop: 0.15, diameterBottom: 0.19, tessellation: 7 }, scene); wax.material = createWaxMaterial(scene);
  const flame = CreatePlane('flame', { size: 1 }, scene), pool = CreateGround('pool', { width: 1, height: 1 }, scene);
  const fm = glowMaterial(scene, `flame${name}`, FLAME_VERTEX, FLAME_FRAGMENT), pm = glowMaterial(scene, `pool${name}`, POOL_VERTEX, POOL_FRAGMENT);
  fm.setFloat('size', 1.25); flame.material = fm; pool.material = pm;
  const W = new Float32Array(count * 16), F = new Float32Array(count * 16), P = new Float32Array(count * 16), life = new Float32Array(count), phase = new Float32Array(count), goal = new Float32Array(count);
  const dims = new Float32Array(count * 3), up = new Vector3(0, 1, 0), axis = new Vector3(), centre = new Vector3(), size = new Vector3(), spin = new Quaternion(), still = Quaternion.Identity(), M = new Matrix();
  /** Pose une bougie : le pied là, la mèche dans ce sens. */
  const put = (i, x, y, z, ax = 0, ay = 1, az = 0) => {
    const [h, w, reach] = [dims[i * 3], dims[i * 3 + 1], dims[i * 3 + 2]], s = spots[i];
    axis.set(ax, ay, az); Quaternion.FromUnitVectorsToRef(up, axis, spin);
    Matrix.ComposeToRef(size.set(w, h, w), spin, centre.set(x + ax * h / 2, y + ay * h / 2, z + az * h / 2), M); M.copyToArray(W, i * 16);
    Matrix.TranslationToRef(x + ax * h, y + ay * h, z + az * h, M); M.copyToArray(F, i * 16);
    Matrix.ComposeToRef(size.set(reach, 1, reach), still, centre.set(x + ax * h, (s.pool ?? s.y) + 0.05 + (i % 40) * 0.0012, z + az * h), M); M.copyToArray(P, i * 16);
  };
  const home = i => { const { x, y, z, lies, along } = spots[i]; if (lies) put(i, lies.x, lies.y, lies.z, along.x, along.y, along.z); else put(i, x, y, z); };
  spots.forEach((s, i) => {
    const tall = 0.22 + rng.next() * 0.3, wide = 0.85 + rng.next() * 0.4;
    dims[i * 3] = s.tall ?? tall * s.size; dims[i * 3 + 1] = s.wide ?? wide * s.size; dims[i * 3 + 2] = (3.4 + rng.next() * 1.4) * (s.reach ?? s.size);
    home(i);
    phase[i] = rng.next(); life[i] = goal[i] = s.lit ? 1 : 0;
  });
  for (const [mesh, mat, free] of [[wax, W, false], [flame, F, true], [pool, P, true]]) { mesh.thinInstanceSetBuffer('matrix', mat, 16, !spots.some(s => s.lies)); mesh.alwaysSelectAsActiveMesh = true; mesh.isPickable = false; if (free) { mesh.thinInstanceSetBuffer('life', life, 1, false); mesh.thinInstanceSetBuffer('phase', phase, 1, true); } }
  let dirty = false, moved = false; const right = new Vector3();
  return {
    wax, flame, pool, spots, life,
    /** Tient cette bougie : le pied là, la mèche dans ce sens. */
    move(i, { x, y, z }, { x: ax, y: ay, z: az }) { put(i, x, y, z, ax, ay, az); moved = true; },
    light(i) { if (goal[i]) return false; goal[i] = 1; return true; },
    /** L'éteint. */
    snuff(i) { goal[i] = 0; },
    reset() { spots.forEach((s, i) => { life[i] = goal[i] = s.lit ? 1 : 0; if (s.lies) { home(i); moved = true; } }); dirty = true; },
    update(dt, t) {
      for (let i = 0; i < count; i++) if (life[i] !== goal[i]) { life[i] = life[i] < goal[i] ? Math.min(1, life[i] + dt * 2.4) : Math.max(0, life[i] - dt * 5); dirty = true; }
      if (moved) { for (const mesh of [wax, flame, pool]) mesh.thinInstanceBufferUpdated('matrix'); moved = false; }
      if (dirty) { flame.thinInstanceBufferUpdated('life'); pool.thinInstanceBufferUpdated('life'); dirty = false; }
      fm.setFloat('time', t * 1000); scene.activeCamera.getDirectionToRef(Vector3.RightReadOnly, right); fm.setVector3('cameraRight', right); pm.setFloat('time', t * 1000);
    },
  };
}
