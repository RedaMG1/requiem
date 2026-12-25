import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Constants } from '@babylonjs/core/Engines/constants';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import type { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import type { Weapon } from './weapons';

/** Le tranchant d'une arme : de sa base à sa pointe, dans le repère de `node`. */
export type Edge = Pick<Weapon, 'node' | 'base' | 'tip'>;

export interface Trail {
  /** Laisse une traînée pendant `ms`, dans cette couleur. */
  start(ms: number, color: Color3): void;
  update(dtMs: number): void;
  clear(): void;
}

/** Positions gardées, et points intermédiaires ajoutés entre deux pour arrondir la courbe. */
const SAMPLES = 14;
const SMOOTH = 4;
const ROWS = (SAMPLES - 1) * SMOOTH + 1;
/** Une position s'efface en ce temps. */
const FADE_MS = 210;

const VERTEX = `
precision highp float;
attribute vec3 position; attribute vec2 uv;
uniform mat4 viewProjection;
varying vec2 vUV;
void main() { vUV = uv; gl_Position = viewProjection * vec4(position, 1.0); }`;

const FRAGMENT = `
precision highp float;
varying vec2 vUV;
uniform vec3 color; uniform float strength;
void main() {
  // x : du milieu de la lame à la pointe. y : fraîcheur, 1 contre la lame.
  float edge = smoothstep(0.0, 0.85, vUV.x) * (1.0 - smoothstep(0.97, 1.0, vUV.x));
  float hot = smoothstep(0.72, 0.98, vUV.x);
  float fresh = vUV.y * vUV.y;
  gl_FragColor = vec4((color * (edge * edge * 0.34 + hot * 0.9) + vec3(1.0, 0.9, 0.74) * hot * hot * 0.7) * fresh * strength, 1.0);
}`;

const spline = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

/** Ruban de lumière derrière une lame, tiré entre deux points de l'arme. */
export function createTrail(scene: Scene, name: string, weapon: Edge, strength: number): Trail {
  const positions = new Float32Array(ROWS * 2 * 3);
  const uvs = new Float32Array(ROWS * 2 * 2);
  const indices: number[] = [];
  for (let r = 0; r < ROWS - 1; r++) indices.push(r * 2, r * 2 + 1, r * 2 + 2, r * 2 + 1, r * 2 + 3, r * 2 + 2);
  const mesh = new Mesh(`${name}-trail`, scene);
  const data = new VertexData();
  data.positions = positions;
  data.uvs = uvs;
  data.indices = indices;
  data.applyToMesh(mesh, true);
  const material = new ShaderMaterial('trail', scene, { vertexSource: VERTEX, fragmentSource: FRAGMENT }, {
    attributes: ['position', 'uv'], uniforms: ['viewProjection', 'color', 'strength'], needAlphaBlending: true,
  });
  material.alphaMode = Constants.ALPHA_ADD;
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.setFloat('strength', strength);
  mesh.material = material;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.isPickable = false;
  mesh.setEnabled(false);

  /** Du plus récent au plus ancien : base x y z, pointe x y z, âge. */
  const samples = new Float32Array(SAMPLES * 7);
  const base = new Vector3();
  const tip = new Vector3();
  let count = 0;
  let left = 0;

  const record = () => {
    const world = weapon.node.computeWorldMatrix(true);
    Vector3.TransformCoordinatesToRef(weapon.base, world, base);
    Vector3.TransformCoordinatesToRef(weapon.tip, world, tip);
    samples.copyWithin(7, 0, (SAMPLES - 1) * 7);
    samples[0] = base.x; samples[1] = base.y; samples[2] = base.z;
    samples[3] = tip.x; samples[4] = tip.y; samples[5] = tip.z;
    samples[6] = 0;
    count = Math.min(SAMPLES, count + 1);
  };
  const at = (row: number, k: number) => samples[Math.min(count - 1, Math.max(0, row)) * 7 + k]!;

  const draw = () => {
    for (let r = 0; r < ROWS; r++) {
      const row = Math.floor(r / SMOOTH);
      const t = (r % SMOOTH) / SMOOTH;
      for (let k = 0; k < 6; k++) positions[r * 6 + k] = spline(at(row - 1, k), at(row, k), at(row + 1, k), at(row + 2, k), t);
      const age = at(row, 6) + (at(row + 1, 6) - at(row, 6)) * t;
      const fresh = row >= count - 1 ? 0 : Math.max(0, 1 - age / FADE_MS);
      uvs[r * 4] = 0;
      uvs[r * 4 + 1] = fresh;
      uvs[r * 4 + 2] = 1;
      uvs[r * 4 + 3] = fresh;
    }
    mesh.getVertexBuffer(VertexBuffer.PositionKind)!.update(positions);
    mesh.getVertexBuffer(VertexBuffer.UVKind)!.update(uvs);
  };

  return {
    start(ms, color) {
      if (left <= 0) count = 0;
      left = ms;
      material.setColor3('color', color);
    },
    update(dtMs) {
      if (count === 0 && left <= 0) return;
      // Image figée : le ruban reste tel quel.
      if (dtMs <= 0) return;
      for (let i = 0; i < count; i++) samples[i * 7 + 6]! += dtMs;
      left -= dtMs;
      if (left > 0) record();
      while (count > 0 && at(count - 1, 6) > FADE_MS) count -= 1;
      mesh.setEnabled(count > 1);
      if (count > 1) draw();
    },
    clear() {
      left = count = 0;
      mesh.setEnabled(false);
    },
  };
}
