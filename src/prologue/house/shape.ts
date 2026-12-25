import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { createRng } from '../../core/rng';

export type P3 = readonly [number, number, number];
export type P2 = readonly [number, number];

export const add = (a: P3, b: P3): P3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: P3, k: number): P3 => [a[0] * k, a[1] * k, a[2] * k];
export const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: P3): P3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const mix3 = (a: P3, b: P3, t: number): P3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v));
export const smooth = (from: number, to: number, v: number) => { const t = clamp((v - from) / (to - from)); return t * t * (3 - 2 * t); };

/** Bruit doux dans l'espace, entre -1 et 1 : deux morceaux voisins se déforment ensemble. */
export function wobble(x: number, y: number, z: number): number {
  const hash = (i: number, j: number, k: number) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  const f = (t: number) => t * t * (3 - 2 * t), a = f(x - i), b = f(y - j), c = f(z - k);
  const plane = (q: number) => lerp(lerp(hash(i, j, q), hash(i + 1, j, q), a), lerp(hash(i, j + 1, q), hash(i + 1, j + 1, q), a), b);
  return lerp(plane(k), plane(k + 1), c);
}

/** Teinte, os qui porte la pièce, et prise au vent. */
export interface Look {
  tint?: P3 | number;
  bone?: number;
  sway?: number;
  /** Zone de l'image où puiser, au lieu d'une matière qui se répète. */
  region?: Region;
}
type Shade = (p: P3) => number;

/**
 * Accumule des volumes dans un seul maillage. Chaque point porte sa teinte et son os :
 * tout ce qui partage une matière et un pan de la maison se dessine en une fois.
 */
export class Shape {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly uvs: number[] = [];
  readonly colors: number[] = [];
  readonly bones: number[] = [];
  readonly sways: number[] = [];
  readonly indices: number[] = [];
  /** Obscurcit selon l'endroit : coins, pieds de mur, dessous. */
  shade: Shade = () => 1;
  readonly #rng;

  constructor(seed = 1) {
    this.#rng = createRng(seed);
  }

  random(low = 0, high = 1): number {
    return low + (high - low) * this.#rng.next();
  }

  get triangles(): number {
    return this.indices.length / 3;
  }

  point(p: P3, n: P3, u: number, v: number, { tint = 1, bone = 0, sway = 0 }: Look = {}, light = 1): number {
    const k = this.shade(p) * light, [r, g, b] = typeof tint === 'number' ? [tint, tint, tint] : tint;
    this.positions.push(p[0], p[1], p[2]);
    this.normals.push(n[0], n[1], n[2]);
    this.uvs.push(u, v);
    this.colors.push(r * k, g * k, b * k, 1);
    this.bones.push(bone);
    this.sways.push(sway);
    return this.positions.length / 3 - 1;
  }

  /** Triangle dont la normale sort du côté d'où l'on voit a, b, c tourner vers la gauche. */
  tri(a: number, b: number, c: number): void {
    // Au bout d'une forme tournée, deux coins se confondent : ce triangle n'a rien à montrer.
    if (this.#same(a, b) || this.#same(b, c) || this.#same(a, c)) return;
    this.indices.push(a, c, b);
  }

  #same(a: number, b: number): boolean {
    const p = this.positions;
    return Math.abs(p[a * 3]! - p[b * 3]!) + Math.abs(p[a * 3 + 1]! - p[b * 3 + 1]!) + Math.abs(p[a * 3 + 2]! - p[b * 3 + 2]!) < 1e-5;
  }

  quad(a: number, b: number, c: number, d: number): void {
    this.tri(a, b, c);
    this.tri(a, c, d);
  }

  /** Facette plate à quatre coins. */
  facet(a: P3, b: P3, c: P3, d: P3, uv: readonly [P2, P2, P2, P2], look: Look = {}): void {
    const n = unit(cross(sub(c, a), sub(d, b)));
    const [i, j, k, l] = [a, b, c, d].map((p, q) => this.point(p, n, uv[q]![0], uv[q]![1], look)) as [number, number, number, number];
    this.quad(i, j, k, l);
  }

  /** Nappe souple : `at(u, v)` de 0 à 1. La normale est du côté de du × dv. */
  patch(nu: number, nv: number, at: (u: number, v: number) => P3, uv: (u: number, v: number, p: P3) => P2, look: Look | ((u: number, v: number, p: P3) => Look) = {}, keep: (u: number, v: number) => boolean = () => true): void {
    const grid: P3[] = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) grid.push(at(i / nu, j / nv));
    const g = (i: number, j: number) => grid[clamp(j, 0, nv) * (nu + 1) + clamp(i, 0, nu)]!;
    const first = this.positions.length / 3;
    const normal = (i: number, j: number): P3 => {
      const across = sub(g(i + 1, j), g(i - 1, j)), up = sub(g(i, j + 1), g(i, j - 1)), next = j === 0 ? 1 : j - 1;
      return unit(cross(Math.hypot(...across) > 1e-6 ? across : sub(g(i + 1, next), g(i - 1, next)), up));
    };
    /** Au bout d'une forme, tout un rang se réduit à un point : une seule normale, la moyenne. */
    const tips = [0, nv].map(j => {
      if (Math.hypot(...sub(g(0, j), g(Math.ceil(nu / 2), j))) > 1e-6 || nu < 3) return null;
      let sum: P3 = [0, 0, 0];
      for (let i = 0; i < nu; i++) sum = add(sum, normal(i, j));
      return unit(sum);
    });
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const p = g(i, j), n = (j === 0 ? tips[0] : j === nv ? tips[1] : null) ?? normal(i, j), [s, t] = uv(i / nu, j / nv, p);
      this.point(p, n, s, t, typeof look === 'function' ? look(i / nu, j / nv, p) : look);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      if (!keep((i + 0.5) / nu, (j + 0.5) / nv)) continue;
      const a = first + j * (nu + 1) + i;
      this.quad(a, a + 1, a + nu + 2, a + nu + 1);
    }
  }

  /** Pièce de bois équarrie à la main : arêtes abattues, faces qui ondulent. Le fil suit la longueur. */
  beam(from: P3, to: P3, width: number, height: number, { rough = 0.02, parts = 1, up = [0, 1, 0] as P3, chamfer = 0.18, ends = true, ...look }: Look & { rough?: number; parts?: number; up?: P3; chamfer?: number; ends?: boolean } = {}): void {
    const axis = unit(sub(to, from)), length = Math.hypot(...sub(to, from));
    const side = unit(cross(Math.abs(axis[0] * up[0] + axis[1] * up[1] + axis[2] * up[2]) > 0.95 ? [1, 0, 0.02] : up, axis)), top = cross(axis, side);
    const w = width / 2, h = height / 2, c = Math.min(width, height) * chamfer;
    const ring: P2[] = chamfer > 0 ? [[w, -h + c], [w, h - c], [w - c, h], [-w + c, h], [-w, h - c], [-w, -h + c], [-w + c, -h], [w - c, -h]] : [[w, -h], [w, h], [-w, h], [-w, -h]];
    const n = ring.length, u0 = this.random(), v0 = this.random(), tone = this.random(0.86, 1.1), seed = this.random(0, 50);
    const at = (t: number, k: number): P3 => {
      const [a, b] = ring[k % n]!, f = 1 + wobble(t * length * 0.9 + seed, k * 0.7, seed) * (rough / Math.max(w, h)) * 1.2;
      const bend = wobble(t * 1.7 + seed, 3, 1) * rough * 1.4;
      return add(add(mix3(from, to, t), scale(side, a * f + bend)), scale(top, b * f + bend * 0.6));
    };
    let around = 0;
    for (let k = 0; k < n; k++) {
      const [a0, b0] = ring[k]!, [a1, b1] = ring[(k + 1) % n]!, wide = Math.hypot(a1 - a0, b1 - b0);
      const normal = unit(add(scale(side, b1 - b0), scale(top, a0 - a1)));
      const v = (d: number) => (look.region ? look.region.v + ((k + (d ? 1 : 0)) / n) * look.region.h : v0 + (around + d) / 1.4), u = (t: number) => (look.region ? look.region.u + t * look.region.w : u0 + (t * length) / 2.8);
      const line: number[] = [];
      for (let i = 0; i <= parts; i++) {
        const t = i / parts;
        line.push(this.point(at(t, k), normal, u(t), v(0), look, tone), this.point(at(t, k + 1), normal, u(t), v(wide), look, tone));
      }
      for (let i = 0; i < parts; i++) this.quad(line[i * 2]!, line[i * 2 + 1]!, line[i * 2 + 3]!, line[i * 2 + 2]!);
      around += wide;
    }
    if (!ends) return;
    for (const [t, sign] of [[0, -1], [1, 1]] as const) {
      const normal = scale(axis, sign), { region } = look;
      const ids = ring.map((r, k) => this.point(at(t, k), normal, region ? region.u + region.w * (0.5 + r[0] / width) : u0 + r[0] * 0.12, region ? region.v + region.h * (0.5 + r[1] / height) : v0 + r[1] * 0.6, look, tone * 0.8));
      for (let k = 1; k < n - 1; k++) if (sign > 0) this.tri(ids[0]!, ids[k]!, ids[k + 1]!); else this.tri(ids[0]!, ids[k + 1]!, ids[k]!);
    }
  }

  /** Pièce droite : une boîte aux arêtes vives, orientée. */
  box(center: P3, size: P3, turn = 0, look: Look & { rough?: number; chamfer?: number } = {}): void {
    const c = Math.cos(turn), s = Math.sin(turn), half = size[0] / 2;
    const axis: P3 = [c * half, 0, -s * half];
    this.beam(sub(center, axis), add(center, axis), size[2], size[1], { rough: 0, parts: 1, chamfer: 0, ...look });
  }

  /** Forme tournée. `profile` : rayon et hauteur, du bas vers le haut. `uv` : zone de l'image. */
  lathe(center: P3, profile: readonly P2[], sides: number, look: Look | ((v: number) => Look) = {}, uv: Region = WHOLE, { wild = 0, squash = 1 }: { wild?: number; squash?: number } = {}): void {
    const rows = profile.length - 1;
    this.patch(sides, rows, (u, v) => {
      const [r, y] = profile[Math.round(v * rows)]!, a = -u * Math.PI * 2, k = r * (1 + wobble(Math.cos(a) * 1.3 + center[0] * 5, y * 2, Math.sin(a) * 1.3 + center[2] * 5) * wild);
      return [center[0] + Math.cos(a) * k, center[1] + y, center[2] + Math.sin(a) * k * squash];
    }, (u, v) => within(uv, u, v), typeof look === 'function' ? (_, v) => look(v) : look);
  }

  /** Branche ou corde : un tube qui suit des points. */
  tube(path: readonly P3[], radius: (t: number) => number, sides: number, look: Look = {}, grain: P2 = [2.8, 1.4]): void {
    const u0 = this.random(), v0 = this.random(), rows = path.length - 1;
    const along = [0];
    for (let i = 1; i <= rows; i++) along.push(along[i - 1]! + Math.hypot(...sub(path[i]!, path[i - 1]!)));
    let side: P3 = [1, 0, 0];
    const frames = path.map((_, i) => {
      const axis = unit(sub(path[Math.min(rows, i + 1)]!, path[Math.max(0, i - 1)]!));
      const top = unit(cross(axis, Math.abs(axis[0] * side[0] + axis[1] * side[1] + axis[2] * side[2]) > 0.98 ? [0, 0, 1] : side));
      side = unit(cross(top, axis));
      return { side, top };
    });
    const around = Math.max(1, Math.round((radius(0) * 6.28) / grain[1]));
    this.patch(sides, rows, (u, v) => {
      const i = Math.round(v * rows), a = u * Math.PI * 2, r = radius(i / rows), f = frames[i]!;
      return add(path[i]!, add(scale(f.side, Math.cos(a) * r), scale(f.top, Math.sin(a) * r)));
    }, (u, v) => (look.region ? within(look.region, v, u) : [u0 + along[Math.round(v * rows)]! / grain[0], v0 + u * around]), look);
  }

  /** Les triangles que `keep` retient d'après leur place dans l'image, avec d'autres coordonnées : une matière de plus, la même forme. */
  part(keep: (low: number, high: number) => boolean, uv: (u: number, v: number) => P2): Shape {
    const out = new Shape(), moved = new Map<number, number>();
    const move = (from: number) => {
      const known = moved.get(from);
      if (known !== undefined) return known;
      const to = out.positions.length / 3, slice = (list: number[], n: number) => list.slice(from * n, from * n + n);
      out.positions.push(...slice(this.positions, 3));
      out.normals.push(...slice(this.normals, 3));
      out.uvs.push(...uv(this.uvs[from * 2]!, this.uvs[from * 2 + 1]!));
      out.colors.push(...slice(this.colors, 4));
      out.bones.push(this.bones[from]!);
      out.sways.push(this.sways[from]!);
      moved.set(from, to);
      return to;
    };
    for (let i = 0; i < this.indices.length; i += 3) {
      const three = this.indices.slice(i, i + 3), heights = three.map(k => this.uvs[k * 2 + 1]!);
      if (keep(Math.min(...heights), Math.max(...heights))) out.indices.push(...three.map(move));
    }
    return out;
  }

  /** `skinned` : la pièce suit les os. `wind` : ses points portent leur prise au vent. */
  build(scene: Scene, name: string, { skinned = false, wind = false } = {}): Mesh {
    const mesh = new Mesh(name, scene), data = new VertexData(), count = this.positions.length / 3;
    data.positions = new Float32Array(this.positions);
    data.normals = new Float32Array(this.normals);
    data.uvs = new Float32Array(this.uvs);
    data.colors = new Float32Array(this.colors);
    data.indices = count > 65535 ? new Uint32Array(this.indices) : new Uint16Array(this.indices);
    if (skinned) {
      const at = new Float32Array(count * 4), weight = new Float32Array(count * 4);
      for (let i = 0; i < count; i++) {
        at[i * 4] = this.bones[i]!;
        weight[i * 4] = 1;
      }
      data.matricesIndices = at;
      data.matricesWeights = weight;
    }
    data.applyToMesh(mesh);
    if (wind) mesh.setVerticesData('sway', new Float32Array(this.sways), false, 1);
    mesh.isPickable = false;
    mesh.receiveShadows = true;
    mesh.freezeWorldMatrix();
    mesh.doNotSyncBoundingInfo = true;
    mesh.alwaysSelectAsActiveMesh = skinned;
    if (skinned) mesh.numBoneInfluencers = 1;
    return mesh;
  }
}

/** Zone d'une image, en parts de l'image, depuis le bas. */
export interface Region {
  readonly u: number;
  readonly v: number;
  readonly w: number;
  readonly h: number;
}
export const WHOLE: Region = { u: 0, v: 0, w: 1, h: 1 };
export const within = ({ u, v, w, h }: Region, s: number, t: number): P2 => [u + s * w, v + t * h];
