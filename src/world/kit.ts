import { Shape } from '../prologue/house/shape';
import type { InFight, MatterId, PartData, Wick, ZoneData } from './types';

/** Les teintes dépassent 1 : on les range divisées par deux, et la matière les double. */
export const TINT_SCALE = 2;
/** Prise au vent la plus forte. */
export const SWAY_SCALE = 0.5;

/** Range une forme au plus serré : 28 octets par point au lieu de 52. */
export function pack(shape: Shape, name: string, matter: MatterId, casts = true, fight: InFight = 'always'): PartData {
  const count = shape.positions.length / 3, positions = new Float32Array(shape.positions), normals = new Int8Array(count * 4), colors = new Uint8Array(count * 4);
  const low: [number, number, number] = [Infinity, Infinity, Infinity], high: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 3; k++) {
      const p = positions[i * 3 + k]!;
      if (p < low[k]!) low[k] = p;
      if (p > high[k]!) high[k] = p;
      normals[i * 4 + k] = Math.round(shape.normals[i * 3 + k]! * 127);
      colors[i * 4 + k] = Math.min(255, Math.max(0, Math.round((shape.colors[i * 4 + k]! / TINT_SCALE) * 255)));
    }
    colors[i * 4 + 3] = Math.min(255, Math.round((shape.sways[i]! / SWAY_SCALE) * 255));
  }
  return { name, matter, casts, fight, positions, normals, uvs: new Float32Array(shape.uvs), colors, indices: count > 65535 ? new Uint32Array(shape.indices) : new Uint16Array(shape.indices), low, high };
}

/** En dessous, un morceau ne vaut pas d'être coupé. */
const HEAVY = 1400;

/** Coupe une forme en tranches, du nord au sud : ce qui est dans le dos, ou trop loin pour faire de l'ombre, ne se dessine pas. */
export function slice(shape: Shape, depth: number): Shape[] {
  const { positions: p, indices } = shape, at = (i: number) => p[i * 3 + 2]!;
  let low = Infinity, high = -Infinity;
  for (let i = 2; i < p.length; i += 3) { low = Math.min(low, p[i]!); high = Math.max(high, p[i]!); }
  const n = Math.round((high - low) / depth);
  if (n < 2 || indices.length / 3 < HEAVY) return [shape];
  const parts = Array.from({ length: n }, () => ({ shape: new Shape(1), known: new Map<number, number>() }));
  for (let t = 0; t < indices.length; t += 3) {
    const middle = (at(indices[t]!) + at(indices[t + 1]!) + at(indices[t + 2]!)) / 3, { shape: into, known } = parts[Math.min(n - 1, Math.floor(((middle - low) / (high - low)) * n))]!;
    for (let k = 0; k < 3; k++) {
      const i = indices[t + k]!;
      let j = known.get(i);
      if (j === undefined) {
        j = into.positions.length / 3;
        known.set(i, j);
        for (let c = 0; c < 3; c++) { into.positions.push(p[i * 3 + c]!); into.normals.push(shape.normals[i * 3 + c]!); }
        into.uvs.push(shape.uvs[i * 2]!, shape.uvs[i * 2 + 1]!);
        for (let c = 0; c < 4; c++) into.colors.push(shape.colors[i * 4 + c]!);
        into.sways.push(shape.sways[i]!);
      }
      into.indices.push(j);
    }
  }
  return parts.map(q => q.shape).filter(s => s.indices.length > 0);
}

/** Les tableaux qu'on peut donner à la page sans les copier. */
export const cargo = (data: ZoneData): ArrayBuffer[] => data.parts.flatMap(p => [p.positions, p.normals, p.uvs, p.colors, p.indices].map(a => a.buffer as ArrayBuffer));

/** Ce qu'une recette remplit : des formes rangées par matière, et des bougies. */
export class Kit {
  readonly wicks: Wick[] = [];
  /** Profondeur des tranches, dans les lieux où l'on voit loin. 0 : rien n'est coupé. */
  depth = 0;
  readonly #parts = new Map<string, { shape: Shape; matter: MatterId; casts: boolean; fight: InFight }>();
  readonly #seed: number;

  constructor(seed: number) {
    this.#seed = seed;
  }

  /** La forme où poser une pièce de cette matière. `slot` : pour qu'une partie se dessine, ou se cache, à part. */
  on(matter: MatterId, slot = '', { casts = true, fight = 'always' }: { casts?: boolean; fight?: InFight } = {}): Shape {
    const name = slot ? `${matter}.${slot}` : matter, known = this.#parts.get(name);
    if (known) return known.shape;
    const shape = new Shape(this.#seed + this.#parts.size * 17);
    this.#parts.set(name, { shape, matter, casts, fight });
    return shape;
  }

  wick(x: number, y: number, z: number, kind: Wick['kind'] = 'path', size = 1, pool?: number): void {
    this.wicks.push(pool === undefined ? { x, y, z, size, kind } : { x, y, z, size, kind, pool });
  }

  /** Range tout, une forme à la fois. */
  *finish(zone: string): Generator<void, ZoneData> {
    const parts: PartData[] = [];
    for (const [name, { shape, matter, casts, fight }] of this.#parts) {
      if (!shape.indices.length) continue;
      const cut = this.depth ? slice(shape, this.depth) : [shape];
      for (const [i, one] of cut.entries()) {
        parts.push(pack(one, `${zone}-${name}${cut.length > 1 ? `~${i}` : ''}`, matter, casts, fight));
        yield;
      }
    }
    return { parts, wicks: this.wicks };
  }
}

/** Une recette fabrique une zone. Chaque `yield` est un endroit où l'on peut s'arrêter et rendre la main. */
export type Recipe = (kit: Kit) => Generator<void, void>;
