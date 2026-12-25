import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';
import { createMaterial, paintMesh, rgb } from '../scene/materials';
import type { Mark } from './types';

/** Les objets que l'histoire déplace : le bâton tombé, la bougie éteinte de la mère, et le bout de lame qui vole. */
export interface Props {
  readonly meshes: readonly AbstractMesh[];
  /** Le bâton de la petite, par terre. `null` : ramassé. */
  stick(where: Mark | null): void;
  /** Une bougie éteinte, dans cette main. */
  candle(hand: TransformNode | null): void;
  /** Le bout de l'épée part de ce point, tourne, et retombe. */
  shard(from: Vector3 | null, way?: Vector3): void;
  update(dtMs: number): void;
  clear(): void;
}

export function createProps(scene: Scene): Props {
  const material = createMaterial(scene, 'props', { color: Color3.White(), roughness: 0.82 });
  const steel = createMaterial(scene, 'shard', { color: rgb(0.62, 0.62, 0.64), roughness: 0.32, metallic: 0.9 });
  const rod = (height: number, bottom: number, top: number, y: number, color: Color3, sides = 9) => {
    const mesh = CreateCylinder('prop', { height, diameterBottom: bottom, diameterTop: top, tessellation: sides }, scene);
    mesh.position.y = y;
    paintMesh(mesh, color);
    return mesh;
  };
  const merge = (name: string, parts: Mesh[]) => {
    const mesh = Mesh.MergeMeshes(parts, true, true)!;
    mesh.name = name;
    mesh.material = material;
    mesh.receiveShadows = true;
    mesh.isPickable = false;
    mesh.setEnabled(false);
    return mesh;
  };
  const WOOD = rgb(0.4, 0.27, 0.15), THREAD = rgb(0.36, 0.05, 0.04), WAX = rgb(0.72, 0.62, 0.44), BRASS = rgb(0.3, 0.2, 0.09);
  const stick = merge('stick', [rod(1.28, 0.05, 0.042, 0, WOOD), ...[-0.5, -0.455, -0.41, -0.365].map(y => rod(0.036, 0.062, 0.062, y, THREAD))]);
  const candle = merge('spent', [rod(0.022, 0.17, 0.24, 0, BRASS, 16), rod(0.02, 0.24, 0.24, 0.02, BRASS, 16), rod(0.2, 0.085, 0.078, 0.12, WAX, 12), rod(0.026, 0.008, 0.006, 0.232, rgb(0.01, 0.01, 0.01), 5)]);
  const blade = CreateCylinder('shard', { height: 0.62, diameterBottom: 0.075, diameterTop: 0.004, tessellation: 4 }, scene);
  blade.scaling.z = 0.28;
  blade.material = steel;
  blade.isPickable = false;
  blade.setEnabled(false);
  const flight = { on: false, speed: new Vector3(), t: 0 };
  return {
    meshes: [stick, candle, blade],
    stick(where) {
      stick.setEnabled(where !== null);
      if (!where) return;
      stick.position.copyFrom(where.position);
      stick.position.y += 0.05;
      // Couché dans la poussière, pas tout à fait à plat.
      stick.rotation.set(1.52, where.facing + 0.9, 0.05);
    },
    candle(hand) {
      candle.setEnabled(hand !== null);
      candle.parent = hand;
      candle.position.set(0, 0.06, 0.05);
      candle.rotation.set(0, 0, 0);
    },
    shard(from, way) {
      flight.on = from !== null;
      blade.setEnabled(flight.on);
      if (!from) return;
      flight.t = 0;
      blade.position.copyFrom(from);
      flight.speed.set((way?.x ?? 0) * 1.4 + 1.1, 5.2, (way?.z ?? 1) * 1.8);
    },
    update(dtMs) {
      if (!flight.on) return;
      const dt = dtMs / 1000;
      flight.t += dt;
      flight.speed.y -= 9 * dt;
      blade.position.addInPlaceFromFloats(flight.speed.x * dt, flight.speed.y * dt, flight.speed.z * dt);
      blade.rotation.set(flight.t * 13, flight.t * 3, flight.t * 7);
      if (blade.position.y > 0.04) return;
      blade.position.y = 0.04;
      blade.rotation.set(1.5, flight.t, 0);
      flight.on = false;
    },
    clear() {
      stick.setEnabled(false);
      candle.setEnabled(false);
      blade.setEnabled(false);
      flight.on = false;
    },
  };
}
