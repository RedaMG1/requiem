import { Quaternion } from '@babylonjs/core/Maths/math.vector';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';

/** `soft` : une main vide, au repos. `run` : à demi fermée, comme on court. `fist` : autour d'un manche. `hook` : une anse pend aux doigts. `flat` : la paume ouverte, contre quelque chose. */
export type Grip = 'soft' | 'run' | 'fist' | 'hook' | 'flat';

/** Flexion des trois phalanges, puis écart sur le côté, en degrés, en plus de la main modelée (`scripts/humains/hands.py`). Positif : vers la paume. */
type Finger = readonly [number, number, number, number];
/** Du pouce au petit doigt. */
const GRIPS: Record<Grip, readonly [Finger, Finger, Finger, Finger, Finger]> = {
  soft: [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]],
  run: [[6, 14, 16, 0], [20, 34, 16, 0], [20, 34, 16, 0], [18, 34, 16, 0], [16, 34, 16, 0]],
  fist: [[10, 30, 40, 0], [46, 70, 34, 0], [44, 67, 34, 0], [42, 64, 32, 0], [41, 60, 32, 0]],
  hook: [[4, 16, 20, 0], [26, 66, 40, 0], [24, 66, 40, 0], [22, 64, 38, 0], [20, 62, 36, 0]],
  flat: [[-8, -6, -4, 0], [-16, -18, -8, 0], [-20, -22, -10, 0], [-24, -24, -11, 0], [-27, -25, -11, 0]],
};
/** Une main se ferme en un dixième de seconde. */
const CLOSE_MS = 55;
const RAD = Math.PI / 180;
/** Sous cet écart, en degrés, le doigt est arrivé : on n'y touche plus. */
const STILL = 0.05;

const fold = new Quaternion();

/** Une main dont chaque phalange a son os : elle se ferme sur ce qu'elle tient. */
export class Hand {
  private readonly joints: { node: TransformNode; rest: Quaternion; finger: number; part: number }[] = [];
  private readonly bend = new Float32Array(20);
  private goal: Grip = 'soft';
  private moving = false;

  constructor(find: (name: string) => TransformNode, side: 'l' | 'r') {
    for (let finger = 0; finger < 5; finger++) for (let part = 0; part < 3; part++) {
      const node = find(`finger${finger + 1}-${part + 1}.${side}`);
      node.rotationQuaternion ??= Quaternion.FromEulerVector(node.rotation);
      this.joints.push({ node, rest: node.rotationQuaternion.clone(), finger, part });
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

  update(dtMs: number): void {
    if (!this.moving) return;
    const near = 1 - Math.exp(-dtMs / CLOSE_MS), { bend } = this, goal = GRIPS[this.goal];
    let far = 0;
    for (let i = 0; i < 20; i++) {
      const left = goal[(i / 4) | 0]![i % 4]! - bend[i]!;
      far = Math.max(far, Math.abs(left));
      bend[i]! += left * near;
    }
    if (far < STILL) {
      this.moving = false;
      for (let i = 0; i < 20; i++) bend[i] = goal[(i / 4) | 0]![i % 4]!;
    }
    for (const { node, rest, finger, part } of this.joints) {
      Quaternion.RotationYawPitchRollToRef(0, bend[finger * 4 + part]! * RAD, part === 0 ? bend[finger * 4 + 3]! * RAD : 0, fold);
      rest.multiplyToRef(fold, node.rotationQuaternion!);
    }
  }
}

export interface Hands { left: Hand; right: Hand }

/** Les deux mains d'un corps, ou `null` si son modèle n'a pas d'os aux doigts. */
export function createHands(nodes: readonly TransformNode[]): Hands | null {
  const named = new Map(nodes.map(node => [node.name, node]));
  if (!named.has('finger1-1.l')) return null;
  const find = (name: string) => named.get(name)!;
  return { left: new Hand(find, 'l'), right: new Hand(find, 'r') };
}
