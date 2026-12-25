import '@babylonjs/core/Animations/animatable';
import { Animation } from '@babylonjs/core/Animations/animation';
import { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { bakeClips, ClipPlayer, Pose } from '../src/scene/pose';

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
const turned = (angle: number) => Quaternion.RotationAxis(Vector3.Up(), angle);
const strike = (angle = 1) => clip('strike', [[spine, 'rotationQuaternion', Animation.ANIMATIONTYPE_QUATERNION, Quaternion.Identity(), turned(angle)]]);
const idle = () => clip('idle', [[hand, 'position', Animation.ANIMATIONTYPE_VECTOR3, new Vector3(1, 2, 3), new Vector3(1, 5, 3)]]);
const angleOf = (node: TransformNode) => 2 * Math.atan2(node.rotationQuaternion!.y, node.rotationQuaternion!.w);

test('un geste se relit à n’importe quel instant, et s’arrête à sa dernière image', () => {
  const { bones, clips } = bakeClips([strike(), idle()]);
  const pose = new Pose(bones);
  for (const [at, expected] of [[0, 0], [0.5, 0.5], [0.77, 0.77], [1, 1], [9, 1]] as const) {
    pose.clear();
    pose.add(clips.get('strike')!, at, 1);
    pose.apply();
    expect(angleOf(spine)).toBeCloseTo(expected, 2);
  }
});
test('un geste qui ne parle pas d’un os le remet au repos, au lieu de garder la torsion du précédent', () => {
  const { bones, clips } = bakeClips([strike(), idle()]);
  const pose = new Pose(bones);
  pose.clear();
  pose.add(clips.get('strike')!, 1, 1);
  pose.apply();
  pose.clear();
  pose.add(clips.get('idle')!, 0.5, 1);
  pose.apply();
  expect(angleOf(spine)).toBeCloseTo(0);
  expect(hand.position.y).toBeCloseTo(3.5);
});
test('deux gestes se mélangent selon leur poids', () => {
  const { bones, clips } = bakeClips([strike(), idle()]);
  const pose = new Pose(bones);
  pose.clear();
  pose.add(clips.get('strike')!, 1, 0.25);
  pose.add(clips.get('idle')!, 1, 0.75);
  pose.apply();
  expect(angleOf(spine)).toBeCloseTo(0.25, 1);
  expect(hand.position.y).toBeCloseTo(2 + 3 * 0.75);
});
test('le mélange prend le plus court chemin, même quand un geste compte ses angles à l’envers', () => {
  const near = clip('near', [[spine, 'rotationQuaternion', Animation.ANIMATIONTYPE_QUATERNION, turned(0.2), turned(0.2)]]);
  const far = clip('far', [[spine, 'rotationQuaternion', Animation.ANIMATIONTYPE_QUATERNION, turned(0.4).scale(-1), turned(0.4).scale(-1)]]);
  const { bones, clips } = bakeClips([near, far]);
  const pose = new Pose(bones);
  pose.clear();
  pose.add(clips.get('near')!, 0, 0.5);
  pose.add(clips.get('far')!, 0, 0.5);
  pose.apply();
  expect(Math.abs(angleOf(spine) % Math.PI)).toBeCloseTo(0.3, 2);
});
test('un geste relancé pendant qu’il joue repart en fondu, sans saut', () => {
  const { bones, clips } = bakeClips([strike(), idle()]);
  const mixer = new ClipPlayer(clips, new Pose(bones));
  mixer.push('strike', { seconds: 0, speed: 1, loop: false, manual: false }, 0);
  for (let t = 0; t < 900; t += 10) mixer.update(10);
  const before = angleOf(spine);
  mixer.push('strike', { seconds: 0, speed: 1, loop: false, manual: false }, 100);
  mixer.update(10);
  expect(before).toBeGreaterThan(0.8);
  expect(Math.abs(angleOf(spine) - before)).toBeLessThan(0.15);
  for (let t = 0; t < 200; t += 10) mixer.update(10);
  expect(angleOf(spine)).toBeCloseTo(0.21, 1);
});
test('un geste posé image par image : on le recale sans fondu, sauf si on annonce un nouveau départ', () => {
  const { bones, clips } = bakeClips([strike(), idle()]);
  const mixer = new ClipPlayer(clips, new Pose(bones));
  mixer.hold('strike', 0.9, 60);
  mixer.update(200);
  mixer.hold('strike', 0.92, 60);
  mixer.update(10);
  expect(angleOf(spine)).toBeCloseTo(0.92);
  // Une seconde parade : le même geste, depuis le début.
  mixer.renew();
  mixer.hold('strike', 0, 60);
  mixer.update(10);
  expect(angleOf(spine)).toBeGreaterThan(0.7);
  for (let t = 0; t < 100; t += 10) {
    mixer.hold('strike', 0, 60);
    mixer.update(10);
  }
  expect(angleOf(spine)).toBeCloseTo(0);
});
test('le corps garde sa vitesse en changeant de geste, puis arrive sans à-coup', () => {
  // Le bras tourne à un radian par seconde ; le geste suivant le veut immobile, au départ.
  const still = () => clip('still', [[spine, 'rotationQuaternion', Animation.ANIMATIONTYPE_QUATERNION, turned(0), turned(0)]]);
  const { bones, clips } = bakeClips([strike(), still()]);
  const mixer = new ClipPlayer(clips, new Pose(bones));
  mixer.push('strike', { seconds: 0, speed: 1, loop: false, manual: false }, 0);
  for (let t = 0; t < 500; t += 10) mixer.update(10);
  const angles = [angleOf(spine)];
  mixer.push('still', { seconds: 0, speed: 1, loop: true, manual: false }, 200);
  for (let t = 0; t < 400; t += 10) {
    mixer.update(10);
    angles.push(angleOf(spine));
  }
  // Un fondu reculerait tout de suite : lui continue d'abord dans son élan.
  expect(angles[1]! - angles[0]!).toBeGreaterThan(0.004);
  const steps = angles.slice(1).map((a, i) => a - angles[i]!);
  for (let i = 1; i < steps.length; i++) expect(Math.abs(steps[i]! - steps[i - 1]!)).toBeLessThan(0.008);
  expect(angles.at(-1)).toBeCloseTo(0, 5);
});
test('interrompue en plein milieu, une transition repart de là où elle en est', () => {
  const { bones, clips } = bakeClips([strike(), idle()]);
  const mixer = new ClipPlayer(clips, new Pose(bones));
  mixer.push('strike', { seconds: 1, speed: 1, loop: false, manual: false }, 0);
  mixer.update(10);
  let last = angleOf(spine);
  for (let i = 0; i < 60; i++) {
    if (i % 7 === 0) mixer.push(i % 14 ? 'strike' : 'idle', { seconds: 0, speed: 1, loop: false, manual: false }, 90);
    mixer.update(10);
    expect(Math.abs(angleOf(spine) - last)).toBeLessThan(0.19);
    last = angleOf(spine);
  }
});
test('les gestes d’origine ne servent plus : rien ne tourne en double', () => {
  const groups = [strike(), idle()];
  bakeClips(groups);
  expect(scene.animationGroups).toHaveLength(0);
});
