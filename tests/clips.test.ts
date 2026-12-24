import '@babylonjs/core/Animations/animatable';
import { Animation } from '@babylonjs/core/Animations/animation';
import { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { completeClips } from '../src/scene/clips';

let engine: NullEngine;
let scene: Scene;
let spine: TransformNode;
let hand: TransformNode;
beforeEach(() => {
  engine = new NullEngine();
  scene = new Scene(engine);
  spine = new TransformNode('spine', scene);
  spine.rotationQuaternion = Quaternion.Identity();
  hand = new TransformNode('hand', scene);
  hand.position.set(1, 2, 3);
});
afterEach(() => engine.dispose());

/** Geste d'une seconde, de la pose de repos jusqu'à `end`. */
const clip = (name: string, parts: [TransformNode, string, number, unknown, unknown][]) => {
  const group = new AnimationGroup(name, scene);
  for (const [target, property, type, from, to] of parts) {
    const animation = new Animation(`${name}-${property}`, property, 60, type);
    animation.setKeys([{ frame: 0, value: from }, { frame: 60, value: to }]);
    group.addTargetedAnimation(animation, target);
  }
  return group;
};
const show = (group: AnimationGroup, frame: number) => {
  group.start(false);
  group.pause();
  group.goToFrame(frame);
};

test('un geste qui ne parle pas d’un os le remet au repos, au lieu de garder la torsion du précédent', () => {
  const twisted = Quaternion.RotationAxis(Vector3.Up(), 1);
  const strike = clip('strike', [[spine, 'rotationQuaternion', Animation.ANIMATIONTYPE_QUATERNION, Quaternion.Identity(), twisted]]);
  const idle = clip('idle', [[hand, 'position', Animation.ANIMATIONTYPE_VECTOR3, new Vector3(1, 2, 3), new Vector3(1, 5, 3)]]);
  completeClips([strike, idle]);

  show(strike, 60);
  expect(spine.rotationQuaternion!.equalsWithEpsilon(twisted, 1e-6)).toBe(true);
  strike.stop();
  show(idle, 30);
  expect(spine.rotationQuaternion!.equalsWithEpsilon(Quaternion.Identity(), 1e-6)).toBe(true);
  expect(hand.position.y).toBeCloseTo(3.5);
  idle.stop();
  show(strike, 0);
  expect(hand.position.asArray()).toEqual([1, 2, 3]);
});
test('un os déjà animé garde ses propres images, et la durée du geste ne change pas', () => {
  const idle = clip('idle', [[hand, 'position', Animation.ANIMATIONTYPE_VECTOR3, new Vector3(1, 2, 3), new Vector3(1, 5, 3)]]);
  completeClips([idle]);
  expect(idle.targetedAnimations).toHaveLength(1);
  expect([idle.from, idle.to]).toEqual([0, 60]);
});
