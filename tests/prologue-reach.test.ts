import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import { describe, expect, it } from 'vitest';
import { findLimb, reachFor } from '../src/prologue/reach';

const body = () => {
  const scene = new Scene(new NullEngine());
  scene.useRightHandedSystem = true;
  const node = (name: string, parent: TransformNode | null, y: number, q = Quaternion.Identity()) => {
    const one = new TransformNode(name, scene);
    one.parent = parent;
    one.position.y = y;
    one.rotationQuaternion = q;
    return one;
  };
  const root = node('corps', null, 0, Quaternion.RotationAxis(new Vector3(0, 1, 0), 0.8));
  root.position.set(2, 1, -3);
  root.scaling.setAll(1.3);
  const arm = node('upperarm.l', root, 1.4, Quaternion.RotationAxis(new Vector3(0, 0, 1), 2.4));
  const fore = node('lowerarm.l', arm, 0.4, Quaternion.RotationAxis(new Vector3(1, 0, 0), 0.5));
  node('wrist.l', fore, 0.36);
  return { root, limb: findLimb(root, 'l') };
};

describe('un bras qui se tend', () => {
  it('la main arrive sur le point demandé', () => {
    const { limb } = body();
    for (const [x, y, z] of [[0.5, 0.1, 0.4], [-0.3, 0.4, 0.3], [0.1, -0.6, 0.2]] as const) {
      const target = limb.shoulder.getAbsolutePosition().add(new Vector3(x, y, z));
      reachFor(limb, target, 1);
      limb.wrist.computeWorldMatrix(true);
      expect(Vector3.Distance(limb.wrist.getAbsolutePosition(), target)).toBeLessThan(0.01);
    }
  });

  it('trop loin, il se tend dans la bonne direction sans s’allonger', () => {
    const { limb } = body();
    const start = limb.shoulder.getAbsolutePosition().clone();
    reachFor(limb, start.add(new Vector3(0, 0, 9)), 1);
    limb.wrist.computeWorldMatrix(true);
    const end = limb.wrist.getAbsolutePosition().subtract(start);
    expect(end.length()).toBeCloseTo(0.76 * 1.3, 2);
    expect(end.z / end.length()).toBeGreaterThan(0.99);
  });

  it('à zéro, il ne touche à rien', () => {
    const { limb } = body();
    const before = limb.shoulder.rotationQuaternion!.clone();
    reachFor(limb, new Vector3(9, 9, 9), 0);
    expect(limb.shoulder.rotationQuaternion!.equals(before)).toBe(true);
  });
});
