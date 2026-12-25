import type { Material } from '@babylonjs/core/Materials/material';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { loadModel } from '../scene/actor';
import type { Walker } from './walker';

/** La couleur de sa flamme, et sa portée : la même lanterne éclaire la ville et le prologue. */
export const FLAME = { color: [1, 0.55, 0.24], range: 17, power: 46 } as const;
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
  /** Pend à cette main, avec un léger balancement. */
  hang(hand: TransformNode, walker: Walker, moved: number): void;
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
  const glow = new Vector3();
  return {
    root, meshes, glow,
    hang(hand, { face, lean, bank, gait }, moved) {
      gait.lamp = true;
      const s = Math.sin(face.value), c = Math.cos(face.value), alive = Math.min(1, moved);
      hand.computeWorldMatrix(true);
      root.position.copyFrom(hand.getAbsolutePosition());
      root.position.y -= DOWN;
      // L'anse est dans le sens de la marche, comme les doigts qui la tiennent : la lanterne est donc tournée d'un quart de tour.
      root.rotation.set(-bank.value * 1.3 - Math.sin(gait.phase * 6.28) * 0.09 * alive, face.value + Math.PI / 2, -lean.value * 1.2 + Math.sin(gait.phase * 12.57) * 0.05 * alive);
      glow.set(root.position.x + s * 0.35, root.position.y - 0.1, root.position.z + c * 0.35);
    },
    stand(x, y, z, turn) {
      root.position.set(x, y + STANDING, z);
      root.rotation.set(0, turn, 0);
      glow.set(x, y + 0.75, z);
    },
  };
}
