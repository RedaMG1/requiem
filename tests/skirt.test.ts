import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import { describe, expect, test } from 'vitest';
import { createSkirt } from '../src/scene/skirt';

const ROBE = [1.26, 0.94, 0.62, 0.3, 0], CAPE = [1.45, 1.08, 0.72, 0.36, 0];

/** Un Veilleur réduit à ses os, debout, tourné vers les z positifs. */
const body = (scale = 1) => {
  const scene = new Scene(new NullEngine());
  scene.useRightHandedSystem = true;
  const node = (name: string, parent: TransformNode | null, y: number) => {
    const one = new TransformNode(name, scene);
    one.parent = parent;
    one.position.y = y;
    one.rotationQuaternion = Quaternion.Identity();
    return one;
  };
  const root = node('corps', null, 0);
  root.scaling.setAll(scale);
  const hips = node('hips', root, 1.57), chest = node('chest', hips, 0.567);
  const chain = (name: string, heights: number[]) => heights.map((y, i) => node(`${name}.${i + 1}`, root, y));
  const robe = chain('robe', ROBE), cape = chain('cape', CAPE);
  const skirt = createSkirt({ root, hips, chest, robe, cape });
  const at = (one: TransformNode) => (one.computeWorldMatrix(true), one.getAbsolutePosition().clone());
  const run = (frames: number, dt = 16) => { for (let i = 0; i < frames; i++) skirt.update(dt, i * dt); };
  return { root, hips, chest, robe, cape, skirt, at, run };
};

describe('la robe et la cape du modèle', () => {
  test.each([1, 2.3])('debout, chaque anneau reste à sa hauteur, échelle %s', scale => {
    const { robe, cape, at, run } = body(scale);
    run(60);
    robe.forEach((ring, i) => expect(at(ring).y).toBeCloseTo(ROBE[i]! * scale, 3));
    cape.forEach((ring, i) => expect(at(ring).y).toBeCloseTo(CAPE[i]! * scale, 3));
  });
  test('un pas : l’ourlet traîne, puis rattrape', () => {
    const { root, robe, at, run } = body();
    run(30);
    root.position.x = 0.5;
    run(1);
    const hem = robe.at(-1)!;
    expect(at(hem).x).toBeLessThan(0.15);
    expect(at(robe[0]!).x).toBeGreaterThan(at(hem).x);
    run(400);
    expect(at(hem).x).toBeCloseTo(0.5, 1);
  });
  test('à genoux, la robe se tasse et s’étale, sans passer sous le sol', () => {
    const { hips, robe, at, run } = body();
    run(10);
    hips.position.y = 0.8;
    run(200);
    for (const ring of robe) {
      expect(at(ring).y).toBeGreaterThan(-0.001);
      expect(ring.scaling.x).toBeGreaterThan(1.15);
    }
  });
  test('un choc, même violent, ne fait jamais passer la cape devant la robe', () => {
    const { robe, cape, skirt, at, run } = body();
    run(30);
    skirt.shove(0, 14);
    for (let i = 0; i < 120; i++) {
      run(1);
      cape.forEach((ring, k) => {
        // Les deux ourlets sont à la même hauteur : on les compare là.
        if (k === cape.length - 1) expect(at(ring).z - at(robe.at(-1)!).z).toBeLessThan(0.08);
        for (const v of [...at(ring).asArray(), ...ring.rotationQuaternion!.asArray()]) expect(Number.isFinite(v)).toBe(true);
      });
    }
  });
  test('tombé, puis relevé, tout reprend sa place', () => {
    const { root, hips, robe, at, run } = body();
    run(10);
    hips.rotationQuaternion = Quaternion.RotationAxis(new Vector3(1, 0, 0), -Math.PI / 2);
    hips.position.y = 0.2;
    run(120, 33);
    hips.rotationQuaternion = Quaternion.Identity();
    hips.position.y = 1.57;
    run(600);
    expect(at(robe.at(-1)!).subtract(root.position).length()).toBeLessThan(0.1);
    expect(robe[2]!.scaling.x).toBeCloseTo(1, 2);
  });
});
