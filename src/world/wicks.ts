import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { createRng } from '../core/rng';
import { createWaxMaterial, FLAME_FRAGMENT, FLAME_VERTEX, glowMaterial, POOL_FRAGMENT, POOL_VERTEX } from '../scene/candles';
import type { Wick, ZoneId } from './types';

/**
 * Toutes les bougies du monde, en trois dessins, quel que soit le nombre de zones.
 * Chaque zone y pose les siennes en arrivant, et les retire en partant. Ce qui brûle est retenu : on le retrouve en revenant.
 */
const CAPACITY = 460;

interface Bunch {
  readonly id: ZoneId;
  readonly spots: readonly Wick[];
  /** 1 : elle brûle, ou va brûler. */
  readonly goal: Uint8Array;
  first: number;
}
export interface Lit { readonly x: number; readonly y: number; readonly z: number; readonly strong: number }

export class Wicks {
  readonly wax: Mesh;
  readonly flame: Mesh;
  readonly pool: Mesh;
  readonly #matrices = [0, 1, 2].map(() => new Float32Array(CAPACITY * 16)) as [Float32Array, Float32Array, Float32Array];
  readonly #life = new Float32Array(CAPACITY);
  readonly #phase = new Float32Array(CAPACITY);
  readonly #scene: Scene;
  readonly #materials;
  readonly #right = new Vector3();
  /** Ce qui brûlait dans chaque zone, même partie. */
  readonly #memory = new Map<ZoneId, Uint8Array>();
  #bunches: Bunch[] = [];
  #count = 0;
  #moving = false;
  #stale = false;

  constructor(scene: Scene) {
    this.#scene = scene;
    this.wax = CreateCylinder('wicks-wax', { height: 1, diameterTop: 0.15, diameterBottom: 0.19, tessellation: 7 }, scene);
    this.wax.material = createWaxMaterial(scene);
    this.flame = CreatePlane('wicks-flame', { size: 1 }, scene);
    this.pool = CreateGround('wicks-pool', { width: 1, height: 1 }, scene);
    const flame = glowMaterial(scene, 'wicks-flame', FLAME_VERTEX, FLAME_FRAGMENT), pool = glowMaterial(scene, 'wicks-pool', POOL_VERTEX, POOL_FRAGMENT);
    flame.setFloat('size', 1.25);
    this.flame.material = flame;
    this.pool.material = pool;
    this.#materials = { flame, pool };
    [this.wax, this.flame, this.pool].forEach((mesh, i) => {
      mesh.thinInstanceSetBuffer('matrix', this.#matrices[i]!, 16, false);
      mesh.alwaysSelectAsActiveMesh = true;
      mesh.isPickable = false;
      if (i === 0) return;
      mesh.thinInstanceSetBuffer('life', this.#life, 1, false);
      mesh.thinInstanceSetBuffer('phase', this.#phase, 1, false);
    });
    this.#resize();
  }

  /** Pose les bougies d'une zone. */
  add(id: ZoneId, spots: readonly Wick[]): void {
    if (this.#bunches.some(b => b.id === id)) return;
    if (this.#count + spots.length > CAPACITY) throw new Error(`Trop de bougies en même temps : ${this.#count + spots.length}`);
    const goal = this.#memory.get(id) ?? Uint8Array.from(spots, s => (s.kind === 'lit' ? 1 : 0)), first = this.#count, rng = createRng(31 + spots.length), at = new Vector3(), size = new Vector3(), still = Quaternion.Identity();
    this.#memory.set(id, goal);
    spots.forEach((s, k) => {
      const i = first + k, h = (0.22 + rng.next() * 0.3) * s.size, w = (0.85 + rng.next() * 0.4) * s.size, reach = (3.4 + rng.next() * 1.4) * s.size, m = scratch;
      Matrix.ComposeToRef(size.set(w, h, w), still, at.set(s.x, s.y + h / 2, s.z), m); m.copyToArray(this.#matrices[0], i * 16);
      Matrix.TranslationToRef(s.x, s.y + h, s.z, m); m.copyToArray(this.#matrices[1], i * 16);
      Matrix.ComposeToRef(size.set(reach, 1, reach), still, at.set(s.x, (s.pool ?? s.y) + 0.05 + (i % 40) * 0.0012, s.z), m); m.copyToArray(this.#matrices[2], i * 16);
      this.#phase[i] = rng.next();
      this.#life[i] = goal[k]!;
    });
    this.#bunches.push({ id, spots, goal, first });
    this.#count += spots.length;
    this.#stale = true;
  }

  /** Retire celles d'une zone, et resserre la file. */
  remove(id: ZoneId): void {
    const k = this.#bunches.findIndex(b => b.id === id);
    if (k < 0) return;
    const { first, spots } = this.#bunches[k]!, n = spots.length;
    for (const [list, stride] of [...this.#matrices.map(m => [m, 16] as const), [this.#life, 1] as const, [this.#phase, 1] as const]) list.copyWithin(first * stride, (first + n) * stride, this.#count * stride);
    this.#bunches.splice(k, 1);
    for (const b of this.#bunches) if (b.first > first) b.first -= n;
    this.#count -= n;
    this.#stale = true;
  }

  #resize(): void {
    for (const mesh of [this.wax, this.flame, this.pool]) {
      mesh.thinInstanceBufferUpdated('matrix');
      mesh.thinInstanceCount = this.#count;
      mesh.setEnabled(this.#count > 0);
    }
    for (const mesh of [this.flame, this.pool]) {
      mesh.thinInstanceBufferUpdated('phase');
      mesh.thinInstanceBufferUpdated('life');
    }
    this.#stale = false;
  }

  /** Allume celles qui sont assez près, et prévient pour chacune. */
  kindle(x: number, z: number, reach: (s: Wick) => number, lit: () => void): void {
    for (const { spots, goal } of this.#bunches) for (let i = 0; i < spots.length; i++) {
      const s = spots[i]!;
      if (goal[i] || s.kind !== 'path') continue;
      const r = reach(s);
      if ((s.x - x) ** 2 + (s.z - z) ** 2 >= r * r) continue;
      goal[i] = 1;
      this.#moving = true;
      lit();
    }
  }

  /** Allume une vasque. La zone peut ne pas être là : elle s'en souviendra. */
  altar(id: ZoneId): void {
    const bunch = this.#bunches.find(b => b.id === id), k = bunch?.spots.findIndex(s => s.kind === 'altar') ?? -1;
    if (!bunch || k < 0) return;
    bunch.goal[k] = 1;
    this.#moving = true;
  }

  /** Tout s'éteint, sauf ce qui brûlait au début. */
  reset(): void {
    this.#memory.clear();
    for (const b of this.#bunches) {
      b.spots.forEach((s, i) => { b.goal[i] = s.kind === 'lit' ? 1 : 0; this.#life[b.first + i] = b.goal[i]!; });
      this.#memory.set(b.id, b.goal);
    }
    this.#stale = true;
  }

  /** Les flammes les plus proches, assez loin l'une de l'autre : trois lumières les suivent. Ne jette rien en mémoire. */
  nearest(x: number, z: number, out: (Wick | null)[]): void {
    for (let n = 0; n < out.length; n++) {
      out[n] = null;
      let near = 260;
      for (const { spots, first } of this.#bunches) for (let i = 0; i < spots.length; i++) {
        if (this.#life[first + i]! < 0.5) continue;
        const s = spots[i]!, d = ((s.x - x) ** 2 + (s.z - z) ** 2) * (s.kind === 'altar' ? 0.35 : 1);
        if (d >= near) continue;
        let free = true;
        for (let k = 0; k < n; k++) if ((out[k]!.x - s.x) ** 2 + (out[k]!.z - s.z) ** 2 < 25) free = false;
        if (free) { near = d; out[n] = s; }
      }
      if (!out[n]) { for (let k = n; k < out.length; k++) out[k] = null; return; }
    }
  }

  update(dt: number, time: number): void {
    if (this.#stale) this.#resize();
    if (this.#moving) {
      this.#moving = false;
      for (const { goal, first } of this.#bunches) for (let i = 0; i < goal.length; i++) if (this.#life[first + i]! < goal[i]!) { this.#life[first + i] = Math.min(1, this.#life[first + i]! + dt * 2.4); this.#moving = true; }
      this.flame.thinInstanceBufferUpdated('life');
      this.pool.thinInstanceBufferUpdated('life');
    }
    this.#scene.activeCamera!.getDirectionToRef(Vector3.RightReadOnly, this.#right);
    this.#materials.flame.setFloat('time', time * 1000);
    this.#materials.flame.setVector3('cameraRight', this.#right);
    this.#materials.pool.setFloat('time', time * 1000);
  }
}
const scratch = new Matrix();
