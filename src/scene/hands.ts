import { Quaternion } from '@babylonjs/core/Maths/math.vector';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';

/** `soft` : une main vide, au repos. `run` : à demi fermée, comme on court. `fist` : autour d'un manche. `hook` : une anse pend aux doigts. `flat` : la paume ouverte, contre quelque chose. */
export type Grip = 'soft' | 'run' | 'fist' | 'hook' | 'flat';

/** Flexion des trois phalanges, en degrés, en plus de la main modelée (`scripts/humains/hands.py`). Positif : vers la paume. */
type Finger = readonly [number, number, number];
/** Le pouce se tourne aussi à sa racine, pour passer devant les autres doigts : écart, puis tour. Donnés pour la main droite. */
type Thumb = readonly [number, number, number, number, number];
/** Du pouce au petit doigt. À la fin, un tour de la main entière sur le bras, donné pour la droite. */
type Grips = Record<Grip, readonly [Thumb, Finger, Finger, Finger, Finger, number?]>;
const OPEN: readonly [Thumb, Finger, Finger, Finger, Finger] = [[0, 0, 0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
/** Les mains du Veilleur sont modelées autrement, et son manche est épais comme un bras : ses prises sont à lui. */
const WATCHER: Grips = {
  soft: [...OPEN, -40],
  run: [[6, 4, 4, 0, 0], [8, 10, 8], [9, 12, 8], [10, 13, 9], [12, 14, 10], -40],
  fist: [[39, 0, 0, 0, 0], [56, 14, 22], [58, 28, 20], [57, 21, 22], [56, 18, 24]],
  hook: OPEN, flat: OPEN,
};
const HUMAN: Grips = {
  soft: OPEN,
  run: [[10, 14, 16, -4, -14], [20, 34, 16], [20, 34, 16], [18, 34, 16], [16, 34, 16]],
  fist: [[24, 29, 27, -10, -44], [46, 70, 34], [44, 67, 34], [42, 64, 32], [41, 60, 32]],
  hook: [[18, 24, 24, -8, -34], [26, 66, 40], [24, 66, 40], [22, 64, 38], [20, 62, 36]],
  flat: [[-8, -6, -4, 0, 0], [-16, -18, -8], [-20, -22, -10], [-24, -24, -11], [-27, -25, -11]],
};
/** Où commence chaque doigt dans la liste des angles, puis le tour de la main. */
const FIRST = [0, 5, 8, 11, 14], ROLL = 17, COUNT = 18;
const list = (grips: Grips) => Object.fromEntries(Object.entries(grips).map(([grip, fingers]) => [grip, new Float32Array([...fingers.flat() as number[], 0].slice(0, COUNT))])) as Record<Grip, Float32Array>;
/** À qui sont ces mains. */
const ANGLES = { human: list(HUMAN), watcher: list(WATCHER) };
export type Whose = keyof typeof ANGLES;
/** Une main se ferme en un dixième de seconde. */
const CLOSE_MS = 55;
const RAD = Math.PI / 180;
/** Sous cet écart, en degrés, le doigt est arrivé : on n'y touche plus. */
const STILL = 0.05;

const fold = new Quaternion();

/** Une main dont chaque phalange a son os : elle se ferme sur ce qu'elle tient. */
export class Hand {
  private readonly joints: { node: TransformNode; rest: Quaternion; at: number; root: boolean }[] = [];
  private readonly bend = new Float32Array(COUNT);
  private goal: Grip = 'soft';
  private moving = false;
  private readonly mirror: number;
  private readonly palm: TransformNode;

  constructor(find: (name: string) => TransformNode, side: 'l' | 'r', private readonly grips = ANGLES.human) {
    this.palm = find(`hand.${side}`);
    this.mirror = side === 'r' ? RAD : -RAD;
    this.bend.set(grips.soft);
    for (let finger = 0; finger < 5; finger++) for (let part = 0; part < 3; part++) {
      const node = find(`finger${finger + 1}-${part + 1}.${side}`);
      node.rotationQuaternion ??= Quaternion.FromEulerVector(node.rotation);
      this.joints.push({ node, rest: node.rotationQuaternion.clone(), at: FIRST[finger]! + part, root: finger + part === 0 });
    }
  }

  get grip(): Grip {
    return this.goal;
  }

  hold(grip: Grip): void {
    if (grip === this.goal) return;
    this.goal = grip;
    this.moving = true;
  }

  /** À appeler après les gestes : ils réécrivent la main à chaque image. */
  update(dtMs: number): void {
    if (this.moving) this.close(dtMs);
    const roll = this.bend[ROLL]! * this.mirror;
    if (roll) this.palm.rotationQuaternion!.multiplyInPlace(Quaternion.RotationYawPitchRollToRef(roll, 0, 0, fold));
  }

  /** Rapproche les doigts de leur prise. */
  close(dtMs: number): void {
    const near = 1 - Math.exp(-dtMs / CLOSE_MS), { bend, mirror } = this, goal = this.grips[this.goal];
    let far = 0;
    for (let i = 0; i < COUNT; i++) {
      const left = goal[i]! - bend[i]!;
      far = Math.max(far, Math.abs(left));
      bend[i]! += left * near;
    }
    if (far < STILL) {
      this.moving = false;
      bend.set(goal);
    }
    for (const { node, rest, at, root } of this.joints) {
      Quaternion.RotationYawPitchRollToRef(root ? bend[4]! * mirror : 0, bend[at]! * RAD, root ? bend[3]! * mirror : 0, fold);
      rest.multiplyToRef(fold, node.rotationQuaternion!);
    }
  }
}

export interface Hands { left: Hand; right: Hand }

/** Les deux mains d'un corps, ou `null` si son modèle n'a pas d'os aux doigts. */
export function createHands(nodes: readonly TransformNode[], whose: Whose = 'human'): Hands | null {
  const named = new Map(nodes.map(node => [node.name, node]));
  if (!named.has('finger1-1.l')) return null;
  const find = (name: string) => named.get(name)!;
  return { left: new Hand(find, 'l', ANGLES[whose]), right: new Hand(find, 'r', ANGLES[whose]) };
}
