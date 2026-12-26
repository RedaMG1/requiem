import { Bone } from '@babylonjs/core/Bones/bone';
import { Skeleton } from '@babylonjs/core/Bones/skeleton';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import { DOOR, EAVE, INNER, OVERHANG, ROOM, roofAt, SEAT, TABLE, TIES, WINDOW, WRECK } from './layout';
import { bone, COLUMNS, NORTH_CHUNKS, PIECES } from './pieces';
import { clamp, lerp, type P3, smooth, wobble } from './shape';
import { DOOR_Z, SHUTTER_Z } from './timber';
import { northBone } from './walls';

/** Un instant du trajet d'un morceau : quand, déplacement, rotation (x, y, z), taille. */
type Key = readonly [at: number, move: P3, turn: P3, size?: number, ease?: 'fall' | 'throw' | 'soft'];
interface Motion {
  pivot: P3;
  keys: readonly Key[];
  /** Ce morceau est d'abord soulevé avec tout le toit. */
  lifted?: boolean;
}

const EASE = { fall: (t: number) => t * t, throw: (t: number) => 1 - (1 - t) ** 1.6, soft: (t: number) => t * t * (3 - 2 * t) };
const REST: Key = [0, [0, 0, 0], [0, 0, 0]];
/** Le Veilleur saisit le toit par le nord : tout pivote autour du mur sud avant de casser. */
const HINGE = { y: EAVE, z: ROOM.z + 0.6 } as const;
const liftAngle = (p: number) => 0.44 * smooth(0.1, 0.42, p) * (1 - 0.8 * smooth(0.5, 0.85, p));
const shudder = (p: number) => smooth(0, 0.05, p) * (1 - smooth(0.12, 0.3, p));

function plan(): Map<number, Motion> {
  const motions = new Map<number, Motion>();
  const set = (name: string, pivot: P3, keys: readonly Key[], lifted = false) => motions.set(bone(name), { pivot, keys: keys[0]![0] === 0 ? keys : [REST, ...keys], lifted });
  const edge = ROOM.z + OVERHANG, wide = 11.5 / COLUMNS;
  for (const [slope, side] of [['N', -1], ['S', 1]] as const) for (const [row, t] of [['Low', 0.26], ['High', 0.76]] as const) for (let k = 0; k < COLUMNS; k++) {
    const x = -5.75 + wide * (k + 0.5), z = side * edge * (1 - t), pivot: P3 = [x, roofAt(z) + 0.4, z], seed = k * 1.7 + t * 9 + side * 4, r = (n: number) => wobble(seed * 3.1, n * 2.3, 0.5);
    const start = 0.3 + (slope === 'N' ? 0 : 0.1) + (row === 'Low' ? 0 : 0.05) + 0.05 * r(1), out = (x / 5.75) * 7;
    const name = `roof${slope}${row}${k}`;
    if (name === 'roofNLow0') set(name, pivot, [[start, [-0.3, 0.3, -0.4], [0.1, 0, 0.12]], [0.55, [-2.6, 2.2, -2.8], [0.7, 0.5, 0.6], 1, 'throw'], [0.82, [-4.4 - x + -5.2, 0.1 - pivot[1], -7.6 - z], [0.62, 0.7, 0.12], 1, 'fall']], false);
    else if (name === 'roofNHigh4') set(name, pivot, [[start, [0.3, 0.4, -0.2], [0.1, 0, -0.12]], [0.58, [3.5, 2.4, -2], [0.9, -0.7, -0.8], 1, 'throw'], [0.86, [11 - x, 0.15 - pivot[1], -6.4 - z], [0.72, -0.6, 0.05], 1, 'fall']], false);
    else if (name === 'roofSLow0') set(name, pivot, [[0.36, [0, 0.35, -0.1], [-0.05, 0, 0.05]], [0.62, [-3.75 - x, 0.95 - pivot[1], -1.75 - z], [-0.35, 0.5, -0.62], 1, 'fall']], false);
    else set(name, pivot, [
      [start, [0.08 * r(2), 0.25, -0.1], [0.1 * r(3), 0.06 * r(4), 0.08 * r(5)]],
      [start + 0.24, [out * 0.35 + r(6) * 0.8, 3.6 + r(7) * 1.4, -4.5 + r(8) * 1.5], [0.9 + r(9) * 0.8, r(10) * 0.9, r(11) * 0.9], 1, 'fall'],
      [0.97, [out * 1.4 + r(6) * 4, r(7) * 2 - 4, -36 + r(8) * 8], [2.6 + r(9) * 2, r(10) * 2.4, r(11) * 2.2], 0.75],
      [1, [out + r(6) * 3, -14, -40], [3 + r(9) * 2, r(10) * 2.4, r(11) * 2.2], 0],
    ], true);
  }
  // Le mur nord : arraché avec le toit, il s'abat dans la cour et sur les côtés.
  const lands: readonly (readonly [number, number, number, P3] | null)[] = [[-5.4, 0.12, -6.2, [-1.4, 0.4, 0.1]], [-3.3, 0.16, -5.9, [-1.52, -0.3, 0]], [-7.2, 0.05, -8.4, [-1.7, 0.9, 0]], [-2.95, 0.1, -4.9, [-1.35, 0.2, 0.1]], [-6.6, 0.02, -5.0, [-1.5, -0.6, 0.1]], null, [4.3, 0.12, -5.9, [-1.45, 0.5, 0]], [3.3, 0.04, -5.1, [-1.62, -0.35, 0]], [3.4, 0.12, -2.75, [1.4, 0.3, 0]]];
  NORTH_CHUNKS.forEach(([x, y], i) => {
    const land = lands[i], start = 0.33 + 0.022 * i - (y > 2.4 ? 0.05 : 0), pivot: P3 = [x, y, -3.85];
    set(`north${i}`, pivot, land
      ? [[start, [0, 0.02, -0.05], [-0.03, 0, 0]], [start + 0.12, [(land[0] - x) * 0.3, 0.35, (land[2] + 3.85) * 0.4], [land[3][0] * 0.4, land[3][1] * 0.4, 0.1], 1, 'soft'], [start + 0.26, [land[0] - x, land[1] - y, land[2] + 3.85], land[3], 1, 'fall']]
      : [[start, [0, 0, -0.05], [-0.05, 0, 0]], [start + 0.22, [0.2, -y * 0.8, -1.2], [-1.3, 0.2, 0.1], 0.8, 'fall'], [start + 0.3, [0.2, -y - 1.4, -1.3], [-1.5, 0.2, 0.1], 0, 'fall']]);
  });
  set('gableWest', [-4.9, 5.9, 0], [[0.36, [-0.05, 0, 0], [0, 0, 0.03]], [0.66, [-3.4, -5.7, -0.6], [0.3, 0.2, 1.5], 1, 'fall']]);
  set('gableEast', [4.9, 6.5, 0], [[0.4, [0.05, 0, 0], [0, 0, -0.03]], [0.7, [3.6, -6.3, -0.8], [0.3, -0.2, -1.5], 1, 'fall']]);
  set('rubble', [0, 0, -4], [[0, [0, -1.9, 0], [0, 0, 0]], [0.44, [0, -1.9, 0], [0, 0, 0]], [0.7, [0, 0, 0], [0, 0, 0], 1, 'throw']]);

  set('spill', [0, 0, 0], [[0, [0, -1.2, 0], [0, 0, 0]], [0.46, [0, -1.2, 0], [0, 0, 0]], [0.62, [0, 0, 0], [0, 0, 0], 1, 'throw']]);

  // Les poutres. Celle de l'ouest tombe par son bout nord, glisse contre son mur et reste appuyée sur le mur sud.
  const [west, middle, east] = TIES, beam = EAVE + 0.06;
  set('tieWest', [west, beam, ROOM.z + 0.1], [[0.46, [0, 0, 0], [0, 0, 0]], [0.6, [-1.12, 0, 0], [-0.49, 0, 0], 1, 'fall'], [0.64, [-1.12, 0, 0], [-0.455, 0, 0.05], 1, 'throw'], [0.68, [-1.12, 0, 0], [-0.485, 0, 0.05], 1, 'fall']]);
  set('tieMiddleNorth', [middle, beam, -1.5], [[0.34, [0, 0.2, 0], [0.05, 0, 0]], [0.56, [-0.6, 3.2, -4], [0.8, 0.5, 0.2], 1, 'fall'], [0.95, [-3, -2, -30], [2.6, 1, 0.4], 1], [1, [-3, -14, -36], [2.8, 1, 0.4], 0]], true);
  set('tieMiddleSouth', [middle, beam, 2.2], [[0.48, [0, 0, 0], [0, 0, 0]], [0.63, [-1.75, 0.16 - beam, 0.86], [0.02, 1.48, 0], 1, 'fall'], [0.66, [-1.75, 0.27 - beam, 0.86], [0.05, 1.5, 0.02], 1, 'throw'], [0.69, [-1.75, 0.15 - beam, 0.86], [0, 1.5, 0], 1, 'fall']]);
  set('tieEast', [east, beam, 3.6], [[0.5, [0, 0, 0], [0, 0, 0]], [0.6, [0.02, -0.02, 0], [-0.035, 0.02, 0], 1, 'fall']]);
  set('racksWest', [-1.5, 3.0, -2.35], [[0.44, [0, 0, 0], [0, 0, 0.02]], [0.58, [-1.3, -2.86, 0.1], [1.45, 0.35, 0], 1, 'fall']]);
  set('racksSouth', [1.5, 3.0, 2.8], [[0.5, [0, 0, 0], [0, 0, 0.04]], [0.64, [0.35, -2.86, 0.35], [-1.48, 0.08, 0], 1, 'fall']]);

  // La table est balayée vers le mur ouest, deux pieds cassés : elle reste basse, la caméra passe au-dessus.
  const swept = [WRECK.x - TABLE.x, 0.63, WRECK.z - TABLE.z] as const;
  set('table', [TABLE.x, 0.5, TABLE.z], [[0.48, [0, 0, 0], [0, 0, 0]], [0.56, [swept[0] * 0.45, 0.42, swept[2] * 0.4], [0.1, 0.5, 0.6], 1, 'throw'], [0.65, [swept[0], -0.3, swept[2] - 0.35], [0.08, 1.3, 0.5], 1, 'fall']]);
  set('plates', [TABLE.x, TABLE.top, TABLE.z], [[0.48, [0, 0, 0], [0, 0, 0]], [0.55, [-1.4, 0.3, -0.4], [0.6, 0.4, 1], 0.8, 'throw'], [0.62, [-2.6, -TABLE.top - 0.3, -0.7], [1, 0.8, 2], 0, 'fall']]);
  set('chairBrother', [-1.52, SEAT * 0.6, -0.65], [[0.47, [0, 0, 0], [0, 0, 0]], [0.55, [-0.9, 0.5, -0.9], [0.4, 0.9, 0.9], 1, 'throw'], [0.63, [-1.0, -0.08, -2.0], [0.1, 1.3, 1.52], 1, 'fall']]);
  set('chairSister', [1.52, SEAT * 0.6, -0.65], [[0.5, [0, 0, 0], [0, 0, 0]], [0.57, [0.9, 0.4, -0.6], [-0.3, -0.7, -0.8], 1, 'throw'], [0.65, [1.62, -0.08, -1.0], [-0.1, -1.1, -1.5], 1, 'fall']]);
  set('chairMother', [0.05, SEAT * 0.6, -1.72], [[0.46, [0, 0, 0], [0, 0, 0]], [0.54, [-1, 0.7, 0], [-0.8, 0.5, 0.3], 1, 'throw'], [0.62, [-2.35, -0.05, 1.35], [-1.5, 0.9, 0], 1, 'fall']]);
  return motions;
}

/** Tout ce qui bouge dans la maison, sur un seul squelette. */
export class Wreckage {
  readonly skeleton: Skeleton;
  readonly #motions = plan();
  readonly #matrices: Matrix[];
  readonly #bones: Bone[];
  readonly #scratch = { move: new Vector3(), size: new Vector3(), turn: new Quaternion(), pivot: new Matrix(), step: new Matrix(), hold: new Matrix() };
  readonly #shutterHolds = [northBone(WINDOW.x - WINDOW.half, 2), northBone(WINDOW.x + WINDOW.half, 2)] as const;
  #progress = 0;
  #laid = true;
  #shut = 0;
  #door = 0;

  constructor(scene: Scene) {
    this.skeleton = new Skeleton('house', 'house', scene);
    this.#bones = PIECES.map(name => new Bone(name, this.skeleton, null, Matrix.Identity()));
    this.#matrices = PIECES.map(() => Matrix.Identity());
    this.pose(0);
  }

  get progress(): number {
    return this.#progress;
  }

  /** Volets : 0 ouverts, 1 fermés. */
  get closed(): number {
    return this.#shut;
  }

  matrix(name: string): Matrix {
    return this.#matrices[bone(name)]!;
  }

  pose(progress: number): void {
    this.#progress = clamp(progress);
    for (const [index, motion] of this.#motions) this.#solve(index, motion, this.#progress);
    if (!this.#laid) this.#matrices[bone('plates')]!.setTranslationFromFloats(0, -9, 0);
    this.#hinges();
    this.#send();
  }

  /** Tourne les volets. */
  shut(closed: number): void {
    this.#shut = clamp(closed);
    this.#hinges();
    this.#send();
  }

  /** Porte : 0 fermée, 1 grande ouverte vers la pièce. */
  swing(open: number): void {
    this.#door = clamp(open);
    this.#hinges();
    this.#send();
  }

  /** La porte de la chambre : 0 fermée, 1 ouverte vers la pièce. */
  chamber(open: number): void {
    this.#turnAbout(INNER.x + INNER.half, 0, ROOM.z - 0.06, -1.75 * clamp(open), 'y', this.#matrices[bone('inner')]!);
    this.#send();
  }

  /** Le coffre est là, ou il n'y est plus. */
  chest(there: boolean): void {
    this.#matrices[bone('chest')]!.setTranslationFromFloats(0, there ? 0 : -9, 0);
    this.#send();
  }

  /** Le couvert du matin sur la table, ou rien. */
  table(laid: boolean): void {
    this.#laid = laid;
    this.pose(this.#progress);
  }

  #solve(index: number, { pivot, keys, lifted }: Motion, p: number): void {
    const { move, size, turn, pivot: back, step } = this.#scratch;
    let k = 0;
    while (k + 2 < keys.length && p > keys[k + 1]![0]) k++;
    const from = keys[k]!, to = keys[k + 1]!, t = EASE[to[4] ?? 'soft'](clamp((p - from[0]) / (to[0] - from[0]))), shake = shudder(p) * (lifted ? 0.035 : 0.006);
    const at = (part: 1 | 2, axis: 0 | 1 | 2) => lerp(from[part][axis], to[part][axis], t);
    move.set(at(1, 0) + pivot[0] + Math.sin(p * 410 + index) * shake * 0.4, at(1, 1) + pivot[1] + Math.abs(Math.sin(p * 330 + index * 2)) * shake, at(1, 2) + pivot[2]);
    size.setAll(Math.max(0.0001, lerp(from[3] ?? 1, to[3] ?? 1, t)));
    Quaternion.RotationYawPitchRollToRef(at(2, 1), at(2, 0), at(2, 2), turn);
    Matrix.TranslationToRef(-pivot[0], -pivot[1], -pivot[2], back);
    Matrix.ComposeToRef(size, turn, move, step);
    const out = this.#matrices[index]!;
    back.multiplyToRef(step, out);
    if (!lifted) return;
    this.#turnAbout(0, HINGE.y, HINGE.z, liftAngle(p), 'x', back);
    out.multiplyToRef(back, step);
    out.copyFrom(step);
  }

  /** Rotation autour d'un axe qui passe par un point. */
  #turnAbout(x: number, y: number, z: number, angle: number, axis: 'x' | 'y', out: Matrix): void {
    const { move, size, turn, hold } = this.#scratch;
    Quaternion.RotationYawPitchRollToRef(axis === 'y' ? angle : 0, axis === 'x' ? angle : 0, 0, turn);
    move.set(x, y, z);
    size.setAll(1);
    Matrix.ComposeToRef(size, turn, move, hold);
    // Équivaut à ramener le point à l'origine avant de tourner.
    const m = hold.m, tx = -(x * m[0]! + y * m[4]! + z * m[8]!) + x, ty = -(x * m[1]! + y * m[5]! + z * m[9]!) + y, tz = -(x * m[2]! + y * m[6]! + z * m[10]!) + z;
    hold.setTranslationFromFloats(tx, ty, tz);
    out.copyFrom(hold);
  }

  /** Volets et porte tournent sur leurs gonds, et suivent le mur qui les porte. */
  #hinges(): void {
    const { step } = this.#scratch;
    for (const [i, s] of [[0, -1], [1, 1]] as const) {
      this.#turnAbout(WINDOW.x + s * WINDOW.half, 0, SHUTTER_Z, s * 2.62 * (1 - this.#shut), 'y', step);
      step.multiplyToRef(this.#matrices[this.#shutterHolds[i]]!, this.#matrices[bone(i ? 'shutterRight' : 'shutterLeft')]!);
    }
    this.#turnAbout(DOOR.x + DOOR.half, 0, DOOR_Z, 1.9 * this.#door, 'y', this.#matrices[bone('door')]!);
  }

  #send(): void {
    this.#bones.forEach((b, i) => {
      b.getLocalMatrix().copyFrom(this.#matrices[i]!);
      b.markAsDirty();
    });
  }
}
