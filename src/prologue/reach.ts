import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';

/** Un bras : l'épaule, le coude et le poignet, chacun accroché au précédent. */
export interface Limb {
  shoulder: TransformNode;
  elbow: TransformNode;
  wrist: TransformNode;
}

const s = new Vector3(), e = new Vector3(), w = new Vector3(), way = new Vector3(), bend = new Vector3(), knee = new Vector3(), had = new Vector3(), want = new Vector3(), axis = new Vector3();
const turn = new Quaternion(), above = new Quaternion(), held = new Quaternion();

/** Tourne cet os pour que ce qui pointait vers `had` pointe vers `want`, en partie seulement si `amount` est sous 1. */
function swing(bone: TransformNode, amount: number): void {
  const dot = Math.min(1, Math.max(-1, Vector3.Dot(had, want)));
  Vector3.CrossToRef(had, want, axis);
  if (axis.lengthSquared() < 1e-10) return;
  Quaternion.RotationAxisToRef(axis.normalize(), Math.acos(dot) * amount, turn);
  // La rotation est donnée dans le monde : on la ramène dans le repère de ce qui porte l'os.
  above.copyFrom((bone.parent as TransformNode).absoluteRotationQuaternion);
  held.copyFrom(above).multiplyInPlace(bone.rotationQuaternion!);
  turn.multiplyToRef(held, held);
  Quaternion.InverseToRef(above, above);
  above.multiplyToRef(held, bone.rotationQuaternion!);
  bone.computeWorldMatrix(true);
}

/** Tend un bras vers un point du monde, par-dessus son geste. `amount` : 0 n'y touche pas, 1 y va tout à fait. */
export function reachFor({ shoulder, elbow, wrist }: Limb, target: Vector3, amount: number): void {
  if (amount <= 0) return;
  shoulder.computeWorldMatrix(true);
  s.copyFrom(shoulder.getAbsolutePosition());
  elbow.computeWorldMatrix(true);
  e.copyFrom(elbow.getAbsolutePosition());
  wrist.computeWorldMatrix(true);
  w.copyFrom(wrist.getAbsolutePosition());
  const upper = Vector3.Distance(s, e);
  const lower = Vector3.Distance(e, w);
  target.subtractToRef(s, way);
  const far = way.length();
  if (far < 1e-4) return;
  const d = Math.min(Math.max(far, Math.abs(upper - lower) + 1e-3), (upper + lower) * 0.998);
  way.scaleInPlace(1 / far);
  // Le coude garde le côté où il pliait déjà.
  e.subtractToRef(s, bend);
  way.scaleToRef(Vector3.Dot(bend, way), knee);
  bend.subtractInPlace(knee);
  if (bend.lengthSquared() < 1e-6) bend.set(0, -1, 0);
  bend.normalize();
  const along = (upper * upper - lower * lower + d * d) / (2 * d);
  const aside = Math.sqrt(Math.max(0, upper * upper - along * along));
  way.scaleToRef(along, want).addInPlace(bend.scaleInPlace(aside)).normalize();
  e.subtractToRef(s, had).normalize();
  swing(shoulder, amount);

  elbow.computeWorldMatrix(true);
  wrist.computeWorldMatrix(true);
  e.copyFrom(elbow.getAbsolutePosition());
  w.copyFrom(wrist.getAbsolutePosition());
  w.subtractToRef(e, had).normalize();
  way.scaleToRef(d, want).addInPlace(s).subtractInPlace(e).normalize();
  swing(elbow, amount);
}

export function findLimb(root: TransformNode, side: 'l' | 'r'): Limb {
  const nodes = root.getDescendants(false) as TransformNode[];
  const find = (name: string) => {
    const node = nodes.find(n => n.name === `${name}.${side}`);
    if (!node) throw new Error(`os « ${name}.${side} » absent`);
    node.rotationQuaternion ??= node.rotation.toQuaternion();
    return node;
  };
  return { shoulder: find('upperarm'), elbow: find('lowerarm'), wrist: find('wrist') };
}
