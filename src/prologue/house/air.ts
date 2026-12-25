import { Constants } from '@babylonjs/core/Engines/constants';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import type { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { createRng } from '../../core/rng';
import { HEARTH, SPILL, TREE, WINDOW } from './layout';

/** Tout ce qui flotte, en un seul dessin. La carte graphique calcule les trajets : rien à faire à chaque image. */
export const AIR = { mote: 0, leaf: 1, dust: 2, mist: 3, wick: 4, straw: 5, ember: 6, smoke: 7, flame: 8, blade: 9 } as const;

const VERTEX = `precision highp float;
attribute vec3 position; attribute vec4 grain; attribute vec2 corner;
uniform mat4 viewProjection; uniform vec3 eye; uniform vec3 right; uniform vec3 up; uniform float time;
uniform vec4 amount; uniform vec4 more; uniform vec3 wick; uniform float tear; uniform vec4 zone; uniform vec3 sunlit; uniform vec3 fogged; uniform vec3 candleGlow; uniform vec4 fires;
varying vec2 vUV; varying vec4 vTint; varying vec2 vKind;
void main() {
  float kind = grain.x, seed = grain.y, size = grain.z, pace = grain.w, on = 0.0; vec3 p = position, tint = sunlit; vec2 c = corner; float alpha = 1.0, add = 0.0, spin = seed * 6.28;
  vec3 side = right, rise = up;
  if (kind < 0.5) {                                     // Poussières dans la lumière
    p = zone.xyz + (fract(position + vec3(time * 0.011 * pace, -time * 0.008, time * 0.007) + 0.02 * sin(time * 0.4 + seed * 20.0)) - 0.5) * zone.w * vec3(1.0, 0.5, 1.0);
    float d = distance(p, wick); vec3 warm = candleGlow / (0.35 + d * d);
    tint = sunlit * (0.35 + 0.65 * sin(time * 0.7 + seed * 40.0)) + warm; on = amount.x; add = 1.0;
    alpha = smoothstep(0.5, 1.6, distance(p, eye)) * 0.55;
  } else if (kind < 1.5) {                              // Feuilles qui tombent
    float t = fract(time * 0.05 * pace + seed);
    p.y = mix(position.y, 0.02, t); p.x += sin(time * 0.9 * pace + seed * 30.0) * 0.5 + t * 2.6; p.z += cos(time * 0.7 + seed * 17.0) * 0.4 + t * 1.2;
    float a = time * 2.2 * pace + seed * 9.0; side = vec3(cos(a), 0.4 * sin(a * 0.7), sin(a)); rise = vec3(-sin(a) * 0.5, 0.7, cos(a) * 0.5);
    on = amount.y; tint *= mix(vec3(0.34, 0.13, 0.03), vec3(0.42, 0.29, 0.05), fract(seed * 7.0)); alpha = smoothstep(0.0, 0.04, t) * (1.0 - smoothstep(0.93, 1.0, t));
  } else if (kind < 2.5) {                              // Nuages de poussière quand tout s'effondre
    float grow = 1.0 + 0.25 * sin(time * 0.3 + seed * 11.0);
    p += vec3(sin(time * 0.21 + seed * 9.0) * 0.6, 0.25 * sin(time * 0.17 + seed * 5.0) + 0.5 * (1.0 - amount.z), -time * 0.0); size *= grow;
    on = amount.z * smoothstep(seed * 0.45, seed * 0.45 + 0.18, tear); tint = fogged * 1.25; alpha = 0.34;
  } else if (kind < 3.5) {                              // Nappes de brume
    p.x += sin(time * 0.05 + seed * 12.0) * 2.0; p.z += cos(time * 0.04 + seed * 7.0) * 1.4;
    c.y *= 0.3; side = right; rise = vec3(0.0, 1.0, 0.0); on = amount.w; tint = fogged; alpha = 0.24 * smoothstep(1.5, 6.0, distance(p, eye));
  } else if (kind < 4.5) {                              // Le filet de fumée d'une bougie soufflée
    float t = fract(seed + time * 0.32), age = more.x; float bend = sin(t * 7.0 - time * 1.3) * 0.05 * t + sin(t * 3.0 + time * 0.6) * 0.09 * t;
    p = wick + vec3(bend, t * 1.25, bend * 0.6); size *= 0.35 + t * 1.6; c *= vec2(0.55, 2.1); rise = vec3(0.0, 1.0, 0.0);
    on = age; tint = fogged * 0.9 + sunlit * 0.1; alpha = 0.3 * (1.0 - t) * smoothstep(0.0, 0.05, t);
  } else if (kind < 5.5) {                              // Brins de paille arrachés
    float t = clamp((tear - 0.12 - seed * 0.5) * 3.2, 0.0, 1.0), a = time * 4.0 * pace + seed * 20.0;
    p.y = mix(position.y, 0.03, t * t); p.x += sin(seed * 90.0) * t * 1.6; p.z += (cos(seed * 70.0) - 0.4) * t * 2.4;
    a = mix(a, seed * 20.0, step(0.999, t)); side = vec3(cos(a), 0.3 * sin(a) * (1.0 - t), sin(a)); rise = vec3(-sin(a), 0.0, cos(a)) * 0.05;
    on = more.y * step(0.001, t); tint = fogged * mix(vec3(1.3, 1.05, 0.65), vec3(0.75, 0.6, 0.38), step(0.999, t)); alpha = 1.0;
  } else if (kind < 6.5) {                              // Braises
    on = (pace > 1.9 ? fires.z : more.z) * (0.75 + 0.25 * sin(time * (1.3 + pace) + seed * 30.0)); tint = mix(vec3(1.6, 0.26, 0.03), vec3(2.6, 0.9, 0.16), fract(seed * 5.0)); add = 1.0; alpha = 0.8;
  } else if (kind > 8.5) {                              // Lames de lune par les fentes des volets
    float h = corner.y * 0.5 + 0.5; p += vec3(0.351, -0.488, 0.80) * h * pace + vec3(0.0, corner.x * size, 0.0); c = vec2(0.0); on = fires.w; tint = vec3(0.24, 0.34, 0.52); add = 1.0; alpha = 0.55;
  } else if (kind > 7.5) {                              // Flammes : celle de la table suit la mèche
    float t = time + seed * 40.0, flicker = 0.86 + 0.09 * sin(t * 9.0) + 0.05 * sin(t * 23.0 + seed * 7.0), h = corner.y * 0.5 + 0.5;
    on = pace < 0.5 ? fires.x : pace < 1.5 ? fires.y : fires.z; if (pace < 0.5) p = wick;
    p += right * (corner.x * 0.18 + h * h * 0.1 * sin(t * 3.1)) * on * size + vec3(0.0, (h - 0.06) * 0.5 * on * flicker * size, 0.0); c = vec2(0.0); tint = vec3(flicker);
  } else {                                              // Fumée de la cheminée
    float t = fract(seed + time * 0.045); p += vec3(t * 2.6 + sin(t * 5.0 + time * 0.3) * 0.3, t * 5.0, t * 1.1); size *= 0.4 + t * 1.9;
    on = more.w; tint = fogged; alpha = 0.24 * smoothstep(0.0, 0.1, t) * (1.0 - t);
  }
  p += (side * c.x + rise * c.y) * size * step(0.002, on);
  // La brume et la poussière se posent sur le sol sans le couper.
  if (kind > 1.5 && kind < 3.5) { alpha *= smoothstep(0.02, 0.7, p.y); p.y = max(p.y, 0.02); }
  vTint = vec4(tint, alpha * min(on, 1.0)); vKind = vec2(kind, add); vUV = corner; if (kind > 1.5 && kind < 3.5) vUV += vec2(seed * 9.0, seed * 4.0) * 0.0;
  gl_Position = viewProjection * vec4(p, 1.0);
  if (on <= 0.002) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const FRAGMENT = `precision highp float;
varying vec2 vUV; varying vec4 vTint; varying vec2 vKind; uniform sampler2D noise; uniform float time;
void main() {
  if (vKind.x > 8.5) {
    float h = vUV.y * 0.5 + 0.5, dusty = texture2D(noise, vec2(vUV.x * 0.12, h * 0.5) + vec2(time * 0.008, -time * 0.005)).r;
    float a = (1.0 - smoothstep(0.55, 1.0, abs(vUV.x))) * smoothstep(0.0, 0.06, h) * pow(1.0 - h, 0.8) * (0.35 + 0.9 * dusty) * vTint.a;
    gl_FragColor = vec4(vTint.rgb * a, 0.0); return;
  }
  if (vKind.x > 7.5) {
    vec2 p = vec2(vUV.x, vUV.y * 0.5 + 0.5); float y = clamp((p.y - 0.06) / 0.78, 0.0, 1.0), width = 0.78 * sqrt(y) * pow(1.0 - y, 0.85);
    float body = (1.0 - smoothstep(width * 0.45, width + 0.03, abs(p.x))) * step(0.06, p.y), halo = exp(-dot(vec2(p.x, (p.y - 0.36) * 1.5), vec2(p.x, (p.y - 0.36) * 1.5)) * 5.5);
    float edge = (1.0 - smoothstep(0.75, 1.0, abs(p.x))) * smoothstep(0.0, 0.08, p.y) * (1.0 - smoothstep(0.9, 1.0, p.y));
    vec3 core = mix(vec3(1.0, 0.42, 0.10), vec3(1.0, 0.86, 0.55), body * (1.0 - smoothstep(0.1, 0.75, p.y)));
    gl_FragColor = vec4((core * body * 3.2 + vec3(1.0, 0.36, 0.08) * halo * 0.3 * edge) * vTint.a * vTint.r, 0.0); return;
  }
  float r = length(vUV), a = 1.0 - smoothstep(0.15, 1.0, r);
  if (vKind.x > 0.5 && vKind.x < 1.5) a = step(abs(vUV.x) * 1.25 + vUV.y * vUV.y * 0.75, 0.8);
  else if (vKind.x > 4.5 && vKind.x < 5.5) a = 1.0;
  else if (vKind.x > 1.5) { float n = texture2D(noise, vUV * 0.21 + vKind.x * 0.13 + vec2(time * 0.006, -time * 0.004)).r; a *= smoothstep(0.18, 0.8, n + 0.25 * (1.0 - r)); if (vKind.x > 5.5 && vKind.x < 6.5) a = pow(max(1.0 - r, 0.0), 1.6); }
  a *= vTint.a; if (a < 0.003) discard;
  gl_FragColor = vec4(vTint.rgb * a, a * (1.0 - vKind.y));
}`;

export function createAir(scene: Scene, noise: Texture): { mesh: Mesh; material: ShaderMaterial } {
  const rng = createRng(81), R = (a: number, b: number) => a + (b - a) * rng.next();
  const positions: number[] = [], grain: number[] = [], corner: number[] = [], indices: number[] = [];
  const add = (kind: number, x: number, y: number, z: number, size: number, pace = R(0.6, 1.4), seed = rng.next()) => {
    const first = positions.length / 3;
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { positions.push(x, y, z); grain.push(kind, seed, size, pace); corner.push(i, j); }
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  };
  // La brume d'abord, puis ce qui passe devant.
  for (let i = 0; i < 16; i++) add(AIR.mist, R(-15, 15), R(0.3, 0.9), R(-24, 5), R(3.5, 6.5));
  for (let i = 0; i < 10; i++) add(AIR.smoke, 4.7, 9.1, HEARTH.z, R(0.5, 0.7), 1, i / 10);
  for (let i = 0; i < 40; i++) add(AIR.dust, R(-4.4, 4.4), R(0.3, 3.6) * R(0.4, 1), i % 3 ? R(-6.5, -2.2) : R(-3, 3), R(1.1, 2.4));
  for (let i = 0; i < 170; i++) add(AIR.mote, rng.next(), rng.next(), rng.next(), R(0.006, 0.014));
  for (let i = 0; i < 26; i++) add(AIR.leaf, TREE.x + R(-2.6, 2.6), R(2.2, 4.6), TREE.z + R(-2.6, 2.6), R(0.045, 0.075));
  for (let i = 0; i < 16; i++) add(AIR.wick, 0, 0, 0, 0.045, 1, i / 16);
  for (let i = 0; i < 110; i++) add(AIR.straw, R(-4.4, 4.4), R(3.4, 6), R(-3.8, 3.2), R(0.05, 0.13));
  for (let i = 0; i < 44; i++) add(AIR.ember, HEARTH.x + R(0.14, 0.6), R(0.13, 0.3), HEARTH.z + R(-0.42, 0.42), R(0.015, 0.05));
  add(AIR.flame, 0, 0, 0, 0.3, 0, 0.13);
  for (const [x, y, z, size] of [[0.3, 0.27, 0.05, 0.72], [0.4, 0.24, -0.2, 0.55], [0.4, 0.24, 0.25, 0.5], [0.22, 0.24, -0.08, 0.4], [0.44, 0.27, 0.1, 0.62]] as const) add(AIR.flame, HEARTH.x + x, y, HEARTH.z + z, size, 1);
  for (let i = 0; i < 34; i++) { const a = R(0, 6.28), r = Math.sqrt(rng.next()) * (i % 4 ? 0.42 : 0.95); add(AIR.ember, SPILL.x + Math.cos(a) * r * 0.9, R(0.02, i % 4 ? 0.2 : 0.05), SPILL.z + Math.sin(a) * r, R(0.014, 0.045), 2); }
  for (const [x, z, size] of [[0, 0, 0.95], [0.14, -0.16, 0.7], [-0.16, 0.14, 0.62], [0.1, 0.22, 0.5], [-0.24, -0.1, 0.42], [-0.3, -0.42, 0.34]] as const) add(AIR.flame, SPILL.x + x, 0.12, SPILL.z + z, size, 2);
  for (const [x, y, tall] of [[-1.5, 2.1, 0.5], [-1.05, 2.02, 0.58], [-0.62, 2.12, 0.46]] as const) add(AIR.blade, WINDOW.x + 1.05 + x, y, -3.5, tall, 4.2, 0);
  const mesh = new Mesh('house-air', scene), data = new VertexData();
  Object.assign(data, { positions, indices });
  data.applyToMesh(mesh);
  mesh.setVerticesData('grain', new Float32Array(grain), false, 4);
  mesh.setVerticesData('corner', new Float32Array(corner), false, 2);
  const material = new ShaderMaterial('house-air', scene, { vertexSource: VERTEX, fragmentSource: FRAGMENT }, {
    attributes: ['position', 'grain', 'corner'], samplers: ['noise'], needAlphaBlending: true,
    uniforms: ['viewProjection', 'eye', 'right', 'up', 'time', 'amount', 'more', 'wick', 'tear', 'zone', 'sunlit', 'fogged', 'candleGlow', 'fires'],
  });
  material.alphaMode = Constants.ALPHA_PREMULTIPLIED;
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.setTexture('noise', noise);
  mesh.material = material;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.freezeWorldMatrix();
  return { mesh, material };
}
