import type { Material } from '@babylonjs/core/Materials/material';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { Walker } from './walker';

/** La couleur de sa flamme, et sa portée : la même lanterne éclaire la ville et le prologue. */
export const FLAME = { color: [1, 0.55, 0.24], range: 17, power: 46 } as const;
/** Du sol au centre de la lanterne posée. */
const STANDING = 0.64;

/** La lanterne du frère. Forme provisoire, à remplacer par le modèle d'Astra. */
export interface Lamp {
  readonly root: TransformNode;
  readonly meshes: readonly AbstractMesh[];
  /** Là où mettre la lumière. */
  readonly glow: Vector3;
  /** Pend à cette main, avec un léger balancement. */
  hang(hand: TransformNode, walker: Walker, moved: number): void;
  /** Posée par terre. */
  stand(x: number, y: number, z: number, turn: number): void;
}
/** Le vacillement de la flamme, autour de 1. */
export const flicker = (time: number): number => 0.92 + 0.06 * Math.sin(time * 9.1) + 0.04 * Math.sin(time * 21.7);

export function createLamp(scene: Scene, iron: Material, fire: Material): Lamp {
  const root = new TransformNode('lamp', scene);
  const parts = ([[0.34, 0.34, 0.05, 0], [0.3, 0.12, 0.12, 0.42], [0.05, 0.05, 0.2, 0.52]] as const).map(([b, t, h, y]) => { const m = CreateCylinder('lp', { height: h, diameterBottom: b, diameterTop: t, tessellation: 8 }, scene); m.position.y = y - 0.62; m.material = iron; return m; });
  for (let i = 0; i < 4; i++) { const m = CreateCylinder('lb', { height: 0.4, diameter: 0.03, tessellation: 5 }, scene), a = i * Math.PI / 2 + 0.78; m.position.set(Math.cos(a) * 0.14, -0.4, Math.sin(a) * 0.14); m.material = iron; parts.push(m); }
  const frame = Mesh.MergeMeshes(parts, true)!; // tout le fer en un seul dessin
  const bulb = CreateSphere('bulb', { diameter: 0.2, segments: 8 }, scene);
  bulb.position.y = -0.4; bulb.scaling.y = 1.4; bulb.material = fire;
  const meshes = [frame, bulb];
  for (const m of meshes) { m.parent = root; m.isPickable = false; }
  const glow = new Vector3();
  return {
    root, meshes, glow,
    hang(hand, { face, lean, bank, gait }, moved) {
      const s = Math.sin(face.value), c = Math.cos(face.value), alive = Math.min(1, moved);
      hand.computeWorldMatrix(true);
      root.position.copyFrom(hand.getAbsolutePosition());
      root.position.x += c * 0.1; root.position.z -= s * 0.1;
      root.rotation.set(-lean.value * 1.2 + Math.sin(gait.phase * 12.57) * 0.05 * alive, face.value, bank.value * 1.3 + Math.sin(gait.phase * 6.28) * 0.09 * alive);
      glow.set(root.position.x + s * 0.35, root.position.y - 0.1, root.position.z + c * 0.35);
    },
    stand(x, y, z, turn) {
      root.position.set(x, y + STANDING, z);
      root.rotation.set(0, turn, 0);
      glow.set(x, y + 0.75, z);
    },
  };
}
