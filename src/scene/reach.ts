import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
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

/** Tourne cet os pour que `from` pointe vers `to`, sans dépasser `most` radians. */
export function turnTo(bone: TransformNode, from: Vector3, to: Vector3, amount: number, most: number): void {
  had.copyFrom(from);
  want.copyFrom(to);
  const angle = Math.acos(Math.min(1, Math.max(-1, Vector3.Dot(had, want))));
  if (angle > 1e-4) swing(bone, amount * Math.min(1, most / angle));
}

/** Tend un bras vers un point du monde, par-dessus son geste. `amount` : 0 n'y touche pas, 1 y va tout à fait. `out` : vers où sort le coude, dans le monde, et de combien on y tient, de 0 à 1 ; sans lui, il garde son côté. */
export function reachFor({ shoulder, elbow, wrist }: Limb, target: Vector3, amount: number, out?: Vector3, firm = 0): void {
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
  // Le coude garde le côté où il pliait déjà, sauf si on lui en donne un.
  e.subtractToRef(s, bend);
  if (out) bend.scaleInPlace((1 - firm) / upper).addInPlaceFromFloats(out.x * firm, out.y * firm, out.z * firm);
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

/** Rayon où l'autre main cherche la hampe, dans le repère de la main qui la tient : dedans elle s'y pose, dehors elle est à autre chose. */
const NEAR = 0.45, FAR = 0.65;
const toShaft = new Matrix(), spot = new Vector3(), palm = new Vector3();

/**
 * Pose l'autre main sur la hampe. Les gestes viennent d'un corps aux bras plus courts : une fois les bras allongés, la main passait à côté.
 * `slot` : le creux de cette main. `shaft` : la main qui porte l'arme, dont la hampe suit l'axe y. Rend la part du chemin faite, de 0 à 1.
 */
export function holdShaft(limb: Limb, slot: TransformNode, shaft: TransformNode): number {
  const chain: TransformNode[] = [];
  for (const end of [shaft, slot]) for (let node: TransformNode | null = end, from = chain.length; node; node = node.parent as TransformNode | null) if (!chain.includes(node)) chain.splice(from, 0, node);
  for (const node of chain) node.computeWorldMatrix(true);
  const grip = shaft.getWorldMatrix();
  grip.invertToRef(toShaft);
  palm.copyFrom(slot.getAbsolutePosition());
  Vector3.TransformCoordinatesToRef(palm, toShaft, spot);
  const amount = Math.min(1, Math.max(0, (FAR - Math.hypot(spot.x, spot.z)) / (FAR - NEAR)));
  if (amount === 0) return 0;
  spot.x = spot.z = 0;
  Vector3.TransformCoordinatesToRef(spot, grip, spot);
  // Le poignet se déplace d'autant que le creux de la main.
  spot.subtractInPlace(palm).addInPlace(limb.wrist.getAbsolutePosition());
  reachFor(limb, spot, amount);
  return amount;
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
