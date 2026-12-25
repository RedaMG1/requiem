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

/** Les tableaux qu'on peut donner à la page sans les copier. */
export const cargo = (data: ZoneData): ArrayBuffer[] => data.parts.flatMap(p => [p.positions, p.normals, p.uvs, p.colors, p.indices].map(a => a.buffer as ArrayBuffer));

/** Ce qu'une recette remplit : des formes rangées par matière, et des bougies. */
export class Kit {
  readonly wicks: Wick[] = [];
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
      parts.push(pack(shape, `${zone}-${name}`, matter, casts, fight));
      yield;
    }
    return { parts, wicks: this.wicks };
  }
}

/** Une recette fabrique une zone. Chaque `yield` est un endroit où l'on peut s'arrêter et rendre la main. */
export type Recipe = (kit: Kit) => Generator<void, void>;
