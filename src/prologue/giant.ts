import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { createActor } from '../scene/actor';
import { createCrown } from '../scene/candles';
import type { Torso } from '../scene/choreography';
import { ACTORS } from '../scene/engine';
import { createKit, loadSkins } from '../scene/materials';
import type { Edge } from '../scene/trails';
import { createVeilleur } from '../scene/veilleur';
import { reachFor } from '../scene/reach';

/** Le Veilleur, le même qu'en combat, dehors dans la nuit. */
export interface Giant {
  readonly root: TransformNode;
  /** Le milieu du masque. */
  readonly eyes: TransformNode;
  readonly chest: TransformNode;
  readonly leftHand: TransformNode;
  readonly rightHand: TransformNode;
  /** Le tranchant de sa lame. */
  readonly edge: Edge;
  /** Pointe de sa lame, dans le repère du monde. */
  readonly tip: () => Vector3;
  readonly meshes: readonly AbstractMesh[];
  readonly casters: readonly AbstractMesh[];
  play(clip: string, options?: { loop?: boolean; fadeMs?: number; speed?: number }): void;
  hold(clip: string, seconds: number, fadeMs?: number): void;
  duration(clip: string): number;
  bend(weight: number, lean: number, torso: Torso): void;
  /** Tend ce bras vers un point. `amount` : de 0 à 1. */
  reach(side: 'left' | 'right', target: Vector3, amount: number): void;
  crack(amount: number): void;
  /** Un choc : sa robe part de ce côté, puis revient. */
  shove(x: number, z: number): void;
  look(at: Vector3 | null): void;
  arm(on: boolean): void;
  setEnabled(on: boolean): void;
  update(dtMs: number, nowMs: number): void;
}

export async function createGiant(scene: Scene): Promise<Giant> {
  const kit = createKit(scene, await loadSkins(scene));
  const actor = await createActor(scene, ACTORS.boss, null, kit.satin);
  const { weapon, meshes } = actor;
  const costume = createVeilleur(scene, actor, kit);
  // Sous la lune, ses mains et son masque brilleraient plus que la lune elle-même.
  [costume.material.directIntensity, costume.material.environmentIntensity] = [1.05, 1.3];
  const crown = createCrown(scene, costume.skull, costume.flames, 1.25);
  for (const mesh of meshes) {
    mesh.receiveShadows = true;
    mesh.alwaysSelectAsActiveMesh = true;
  }
  const [left, right] = actor.arms;
  const arms = { left: { limb: left, target: new Vector3(), amount: 0 }, right: { limb: right, target: new Vector3(), amount: 0 } };
  const hidden = actor.root;
  let watched: Vector3 | null = null;
  const tip = new Vector3();
  const eyes = new TransformNode('mask', scene);
  eyes.parent = costume.skull;
  eyes.position.copyFrom(costume.face);
  const nodes = actor.root.getDescendants(false) as TransformNode[];
  const leftHand = nodes.find(n => n.name === 'hand.l')!;
  return {
    root: actor.root,
    eyes,
    chest: actor.chest,
    leftHand,
    rightHand: actor.hand,
    edge: weapon,
    tip() {
      weapon.node.computeWorldMatrix(true);
      return Vector3.TransformCoordinatesToRef(weapon.tip, weapon.node.getWorldMatrix(), tip);
    },
    meshes,
    casters: [...costume.silhouette, weapon.blade],
    play: (clip, options) => actor.play(clip, options),
    hold: (clip, seconds, fadeMs) => actor.setClipTime(clip, seconds, fadeMs),
    duration: clip => actor.duration(clip),
    bend(weight, lean, { twist, arch }) {
      actor.crouch = weight;
      actor.root.rotation.x = lean;
      actor.twist = twist;
      actor.arch = arch;
    },
    reach(side, target, amount) {
      arms[side].target.copyFrom(target);
      arms[side].amount = amount;
    },
    crack: amount => costume.setCracks(amount),
    shove: (x, z) => costume.shove?.(x, z),
    look(at) {
      watched = at;
    },
    arm(on) {
      for (const mesh of weapon.meshes) mesh.setEnabled(on);
    },
    setEnabled(on) {
      hidden.setEnabled(on);
      crown.setEnabled(on);
    },
    update(dtMs, nowMs) {
      if (!hidden.isEnabled()) return;
      actor.update(dtMs, watched);
      for (const { limb, target, amount } of [arms.left, arms.right]) reachFor(limb, target, amount);
      costume.update(dtMs, nowMs);
      crown.update(dtMs, nowMs);
    },
  };
}
