import { Constants } from '@babylonjs/core/Engines/constants';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
// Nos shaders incluent ces deux morceaux : sans ces imports, Babylon irait les chercher sur le réseau.
import '@babylonjs/core/Shaders/ShadersInclude/instancesDeclaration';
import '@babylonjs/core/Shaders/ShadersInclude/instancesVertex';
import type { Scene } from '@babylonjs/core/scene';
import type { Rng } from '../core/rng';
import { createMaterial } from './materials';

export const CANDLE_COUNT = 100;

/** Nombre de bougies allumées pour les PV restants de l'équipe. */
export function candlesLit(teamHp: number, teamMax: number): number {
  if (teamHp <= 0) return 0;
  if (teamHp >= teamMax) return CANDLE_COUNT;
  return Math.min(CANDLE_COUNT - 1, Math.ceil((teamHp / teamMax) * CANDLE_COUNT));
}

export interface CandleField {
  /** Allume ou éteint progressivement jusqu'au nombre voulu. */
  setLit(count: number): void;
  /** Éteint tout d'un coup, pour qu'elles se rallument une à une. */
  snuff(): void;
  /** Part de lumière encore présente, de 0 à 1. */
  readonly glow: number;
  readonly flames: Mesh;
  readonly wax: Mesh;
  /** Renvoie tout à la carte graphique, quand elle a perdu la mémoire. */
  restore(): void;
  update(dtMs: number, nowMs: number): void;
}

/** Une flamme met ce temps à mourir ou à renaître. */
const FADE_MS = 450;
/** Délai entre deux bougies soufflées. */
const STAGGER_MS = 35;

const VERTEX_HEAD = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
attribute float life;
attribute float phase;
uniform mat4 viewProjection;
uniform float time;
varying vec2 vUV;
varying float vLife;
varying float vFlicker;
#include<instancesDeclaration>
`;

export const FLAME_VERTEX = `${VERTEX_HEAD}
uniform vec3 cameraRight;
uniform float size;
void main() {
  #include<instancesVertex>
  vec3 base = (finalWorld * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float t = time * 0.001 + phase * 40.0;
  vFlicker = 0.86 + 0.09 * sin(t * 9.0) + 0.05 * sin(t * 23.0 + phase * 7.0);
  float tall = life * vFlicker * size;
  float bend = (position.y + 0.5) * (position.y + 0.5) * 0.10 * sin(t * 3.1);
  vec3 p = base + cameraRight * (position.x * 0.36 + bend) * life * size + vec3(0.0, (position.y + 0.44) * 0.5 * tall, 0.0);
  gl_Position = viewProjection * vec4(p, 1.0);
  vUV = uv; vLife = life;
}`;

export const FLAME_FRAGMENT = `
precision highp float;
varying vec2 vUV; varying float vLife; varying float vFlicker;
void main() {
  vec2 p = vec2((vUV.x - 0.5) * 2.0, vUV.y);
  float y = clamp((p.y - 0.06) / 0.78, 0.0, 1.0);
  float width = 0.78 * sqrt(y) * pow(1.0 - y, 0.85);
  float body = (1.0 - smoothstep(width * 0.45, width + 0.03, abs(p.x))) * step(0.06, p.y);
  float halo = exp(-dot(vec2(p.x, (p.y - 0.36) * 1.5), vec2(p.x, (p.y - 0.36) * 1.5)) * 5.5);
  float edge = (1.0 - smoothstep(0.75, 1.0, abs(p.x))) * smoothstep(0.0, 0.08, vUV.y) * (1.0 - smoothstep(0.9, 1.0, vUV.y));
  vec3 core = mix(vec3(1.0, 0.42, 0.10), vec3(1.0, 0.86, 0.55), body * (1.0 - smoothstep(0.1, 0.75, p.y)));
  vec3 color = core * body * 2.6 + vec3(1.0, 0.36, 0.08) * halo * 0.28 * edge;
  gl_FragColor = vec4(color * vLife * vFlicker, 1.0);
}`;

export const POOL_VERTEX = `${VERTEX_HEAD}
void main() {
  #include<instancesVertex>
  float t = time * 0.001 + phase * 40.0;
  vFlicker = 0.9 + 0.1 * sin(t * 7.0);
  gl_Position = viewProjection * finalWorld * vec4(position, 1.0);
  vUV = uv; vLife = life;
}`;

export const POOL_FRAGMENT = `
precision highp float;
varying vec2 vUV; varying float vLife; varying float vFlicker;
void main() {
  float d = length(vUV - 0.5) * 2.0;
  float glow = pow(max(0.0, 1.0 - d), 2.4);
  gl_FragColor = vec4(vec3(1.0, 0.40, 0.12) * glow * 0.30 * vLife * vFlicker, 1.0);
}`;

export function glowMaterial(scene: Scene, name: string, vertexSource: string, fragmentSource: string): ShaderMaterial {
  const material = new ShaderMaterial(
    name,
    scene,
    { vertexSource, fragmentSource },
    { attributes: ['position', 'uv', 'life', 'phase'], uniforms: ['world', 'viewProjection', 'time', 'cameraRight', 'size'], needAlphaBlending: true },
  );
  material.alphaMode = Constants.ALPHA_ADD;
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  return material;
}

export const createWaxMaterial = (scene: Scene) =>
  createMaterial(scene, 'wax', { color: new Color3(0.5, 0.36, 0.22), roughness: 0.7, emissive: new Color3(0.05, 0.02, 0.006) });

/** Oriente les flammes vers la caméra et les fait vaciller. */
function animateFlames(material: ShaderMaterial, scene: Scene, nowMs: number): void {
  material.setFloat('time', nowMs);
  material.setVector3('cameraRight', scene.activeCamera?.getDirection(Vector3.Right()) ?? Vector3.Right());
}

export interface Flames {
  readonly mesh: Mesh;
  /** Place une flamme et règle sa taille, de 0 à 1. */
  set(index: number, x: number, y: number, z: number, life: number): void;
  restore(): void;
  update(nowMs: number): void;
}

/** Flammes libres, déplaçables une par une. */
export function createFlames(scene: Scene, count: number, size: number): Flames {
  const mesh = CreatePlane('flames', { size: 1 }, scene);
  const material = glowMaterial(scene, 'flames', FLAME_VERTEX, FLAME_FRAGMENT);
  material.setFloat('size', size);
  mesh.material = material;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.isPickable = false;
  const matrices = new Float32Array(count * 16);
  const life = new Float32Array(count);
  for (let i = 0; i < count; i++) Matrix.IdentityReadOnly.copyToArray(matrices, i * 16);
  mesh.thinInstanceSetBuffer('matrix', matrices, 16, false);
  mesh.thinInstanceSetBuffer('life', life, 1, false);
  mesh.thinInstanceSetBuffer('phase', Float32Array.from({ length: count }, (_, i) => (i * 0.37) % 1), 1, true);
  let dirty = true;
  return {
    mesh,
    set(index, x, y, z, value) {
      matrices.set([x, y, z], index * 16 + 12);
      life[index] = value;
      dirty = true;
    },
    restore() {
      dirty = true;
    },
    update(nowMs) {
      animateFlames(material, scene, nowMs);
      if (!dirty) return;
      dirty = false;
      mesh.thinInstanceBufferUpdated('matrix');
      mesh.thinInstanceBufferUpdated('life');
    },
  };
}

/** La couronne met ce temps à s'éteindre, d'un bord à l'autre. */
export const CROWN_SNUFF_MS = 2200;
const CROWN_FADE_MS = 260;

/** Vie de la flamme `index` sur `count`, `sinceMs` après le coup fatal. */
export function crownLife(index: number, count: number, sinceMs: number): number {
  const starts = (index / Math.max(1, count - 1)) * (CROWN_SNUFF_MS - CROWN_FADE_MS);
  return Math.min(1, Math.max(0, 1 - (sinceMs - starts) / CROWN_FADE_MS));
}

export interface Crown {
  readonly flames: Mesh;
  /** Éteint les flammes une à une. */
  snuff(): void;
  light(): void;
  restore(): void;
  setEnabled(on: boolean): void;
  update(dtMs: number, nowMs: number): void;
}

/** Petites bougies fixées sur un personnage : elles bougent avec lui. */
export function createCrown(scene: Scene, parent: TransformNode, points: readonly Vector3[], size: number): Crown {
  const wax = CreateCylinder('crownWax', { height: 0.2, diameterTop: 0.07, diameterBottom: 0.09, tessellation: 7 }, scene);
  wax.material = createWaxMaterial(scene);
  const matrices = new Float32Array(points.length * 16);
  points.forEach((p, i) => Matrix.Translation(p.x, p.y + 0.1, p.z).copyToArray(matrices, i * 16));
  wax.parent = parent;
  wax.thinInstanceSetBuffer('matrix', matrices, 16, true);
  wax.alwaysSelectAsActiveMesh = true;
  wax.isPickable = false;
  const flames = createFlames(scene, points.length, size);
  flames.mesh.parent = parent;
  /** Temps depuis l'extinction. `null` : tout brûle. */
  let dying: number | null = null;
  const show = () => points.forEach((p, i) => flames.set(i, p.x, p.y + 0.2, p.z, dying === null ? 1 : crownLife(i, points.length, dying)));
  show();
  return {
    flames: flames.mesh,
    restore: flames.restore,
    setEnabled(on) {
      wax.setEnabled(on);
      flames.mesh.setEnabled(on);
    },
    snuff() {
      dying ??= 0;
    },
    light() {
      dying = null;
      show();
    },
    update(dtMs, nowMs) {
      if (dying !== null && dying <= CROWN_SNUFF_MS) {
        dying += dtMs;
        show();
      }
      flames.update(nowMs);
    },
  };
}

export function createCandles(scene: Scene, spots: readonly Vector3[], rng: Rng): CandleField {
  const count = spots.length;
  const wax = CreateCylinder('wax', { height: 1, diameterTop: 0.13, diameterBottom: 0.16, tessellation: 8 }, scene);
  wax.material = createWaxMaterial(scene);

  const flame = CreatePlane('flame', { size: 1 }, scene);
  const flameMaterial = glowMaterial(scene, 'flame', FLAME_VERTEX, FLAME_FRAGMENT);
  flameMaterial.setFloat('size', 1);
  flame.material = flameMaterial;
  const pool = CreateGround('pool', { width: 1, height: 1 }, scene);
  const poolMaterial = glowMaterial(scene, 'pool', POOL_VERTEX, POOL_FRAGMENT);
  pool.material = poolMaterial;

  const waxMatrices = new Float32Array(count * 16);
  const flameMatrices = new Float32Array(count * 16);
  const poolMatrices = new Float32Array(count * 16);
  const life = new Float32Array(count).fill(1);
  const phase = new Float32Array(count);
  spots.forEach((spot, i) => {
    const height = 0.22 + rng.next() * 0.55;
    const width = 0.85 + rng.next() * 0.6;
    const turn = Quaternion.RotationAxis(Vector3.Up(), rng.next() * 6.28);
    Matrix.Compose(new Vector3(width, height, width), turn, spot.add(new Vector3(0, height / 2, 0))).copyToArray(waxMatrices, i * 16);
    Matrix.Translation(spot.x, spot.y + height, spot.z).copyToArray(flameMatrices, i * 16);
    const reach = 2.6 + rng.next() * 1.4;
    Matrix.Compose(new Vector3(reach, 1, reach), Quaternion.Identity(), spot.add(new Vector3(0, 0.044 + i * 0.0001, 0))).copyToArray(poolMatrices, i * 16);
    phase[i] = rng.next();
  });
  const fill = (mesh: Mesh, matrices: Float32Array) => {
    mesh.thinInstanceSetBuffer('matrix', matrices, 16, true);
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.isPickable = false;
  };
  fill(wax, waxMatrices);
  for (const [mesh, matrices] of [[flame, flameMatrices], [pool, poolMatrices]] as const) {
    fill(mesh, matrices);
    mesh.thinInstanceSetBuffer('life', life, 1, false);
    mesh.thinInstanceSetBuffer('phase', phase, 1, true);
  }

  // Ordre dans lequel les bougies s'éteignent : dispersé, mais toujours le même.
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  let target = count;
  let shown = count;
  let wait = 0;

  const upload = () => {
    flame.thinInstanceBufferUpdated('life');
    pool.thinInstanceBufferUpdated('life');
  };

  return {
    flames: flame,
    wax,
    restore: upload,
    setLit(lit) {
      target = Math.max(0, Math.min(count, lit));
    },
    snuff() {
      life.fill(0);
      shown = target = 0;
      upload();
    },
    get glow() {
      return life.reduce((sum, v) => sum + v, 0) / count;
    },
    update(dtMs, nowMs) {
      wait -= dtMs;
      while (shown !== target && wait <= 0) {
        shown += Math.sign(target - shown);
        wait += STAGGER_MS;
      }
      if (shown === target) wait = Math.max(wait, 0);
      let changed = false;
      order.forEach((candle, rank) => {
        const goal = rank < shown ? 1 : 0;
        const current = life[candle]!;
        if (current === goal) return;
        const step = dtMs / FADE_MS;
        life[candle] = goal > current ? Math.min(1, current + step) : Math.max(0, current - step);
        changed = true;
      });
      if (changed) upload();
      animateFlames(flameMaterial, scene, nowMs);
      poolMaterial.setFloat('time', nowMs);
    },
  };
}
