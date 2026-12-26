import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import type { Node } from '@gltf-transform/core';
import { describe, expect, test } from 'vitest';
import { Gait } from '../src/map/gait';
import { SPEED } from '../src/map/stride';
import { Handover } from '../src/map/handover';
import { createHands, type Grip, type Whose } from '../src/scene/hands';
import { openModel } from './blade';

const scene = new Scene(new NullEngine());
scene.useRightHandedSystem = true;

/** Le squelette d'un modèle, sans ses maillages : assez pour le poser et lire où sont ses os. */
async function skeleton(model: string) {
  const root = await openModel(model), nodes: TransformNode[] = [];
  const add = (from: Node, parent: TransformNode | null) => {
    const node = new TransformNode(from.getName(), scene);
    node.parent = parent;
    node.position = Vector3.FromArray(from.getTranslation());
    node.rotationQuaternion = Quaternion.FromArray(from.getRotation());
    node.scaling = Vector3.FromArray(from.getScale());
    nodes.push(node);
    for (const child of from.listChildren()) add(child, node);
  };
  for (const node of root.listScenes()[0]!.listChildren()) add(node, null);
  const find = (name: string) => nodes.find(node => node.name === name)!;
  const place = (name: string, inside?: string) => {
    for (const node of nodes) node.computeWorldMatrix(true);
    const at = find(name).getAbsolutePosition();
    return inside ? Vector3.TransformCoordinates(at, find(inside).getWorldMatrix().clone().invert()) : at.clone();
  };
  return { nodes, find, place };
}

describe.each([['brother', 'human'], ['boss', 'watcher']] as const)('les mains : %s', (model, whose: Whose) => {
  /** Le bout de chaque doigt, dans le repère de sa main : la paume regarde vers -z. */
  const tips = async (side: 'l' | 'r', grip: Grip) => {
    const { nodes, place } = await skeleton(model), hands = createHands(nodes, whose)!;
    const hand = side === 'l' ? hands.left : hands.right;
    hand.hold(grip);
    for (let i = 0; i < 60; i++) hand.close(16);
    return { slot: place(`handslot.${side}`, `hand.${side}`), ends: [1, 2, 3, 4, 5].map(f => ({ root: place(`finger${f}-1.${side}`, `hand.${side}`), end: place(`finger${f}-3.${side}`, `hand.${side}`) })) };
  };

  test.each(['l', 'r'] as const)('les doigts se ferment vers la paume, autour du manche : %s', async side => {
    const open = await tips(side, 'soft'), { slot, ends } = await tips(side, 'fist');
    ends.slice(1).forEach(({ root, end }, i) => {
      // Du côté de la paume, plus loin que le milieu du manche, et repliés par rapport à la main ouverte.
      expect(end.z).toBeLessThan(root.z - 0.03);
      expect(end.y).toBeLessThan(open.ends[i + 1]!.end.y - 0.03);
      expect(Math.hypot(end.y - slot.y, end.z - slot.z)).toBeLessThan(whose === 'human' ? 0.045 : 0.13);
    });
    // Le pouce passe de l'autre côté : devant les doigts, jamais dans la paume.
    expect(ends[0]!.end.z).toBeLessThan(slot.z);
  });

  test('les deux mains sont le reflet l’une de l’autre', async () => {
    for (const grip of ['soft', 'fist', 'run'] as const) {
      const [left, right] = [await tips('l', grip), await tips('r', grip)];
      left.ends.forEach(({ end }, i) => {
        const other = right.ends[i]!.end;
        expect(Math.hypot(end.x + other.x, end.y - other.y, end.z - other.z), `${grip}, doigt ${i + 1}`).toBeLessThan(0.004);
      });
    }
  });
});

test('un corps sans os aux doigts n’a pas de mains à fermer', async () => expect(createHands((await skeleton('mage')).nodes)).toBeNull());

describe('les bras, en ville', async () => {
  const { find, place } = await skeleton('brother');
  const gait = new Gait(find('Rig')), ride = { x: 0, y: 0, z: 0, yaw: 0, heading: 0, speed: 0, going: false }, rest = new Map(['hips'].map(name => [name, find(name).position.clone()]));
  /** Une image de marche, sur une pose de repos toujours la même. */
  const step = (speed: number, lamp: boolean) => {
    find('hips').position.copyFrom(rest.get('hips')!);
    find('hips').rotationQuaternion!.copyFromFloats(0, 0, 0, 1);
    for (const name of ['spine', 'chest']) find(name).rotationQuaternion!.copyFromFloats(0, 0, 0, 1);
    gait.lamp = lamp;
    ride.z += speed / 60;
    gait.update(1 / 60, Object.assign(ride, { speed, going: speed > 0 }), 0, 0, 0, () => 0);
    return Object.fromEntries(['chest', 'lowerarm.l', 'lowerarm.r', 'handslot.l', 'handslot.r'].map(name => [name, place(name, 'Rig')])) as Record<string, Vector3>;
  };

  test.each([0, SPEED.stroll, SPEED.jog, SPEED.sprint])('à %s m/s, ils restent près du corps', speed => {
    for (let i = 0; i < 90; i++) {
      const at = step(speed, true);
      for (const side of ['l', 'r']) {
        // Le coude ne s'écarte pas de plus de deux largeurs de main de l'épaule, et la main reste sous le buste.
        expect(Math.abs(at[`lowerarm.${side}`]!.x), `coude ${side}`).toBeLessThan(0.52);
        expect(Math.abs(at[`handslot.${side}`]!.x), `main ${side}`).toBeLessThan(0.62);
        expect(at[`handslot.${side}`]!.y, `hauteur ${side}`).toBeLessThan(at.chest!.y + 0.2);
      }
      // Celle qui porte la lanterne reste basse : la lanterne pend.
      expect(at['handslot.l']!.y).toBeLessThan(at.chest!.y - 0.12);
    }
  });
  test('la main qui porte la lanterne ne la secoue pas', () => {
    const swing = (hand: string) => {
      const seen = Array.from({ length: 90 }, () => step(SPEED.sprint, true)[hand]!.z);
      return Math.max(...seen) - Math.min(...seen);
    };
    expect(swing('handslot.l')).toBeLessThan(swing('handslot.r') * 0.45);
  });
});

test('de la marche au coup d’épée, le bras ne saute pas : il part d’où il était, et finit dans le geste', async () => {
  const { find } = await skeleton('brother'), arm = find('upperarm.r'), handover = new Handover(find('Rig'));
  const walking = Quaternion.RotationYawPitchRoll(0.2, 0.1, 0), striking = Quaternion.RotationYawPitchRoll(1.6, -0.9, 0.4);
  const between = (a: Quaternion, b: Quaternion) => 2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(a, b))));
  arm.rotationQuaternion!.copyFrom(walking);
  handover.keep();
  let last = walking.clone(), worst = 0;
  for (let i = 0; i < 12; i++) {
    arm.rotationQuaternion!.copyFrom(striking);
    handover.ease(1 / 60);
    worst = Math.max(worst, between(last, arm.rotationQuaternion!));
    last = arm.rotationQuaternion!.clone();
  }
  expect(worst).toBeLessThan(between(walking, striking) * 0.3);
  expect(between(last, striking)).toBeLessThan(1e-3);
});
