import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Node } from '@babylonjs/core/node';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Frame } from './lens';

const chain: TransformNode[] = [];
/** Place d'un point du corps maintenant, sans attendre l'image suivante. */
export function spot(node: TransformNode, out = new Vector3()): Vector3 {
  chain.length = 0;
  for (let one: Node | null = node; one; one = one.parent) chain.push(one as TransformNode);
  for (let i = chain.length - 1; i >= 0; i--) chain[i]!.computeWorldMatrix(true);
  return out.copyFrom(node.getAbsolutePosition());
}

/** Vers où regarde quelqu'un tourné de cet angle. 0 : vers +z. */
export const heading = (angle: number, out = new Vector3()) => out.set(Math.sin(angle), 0, Math.cos(angle));

interface Seen {
  readonly root: TransformNode;
  readonly eyes: TransformNode;
}

/** Les visages comptent plus que le décor. */
const CLOSER = 0.74;

/** Portrait : `yaw` à 0, de face ; positif, on passe du côté de sa main gauche. `side` décale le visage dans l'image. */
export function portrait(who: Seen, { yaw = 0.5, far = 1.7, up = 0.04, fov = 0.55, side = 0, low = 0 } = {}): Frame {
  const at = spot(who.eyes);
  const way = heading(who.root.rotation.y + yaw);
  const eye = at.add(way.scale(far * CLOSER));
  eye.y += up;
  at.y -= low;
  // Le cadre se décale avec son sujet : on ne tourne pas autour de lui.
  const across = new Vector3(way.z, 0, -way.x).scaleInPlace(side);
  return { eye: eye.addInPlace(across), at: at.addInPlace(across), fov };
}

/** Par-dessus l'épaule de `near`, vers le visage de `far`. `side` : 1 à sa droite, −1 à sa gauche. */
export function shoulder(near: Seen, far: Seen, { back = 1.15, side = 0.62, up = 0.22, fov = 0.62 } = {}): Frame {
  const from = spot(near.eyes);
  const at = spot(far.eyes);
  const way = at.subtract(from);
  way.y = 0;
  way.normalize();
  const eye = from.subtract(way.scale(back)).addInPlaceFromFloats(-way.z * side, up, way.x * side);
  return { eye, at: Vector3.Lerp(at, from, 0.12), fov };
}

/** Deux personnes de profil. `side` choisit de quel côté on se met. */
export function profile(a: Seen, b: Seen, { far = 3.2, side = 1, up = 0.1, fov = 0.75, lean = 0 } = {}): Frame {
  const one = spot(a.eyes);
  const two = spot(b.eyes);
  const at = Vector3.Center(one, two);
  const way = two.subtract(one);
  way.y = 0;
  way.normalize();
  const eye = at.add(new Vector3(-way.z, 0, way.x).scaleInPlace(far * side)).addInPlace(way.scale(lean));
  eye.y += up;
  return { eye, at, fov };
}

export const frameOf = (eye: readonly [number, number, number], at: readonly [number, number, number], fov: number): Frame => ({ eye: new Vector3(...eye), at: new Vector3(...at), fov });

/** Dans le dos de `near`, à hauteur d'épaule, vers ce qu'il regarde. Lui reste entier dans l'image, sa lanterne avec. `side` : 1 à sa droite. */
export function behind(near: Seen, far: Seen | Vector3, { back = 3.1, side = 0.95, up = -0.1, fov = 0.82, lift = -0.25 } = {}): Frame {
  const from = spot(near.eyes);
  const at = far instanceof Vector3 ? far.clone() : spot(far.eyes);
  const way = at.subtract(from);
  way.y = 0;
  way.normalize();
  const eye = from.subtract(way.scale(back)).addInPlaceFromFloats(-way.z * side, up, way.x * side);
  return { eye, at: Vector3.Lerp(at, from, 0.25).addInPlaceFromFloats(0, lift, 0), fov };
}
