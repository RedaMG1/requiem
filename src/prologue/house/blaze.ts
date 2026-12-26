import { Constants } from '@babylonjs/core/Engines/constants';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import type { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { createRng } from '../../core/rng';
import { CELL, INNER, LADDER, NEIGHBOUR, PORCH, RIDGE, ROOM, WINDOW } from './layout';
import { groundAt } from './yard';

/** Les feux de la nuit, et ce qui fume encore : un par endroit. Tous en un seul dessin, calculés par la carte graphique. */
export const FIRES = ['room', 'house', 'street', 'porch', 'stairs', 'soup', 'ashes'] as const;
export type FireId = (typeof FIRES)[number];

const VERTEX = `precision highp float;
attribute vec3 position; attribute vec4 grain; attribute vec2 corner;
uniform mat4 viewProjection; uniform vec3 eye; uniform vec3 right; uniform vec3 up; uniform float time; uniform float power[${FIRES.length}]; uniform vec3 soot;
varying vec2 vUV; varying vec4 vTint; varying vec3 vKind;
void main() {
  float kind = floor(grain.x * 0.01), seed = grain.y, size = grain.z, on = 0.0, id = grain.x - kind * 100.0; vec3 p = position; vec2 c = corner; float alpha = 1.0, add = 1.0; vec3 tint = vec3(1.0);
  for (int i = 0; i < ${FIRES.length}; i++) if (abs(float(i) - id) < 0.5) on = power[i];
  vec3 flat_ = normalize(vec3(right.x, 0.0, right.z));
  if (kind < 0.5) {                          // Une langue de feu, plantée là
    float t = time * (0.85 + seed * 0.4) + seed * 40.0, h = c.y * 0.5 + 0.5, tall = size * grain.w * (0.8 + 0.2 * sin(t * 3.1) + 0.1 * sin(t * 7.7)) * smoothstep(0.0, 1.0, on);
    p += flat_ * (c.x * size * 0.62 + h * h * size * 0.22 * sin(t * 2.3)) + vec3(0.0, h * tall, 0.0);
  } else if (kind < 1.5) {                   // La fumée qui monte
    float t = fract(seed + time * 0.07 * grain.w); p += vec3(t * 1.6 + sin(t * 6.0 + seed * 20.0) * 0.5, t * size * 4.2, sin(t * 5.0 + seed * 9.0) * 0.5) * (0.5 + size * 0.35);
    float s = size * (0.5 + t * 1.6); p += (right * c.x + up * c.y) * s; tint = mix(vec3(0.34, 0.12, 0.04), soot, smoothstep(0.0, 0.35, t)); alpha = 0.5 * smoothstep(0.0, 0.12, t) * (1.0 - t); add = 0.0;
  } else if (kind < 2.5) {                   // Les étincelles
    float t = fract(seed + time * 0.16 * grain.w), a = seed * 90.0 + t * 7.0; p += vec3(cos(a) * t * 1.4 + t * 1.3, t * 5.2, sin(a) * t * 1.4) * (0.4 + size * 9.0);
    p += (right * c.x + up * c.y) * size * (1.0 - t * 0.6); tint = mix(vec3(3.4, 1.3, 0.25), vec3(1.6, 0.25, 0.03), t); alpha = 1.0 - t;
  } else if (kind < 3.5) {                   // La vapeur d'une soupe
    float t = fract(seed + time * 0.24); p += vec3(sin(t * 7.0 + seed * 20.0 + time) * 0.05 * t, t * 0.62, cos(t * 5.0 + time * 0.8) * 0.04); p += (flat_ * c.x * 0.6 + vec3(0.0, c.y, 0.0) * 1.5) * size * (0.5 + t);
    tint = vec3(0.62, 0.56, 0.5); alpha = 0.3 * smoothstep(0.0, 0.15, t) * (1.0 - t); add = 0.0;
  } else {                                   // Des braises par terre
    p += (right * c.x + up * c.y) * size; tint = mix(vec3(2.2, 0.5, 0.06), vec3(1.2, 0.16, 0.02), fract(seed * 7.0)) * (0.7 + 0.3 * sin(time * (1.0 + seed * 2.0) + seed * 30.0)); alpha = 0.9;
  }
  float far = distance(p, eye); if (kind > 0.5 && kind < 1.5) alpha *= smoothstep(0.6, 2.6, far);
  vTint = vec4(tint, alpha * min(on, 1.0)); vKind = vec3(kind, add, seed); vUV = corner;
  gl_Position = viewProjection * vec4(p, 1.0); if (on < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const FRAGMENT = `precision highp float;
varying vec2 vUV; varying vec4 vTint; varying vec3 vKind; uniform sampler2D noise; uniform float time;
void main() {
  if (vKind.x < 0.5) {
    vec2 p = vec2(vUV.x, vUV.y * 0.5 + 0.5); float t = time * 0.55 + vKind.z * 9.0;
    float n = texture2D(noise, vec2(p.x * 0.34 + vKind.z * 3.0, p.y * 0.42 - t)).r * 0.65 + texture2D(noise, vec2(p.x * 0.8 - vKind.z, p.y * 0.9 - t * 1.7)).r * 0.35;
    float shape = 1.0 - abs(p.x) / max(0.06, 0.92 * sqrt(max(p.y + 0.05, 0.0)) * pow(max(1.0 - p.y, 0.0), 0.62) * 1.7), body = smoothstep(0.0, 0.55, shape + (n - 0.55) * 1.5 - p.y * 0.35) * smoothstep(0.0, 0.05, p.y) * (1.0 - smoothstep(0.86, 1.0, p.y));
    if (body < 0.004) discard; float heat = clamp(body * 1.25 - p.y * 0.72 + n * 0.22, 0.0, 1.0);
    vec3 color = mix(vec3(0.62, 0.05, 0.008), mix(vec3(1.35, 0.3, 0.035), vec3(1.9, 0.92, 0.24), smoothstep(0.62, 1.0, heat)), smoothstep(0.08, 0.7, heat));
    float a = body * vTint.a; gl_FragColor = vec4(color * a, a * 0.42); return;
  }
  float r = length(vUV), a = 1.0 - smoothstep(0.1, 1.0, r);
  if (vKind.x < 1.5 || (vKind.x > 2.5 && vKind.x < 3.5)) { float n = texture2D(noise, vUV * 0.2 + vec2(vKind.z * 5.0, vKind.z * 3.0 - time * 0.03)).r; a *= smoothstep(0.25, 0.8, n + 0.3 * (1.0 - r)); } else a = pow(max(1.0 - r, 0.0), 1.6);
  a *= vTint.a; if (a < 0.003) discard; gl_FragColor = vec4(vTint.rgb * a, a * (1.0 - vKind.y));
}`;

export interface Blaze {
  readonly mesh: Mesh;
  /** Force de chaque feu, de 0 à 1. Au-delà de 0, il est dessiné. */
  readonly power: Record<FireId, number>;
  update(eye: Vector3, right: Vector3, up: Vector3, time: number, soot: readonly [number, number, number]): void;
}

export function createBlaze(scene: Scene, noise: Texture): Blaze {
  const rng = createRng(177), R = (a: number, b: number) => a + (b - a) * rng.next();
  const positions: number[] = [], grain: number[] = [], corner: number[] = [], indices: number[] = [];
  const add = (fire: FireId, kind: number, x: number, y: number, z: number, size: number, pace = 1) => {
    const first = positions.length / 3, seed = rng.next(), id = kind * 100 + FIRES.indexOf(fire);
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { positions.push(x, y, z); grain.push(id, seed, size, pace); corner.push(i, j); }
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  };
  /** `tall` : la hauteur d'une flamme, pour une largeur de 1. */
  const FLAME = 0, SMOKE = 1, SPARK = 2, STEAM = 3, EMBER = 4;
  const burn = (fire: FireId, count: number, at: () => readonly [number, number, number], low: number, high: number, tall = 2) => { for (let i = 0; i < count; i++) add(fire, FLAME, ...at(), R(low, high), tall * R(0.8, 1.2)); };

  // La chambre de leur mère : la porte ouverte sur le feu, puis ce qui gagne la pièce.
  const inner = ROOM.z;
  for (let i = 0; i < 5; i++) add('room', SMOKE, R(-3, 3), 2.2, R(-2, 2.4), R(1, 1.6), 0.4);
  burn('room', 10, () => [INNER.x + R(-0.5, 0.5), 0, inner - R(0.02, 0.2)], 0.45, 0.8, 3.1);
  burn('room', 5, () => [INNER.x + R(-0.75, 0.75), INNER.top - 0.25, inner - 0.12], 0.35, 0.6, 1.9);
  burn('room', 7, () => [R(4.0, 4.5), 0, rng.next() < 0.6 ? R(1.7, 3.2) : R(-2.6, -1.1)], 0.45, 0.75, 2.6);
  burn('room', 8, () => [R(-2.2, 1.7), rng.next() < 0.5 ? 1.88 : 2.45, 3.3], 0.3, 0.5, 1.7);
  // La fenêtre, là où la bougie est tombée.
  burn('room', 8, () => [WINDOW.x + R(-0.95, 0.95), R(0, 1) < 0.45 ? 0 : WINDOW.bottom, -inner + R(0.05, 0.25)], 0.35, 0.62, 2.2);
  for (let i = 0; i < 26; i++) add('room', SPARK, R(-2, 4), R(0.2, 1.4), R(0, 3.4), R(0.012, 0.03), R(0.6, 1.4));
  // La maison, vue de la cour : le toit d'abord.
  for (let i = 0; i < 12; i++) add('house', SMOKE, R(-4.5, 4.5), RIDGE - 1, R(-1, 2), R(2.4, 4), R(0.7, 1.2));
  burn('house', 44, () => { const z = R(-4.4, 2.6); return [R(-5.3, 5.3), RIDGE - Math.abs(z) * 0.95 - 0.45, z]; }, 0.8, 2.1, 1.8);
  burn('house', 12, () => [R(-5, 5), RIDGE - 0.6, R(-0.3, 0.3)], 1.4, 2.6, 1.9);
  burn('house', 8, () => [R(-5, 5), 3.1, R(-5, -4.7)], 0.5, 1, 1.7);
  for (let i = 0; i < 40; i++) add('house', SPARK, R(-5, 5), R(4, 7.6), R(-3, 2), R(0.025, 0.06), R(0.6, 1.3));
  // La rue : le feu a sauté sur le toit d'à côté, puis sur le suivant.
  for (const [x, z, y] of [[16.4, -9.5, 9.6], [16, -17, 5.4], [13, -29.4, 8.6]] as const) {
    for (let i = 0; i < 5; i++) add('street', SMOKE, x + R(-3, 2), y + 0.4, z + R(-3, 3), R(2, 3.4), R(0.7, 1.2));
    burn('street', 10, () => [x + R(-3.4, 1.4), y + R(-1.6, 1.4), z + R(-3, 3)], 0.7, 1.6, 1.9);
    for (let i = 0; i < 12; i++) add('street', SPARK, x + R(-4, 2), y + R(-1, 1), z + R(-3, 3), R(0.03, 0.06), R(0.6, 1.3));
  }
  // La vieille cathédrale : son toit prend, plus tard.
  const top = groundAt(PORCH.x, PORCH.z) + 11;
  for (let i = 0; i < 6; i++) add('porch', SMOKE, PORCH.x + R(-5, 5), top + 3, PORCH.z - R(2, 12), R(3, 4.6), R(0.6, 1.1));
  burn('porch', 16, () => { const x = R(-5, 5); return [PORCH.x + x, top + (5.4 - Math.abs(x)) * 1.15, PORCH.z - R(0.2, 9)]; }, 0.8, 1.9, 1.9);
  // Le second escalier, sous les braises : ce qui tombe de la nef.
  const [cx, steps] = [120, 9];
  for (let i = 0; i < 70; i++) { const t = rng.next(); add('stairs', EMBER, cx + R(-LADDER.half, LADDER.half), -4.3 - 2 * Math.ceil(t * steps) / steps + R(0.02, 0.07), LADDER.top + (LADDER.bottom - LADDER.top) * t, R(0.02, 0.055)); }
  for (const [x, z, s] of [[-0.78, -25.7, 0.5], [0.8, -26.8, 0.42], [-0.8, -28, 0.46], [2.9, -24.2, 0.8], [3.4, -22.9, 0.6], [-3.6, -24.4, 0.7]] as const) { const y = z > LADDER.top ? -4.3 : -4.3 + (z - LADDER.top) / (LADDER.bottom - LADDER.top) * (CELL.y + 4.3); for (let k = 0; k < 2; k++) add('stairs', FLAME, cx + x + R(-0.1, 0.1), y, z + R(-0.1, 0.1), s, 2); add('stairs', SMOKE, cx + x, y + 0.5, z, s * 1.5, 0.8); }
  for (let i = 0; i < 24; i++) add('stairs', SPARK, cx + R(-1.5, 1.5), -4.2, R(-28, -21), R(0.014, 0.03), R(0.5, 1.1));
  // La soupe du voisin, encore chaude.
  for (let i = 0; i < 9; i++) add('soup', STEAM, -5.98, NEIGHBOUR.y + 1.2, -31.55, R(0.05, 0.09));
  // L'aube : ce qui fume, ce qui rougeoie.
  for (const [x, y, z] of [[3.4, 0.2, 2.6], [-1.5, 0.3, -1], [-3.8, 0.4, -2], [2.2, 0.2, -5.6], [12.4, 5, -12], [12.6, 6, -29]] as const) add('ashes', SMOKE, x, y, z, R(0.9, 1.5), R(0.4, 0.7));
  for (let i = 0; i < 60; i++) { const a = R(0, 6.28), k = i % 3, [x, z] = [[3.2, 2.7], [-1.2, -1.2], [1.6, -5.2]][k]!; add('ashes', EMBER, x! + Math.cos(a) * R(0, 0.9), R(0.02, 0.1), z! + Math.sin(a) * R(0, 0.7), R(0.014, 0.04)); }
  burn('ashes', 5, () => [R(2.6, 3.9), 0, R(2.5, 3.2)], 0.2, 0.42, 1.8);

  const mesh = new Mesh('house-blaze', scene), data = new VertexData();
  Object.assign(data, { positions, indices });
  data.applyToMesh(mesh);
  mesh.setVerticesData('grain', new Float32Array(grain), false, 4);
  mesh.setVerticesData('corner', new Float32Array(corner), false, 2);
  const material = new ShaderMaterial('house-blaze', scene, { vertexSource: VERTEX, fragmentSource: FRAGMENT }, {
    attributes: ['position', 'grain', 'corner'], samplers: ['noise'], needAlphaBlending: true, uniforms: ['viewProjection', 'eye', 'right', 'up', 'time', 'power', 'soot'],
  });
  material.alphaMode = Constants.ALPHA_PREMULTIPLIED;
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.setTexture('noise', noise);
  mesh.material = material;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.freezeWorldMatrix();
  const power = Object.fromEntries(FIRES.map(id => [id, 0])) as Record<FireId, number>, levels = FIRES.map(() => 0);
  return {
    mesh, power,
    update(eye, right, up, time, soot) {
      let any = 0;
      FIRES.forEach((id, i) => { any += levels[i] = power[id]; });
      mesh.setEnabled(any > 0);
      if (any === 0) return;
      material.setVector3('eye', eye);
      material.setVector3('right', right);
      material.setVector3('up', up);
      material.setFloat('time', time);
      material.setFloats('power', levels);
      material.setArray3('soot', soot as unknown as number[]);
    },
  };
}
