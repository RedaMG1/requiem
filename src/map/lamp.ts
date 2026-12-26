import type { Material } from '@babylonjs/core/Materials/material';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { loadModel } from '../scene/actor';
import { Pendulum } from './pendulum';
import { type Spring, swingTo, wrap } from './smooth';
import type { Walker } from './walker';

/** La couleur de sa flamme, et sa portée : la même lanterne éclaire la ville et le prologue. */
export const FLAME = { color: [1, 0.55, 0.24], range: 17, power: 46 } as const;
/** Elle ne s'écarte pas plus que ça, en radians : l'anse bute. */
const WIDEST = 0.6;
/** Du sol au centre de la lanterne posée. */
const STANDING = 0.64;

/** Du creux de la main au milieu de l'anse, en mètres : le haut de l'anse repose dans ses doigts repliés. */
const DOWN = 0.093;

/** La lanterne du frère, faite par Astra et préparée par `scripts/lantern.mjs`. Elle pend par son anse. */
export interface Lamp {
  readonly root: TransformNode;
  /** Le fer, puis la flamme. */
  readonly meshes: readonly [AbstractMesh, AbstractMesh];
  /** Là où mettre la lumière. */
  readonly glow: Vector3;
  /** De combien elle penche : 0, elle pend droit ; 1, l'anse bute. */
  readonly swing: number;
  /** Pend à cette main, et se balance comme un vrai poids. */
  hang(hand: TransformNode, walker: Walker, dt: number): void;
  /** Posée par terre. */
  stand(x: number, y: number, z: number, turn: number): void;
}
/** Le vacillement de la flamme, autour de 1. */
export const flicker = (time: number): number => 0.92 + 0.06 * Math.sin(time * 9.1) + 0.04 * Math.sin(time * 21.7);

export async function createLamp(scene: Scene, iron: Material, fire: Material): Promise<Lamp> {
  const model = await loadModel(scene, 'lantern');
  const root = new TransformNode('lamp', scene);
  for (const node of model.rootNodes) node.parent = root;
  const part = (name: string, material: Material) => {
    const mesh = model.meshes.find(m => m.name === name)!;
    mesh.material = material;
    mesh.isPickable = false;
    return mesh;
  };
  const meshes = [part('Fer', iron), part('Flamme', fire)] as const;
  const glow = new Vector3(), axis = new Vector3(), tilt = new Quaternion(), turned = new Quaternion();
  root.rotationQuaternion = new Quaternion();
  const weight = new Pendulum(0.42, 3.4, WIDEST), twist: Spring = { value: 0, speed: 0 };
  let swing = 0;
  return {
    root, meshes, glow,
    get swing() { return swing / WIDEST; },
    hang(hand, { face, gait }, dt) {
      gait.lamp = true;
      hand.computeWorldMatrix(true);
      const { x, y, z } = hand.getAbsolutePosition(), { way } = weight;
      weight.update(dt, hand.getAbsolutePosition());
      // L'anse est dans le sens de la marche, comme les doigts qui la tiennent : la lanterne est donc tournée d'un quart de tour. Elle suit le corps avec un peu de retard.
      const goal = face.value + Math.PI / 2, far = wrap(goal - twist.value);
      if (Math.abs(far) > 1.4) { twist.value = goal; twist.speed = 0; } else twist.value = goal - far;
      swingTo(twist, goal, 13, 0.32, dt);
      swing = Math.asin(Math.min(1, Math.hypot(way.x, way.z)));
      Quaternion.RotationAxisToRef(axis.set(-way.z, 0, way.x), swing, tilt);
      Quaternion.RotationYawPitchRollToRef(twist.value, 0, 0, turned);
      tilt.multiplyToRef(turned, root.rotationQuaternion!);
      // Elle pend du creux des doigts : c'est de là qu'elle tourne.
      root.position.set(x + way.x * DOWN, y + way.y * DOWN, z + way.z * DOWN);
      const s = Math.sin(face.value), c = Math.cos(face.value);
      glow.set(x + way.x * 0.19 + s * 0.35, y + way.y * 0.19, z + way.z * 0.19 + c * 0.35);
    },
    stand(x, y, z, turn) {
      root.position.set(x, y + STANDING, z);
      Quaternion.RotationYawPitchRollToRef(turn, 0, 0, root.rotationQuaternion!);
      weight.rest();
      glow.set(x, y + 0.75, z);
    },
  };
}
