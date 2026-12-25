import { buildRafters, buildThatch } from '../prologue/house/roof';
import type { P3, Shape } from '../prologue/house/shape';
import { buildFrame } from '../prologue/house/timber';
import { buildWall } from '../prologue/house/walls';
import type { Kit } from './kit';
import { RUIN } from './ruin.data';

/** Pose dans le monde : un point, un demi-tour éventuel en miroir, et une orientation. */
export interface Pose { readonly x: number; readonly y: number; readonly z: number; readonly turn: number; readonly mirror?: boolean; /** Un morceau de toit à ne pas poser : il barrerait le chemin. */ readonly without?: number }

/** Recopie une forme de la maison à sa place, chaque morceau là où il est tombé. */
export function graft(into: Shape, from: Shape, { x, y, z, turn, mirror = false, without }: Pose, tint = 1): void {
  const c = Math.cos(turn), s = Math.sin(turn), first = into.positions.length / 3, count = from.positions.length / 3, m = mirror ? -1 : 1, kept = new Int32Array(count).fill(-1);
  const place = (px: number, py: number, pz: number, w: number): P3 => { const lx = px * m; return [lx * c + pz * s + x * w, py + y * w, -lx * s + pz * c + z * w]; };
  let next = first;
  for (let i = 0; i < count; i++) {
    const moved = RUIN[from.bones[i]!];
    if (moved === null || from.bones[i] === without) continue;
    let px = from.positions[i * 3]!, py = from.positions[i * 3 + 1]!, pz = from.positions[i * 3 + 2]!, nx = from.normals[i * 3]!, ny = from.normals[i * 3 + 1]!, nz = from.normals[i * 3 + 2]!;
    if (moved) {
      const r = moved as number[], apply = (a: number, b: number, d: number, w: number): P3 => [a * r[0]! + b * r[3]! + d * r[6]! + r[9]! * w, a * r[1]! + b * r[4]! + d * r[7]! + r[10]! * w, a * r[2]! + b * r[5]! + d * r[8]! + r[11]! * w];
      [px, py, pz] = apply(px, py, pz, 1);
      [nx, ny, nz] = apply(nx, ny, nz, 0);
    }
    kept[i] = next++;
    into.point(place(px, py, pz, 1), place(nx, ny, nz, 0), from.uvs[i * 2]!, from.uvs[i * 2 + 1]!, { tint: [from.colors[i * 4]! * tint, from.colors[i * 4 + 1]! * tint, from.colors[i * 4 + 2]! * tint] });
  }
  for (let i = 0; i < from.indices.length; i += 3) {
    const a = kept[from.indices[i]!]!, b = kept[from.indices[i + 1]!]!, d = kept[from.indices[i + 2]!]!;
    if (a < 0 || b < 0 || d < 0) continue;
    // En miroir, l'endroit devient l'envers : on tourne dans l'autre sens.
    if (mirror) into.indices.push(a, d, b); else into.indices.push(a, b, d);
  }
}

/** Une maison au toit arraché : la même que celle du prologue, parce que c'est le même géant. */
export function* ruinedHouse(kit: Kit, slot: string, pose: Pose, tint = 1): Generator<void> {
  for (const side of ['north', 'south', 'east', 'west'] as const) {
    graft(kit.on('wall', slot), buildWall(side), pose, tint);
    yield;
    graft(kit.on('wood', slot), buildFrame(side), pose, tint);
    yield;
  }
  graft(kit.on('thatch', slot), buildThatch(), pose, tint);
  yield;
  graft(kit.on('wood', slot), buildRafters(), pose, tint);
  yield;
}
