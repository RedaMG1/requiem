import { Constants } from '@babylonjs/core/Engines/constants';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { createRng } from '../core/rng';
import { landAt, LOOKOUT, TOMBS } from './land';
import type { Weather } from './moods';

/**
 * Ce qui bouge sans qu'on y touche : feuilles qui tombent, graines dans l'air, oiseaux.
 * Un seul dessin, et c'est la carte graphique qui calcule les trajets.
 */
const LEAF = 0, SEED = 1, SOAR = 2, PERCH = 3;

const VERTEX = `precision highp float;
attribute vec3 position; attribute vec4 grain; attribute vec2 corner;
uniform mat4 viewProjection; uniform vec3 eye; uniform vec3 right; uniform vec3 up; uniform float time; uniform vec4 amount; uniform float flush; uniform vec4 mist; uniform vec3 above; uniform vec3 star; uniform vec4 fog;
varying vec2 vUV; varying vec4 vTint; varying float vKind;
void main() {
  float kind = grain.x, seed = grain.y, size = grain.z, pace = grain.w, on = 0.0, alpha = 1.0; vec3 p = position, tint = above; vec2 c = corner; vec3 side = right, rise = up;
  if (kind < 0.5) {
    // Une feuille : le volume suit l'œil, chacune y retombe sans fin.
    vec3 box = vec3(26.0, 9.0, 26.0); vec3 drift = vec3(time * 0.55 * pace, -time * (0.55 + 0.4 * seed), time * 0.2 * pace);
    p = eye + (fract(position + (drift - eye) / box) - 0.5) * box + vec3(sin(time * 0.9 * pace + seed * 30.0) * 0.5, 0.0, cos(time * 0.7 + seed * 17.0) * 0.4);
    float a = time * 2.3 * pace + seed * 9.0; side = vec3(cos(a), 0.4 * sin(a * 0.7), sin(a)); rise = vec3(-sin(a) * 0.5, 0.7, cos(a) * 0.5);
    tint = (above * 1.5 + star * 0.12) * mix(vec3(0.34, 0.14, 0.04), vec3(0.42, 0.3, 0.07), fract(seed * 7.0)); on = step(seed, amount.x); alpha = smoothstep(13.0, 9.0, distance(p, eye)) * smoothstep(0.6, 1.4, distance(p, eye));
  } else if (kind < 1.5) {
    vec3 box = vec3(14.0, 6.0, 14.0), drift = vec3(time * 0.16, sin(time * 0.2 + seed * 9.0) * 0.4, time * 0.09);
    p = eye + (fract(position + (drift - eye) / box) - 0.5) * box;
    tint = above * 0.5 + star * 0.07; on = step(seed, amount.y); alpha = 0.5 * smoothstep(7.0, 4.0, distance(p, eye)) * smoothstep(0.7, 1.6, distance(p, eye)) * (0.6 + 0.4 * sin(time * 0.8 + seed * 40.0));
  } else {
    // Un oiseau : deux ailes. En vol, il tourne haut ; posé, il attend, puis s'envole d'un coup.
    float beat, t = 0.0; vec3 ahead;
    if (kind < 2.5) {
      float a = time * 0.11 * pace + seed * 6.28, r = 26.0 + 22.0 * seed; vec3 at = vec3(cos(a) * r, 7.0 * sin(a * 1.7 + seed * 5.0), sin(a) * r * 0.7);
      p = position + at; ahead = normalize(vec3(-sin(a), 0.25 * cos(a * 1.7), cos(a) * 0.7)); beat = sin(time * 9.0 * pace + seed * 30.0) * smoothstep(-0.25, 0.35, sin(time * 0.6 + seed * 20.0)); on = step(fract(seed * 13.7), amount.z);
    } else {
      t = max(flush - seed * 0.55, 0.0); ahead = normalize(vec3(-0.55 + seed * 0.9, 0.0, -1.0));
      p = position + ahead * (t * 5.5 + t * t * 0.7) + vec3(sin(t * 2.4 + seed * 20.0) * 0.8 * min(t, 1.0), t * 2.6 + min(t, 1.2) * 1.1, 0.0);
      beat = t > 0.0 ? sin(time * 24.0 + seed * 30.0) : -0.95; on = 1.0 - smoothstep(9.0, 12.0, t); size *= t > 0.0 ? 1.0 : 0.72;
    }
    vec3 across = normalize(cross(ahead, vec3(0.0, 1.0, 0.0)));
    // corner.x : bout de l'aile, ou corps ; corner.y : avant, arrière.
    p += across * corner.x * size * (1.0 - 0.25 * abs(beat)) + vec3(0.0, abs(corner.x) * beat * size * 0.75, 0.0) + ahead * corner.y * size; side = rise = vec3(0.0); tint = above * 0.07;
  }
  p += (side * c.x + rise * c.y) * size * step(kind, 1.5);
  float f = 1.0 - exp(-pow(distance(p, eye) * fog.a, 2.0)); vTint = vec4(mix(tint, fog.rgb, kind > 1.5 ? f : 0.0), alpha * on); vUV = corner; vKind = kind;
  gl_Position = viewProjection * vec4(p, 1.0); if (on < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const FRAGMENT = `precision highp float;
varying vec2 vUV; varying vec4 vTint; varying float vKind;
void main() {
  float a = vTint.a;
  if (vKind < 0.5) a *= step(abs(vUV.x) * 1.25 + vUV.y * vUV.y * 0.75, 0.8);
  else if (vKind < 1.5) a *= 1.0 - smoothstep(0.1, 1.0, length(vUV));
  if (a < 0.01) discard;
  gl_FragColor = vec4(vTint.rgb * a, a);
}`;

export interface Life {
  readonly mesh: Mesh;
  /** Feuilles, graines, oiseaux : des parts de 0 à 1. */
  set(leaves: number, seeds: number, birds: number): void;
  /** Le joueur approche : les oiseaux posés s'envolent, une seule fois. Rend vrai à cet instant. */
  startle(x: number, z: number): boolean;
  reset(): void;
  update(eye: { x: number; y: number; z: number }, right: { x: number; y: number; z: number }, up: { x: number; y: number; z: number }, dt: number, time: number): void;
  weather(now: Weather['now']): void;
}

/** Où les oiseaux attendent : sur le promontoire, et près des tertres. */
const PERCHES = [{ x: LOOKOUT.x, z: LOOKOUT.z - 1.5, r: 7.5, n: 9 }, { x: TOMBS.x, z: TOMBS.z, r: 6.5, n: 6 }] as const;

export function createLife(scene: Scene): Life {
  const rng = createRng(83), R = (a: number, b: number) => a + (b - a) * rng.next(), positions: number[] = [], grain: number[] = [], corner: number[] = [], indices: number[] = [];
  const add = (kind: number, x: number, y: number, z: number, size: number, shape: readonly (readonly [number, number])[], faces: readonly number[]) => {
    const first = positions.length / 3, seed = rng.next(), pace = R(0.7, 1.35);
    for (const [i, j] of shape) { positions.push(x, y, z); grain.push(kind, seed, size, pace); corner.push(i, j); }
    for (const f of faces) indices.push(first + f);
  };
  const square = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const, wings = [[0, 0.55], [0, -0.5], [-1.1, -0.1], [1.1, -0.1], [-0.5, 0.18], [0.5, 0.18], [0, -0.95]] as const, pair = [0, 4, 1, 4, 2, 1, 0, 1, 5, 5, 1, 3, 1, 6, 1];
  for (let i = 0; i < 70; i++) add(LEAF, rng.next(), rng.next(), rng.next(), R(0.035, 0.06), square, [0, 1, 2, 0, 2, 3]);
  for (let i = 0; i < 90; i++) add(SEED, rng.next(), rng.next(), rng.next(), R(0.007, 0.014), square, [0, 1, 2, 0, 2, 3]);
  for (let i = 0; i < 16; i++) add(SOAR, R(-14, 14), 58 + R(-6, 6), 170 + R(-20, 20), R(0.5, 0.75), wings, pair);
  for (const { x, z, n } of PERCHES) for (let i = 0; i < n; i++) { const px = x + R(-3.4, 3.4), pz = z + R(-3.6, 1.8); add(PERCH, px, landAt(px, pz) + 0.17, pz, R(0.2, 0.27), wings, pair); }
  const mesh = new Mesh('life', scene), data = new VertexData();
  Object.assign(data, { positions, indices });
  data.applyToMesh(mesh);
  mesh.setVerticesData('grain', new Float32Array(grain), false, 4);
  mesh.setVerticesData('corner', new Float32Array(corner), false, 2);
  const material = new ShaderMaterial('life', scene, { vertexSource: VERTEX, fragmentSource: FRAGMENT }, { attributes: ['position', 'grain', 'corner'], uniforms: ['viewProjection', 'eye', 'right', 'up', 'time', 'amount', 'flush', 'mist', 'above', 'star', 'fog'], needAlphaBlending: true });
  material.alphaMode = Constants.ALPHA_PREMULTIPLIED;
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  mesh.material = material;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.freezeWorldMatrix();
  const want = [0, 0, 0, 0], amount = [0, 0, 0, 0];
  let flush = 0, flown = false;
  return {
    mesh,
    set(leaves, seeds, birds) { want[0] = leaves; want[1] = seeds; want[2] = birds; },
    startle(x, z) {
      if (flown || !PERCHES.some(p => Math.hypot(x - p.x, z - p.z) < p.r)) return false;
      return (flown = true);
    },
    reset() { flush = 0; flown = false; },
    update(eye, right, up, dt, time) {
      for (let i = 0; i < 3; i++) amount[i]! += (want[i]! - amount[i]!) * Math.min(1, dt * 0.5);
      if (flown && flush < 20) flush += dt;
      material.setVector3('eye', eye as never); material.setVector3('right', right as never); material.setVector3('up', up as never);
      material.setFloat('time', time); material.setFloat('flush', flush); material.setArray4('amount', amount);
    },
    weather(now) {
      const list = (v: Float32Array) => v as unknown as number[];
      material.setArray4('mist', list(now.mist)); material.setArray3('above', list(now.above)); material.setArray3('star', list(now.star)); material.setArray4('fog', list(now.fog));
    },
  };
}
