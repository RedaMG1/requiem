import { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import type { ActorId } from '../core/types';

export type Shot = 'title' | 'heroMenu' | 'heroAttack' | 'bossTurn' | 'counter' | 'enrage' | 'end';

export interface CameraRig {
  readonly camera: TargetCamera;
  cut(shot: Shot, focus: ActorId): void;
  blend(shot: Shot, focus: ActorId, ms: number): void;
  shake(power: number): void;
  update(dtMs: number, nowMs: number): void;
}

interface Pose {
  from: Vector3;
  to: Vector3;
  fov: number;
}

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** Cadrages du combat. `at` est la place du personnage suivi, `boss` celle du boss. */
const SHOTS: Record<Shot, (at: Vector3, boss: Vector3) => Pose> = {
  title: () => ({ from: v(0.2, 1.0, 11.6), to: v(0, 4.0, -6), fov: 0.86 }),
  heroMenu: at => ({ from: at.add(v(1.35, 1.9, 4.2)), to: v(at.x * 0.3 - 0.25, 3.7, -3.4), fov: 0.92 }),
  // Mêlée : plein profil, le héros à gauche et le boss à droite. Mage : derrière son épaule, pour suivre la braise.
  heroAttack: (at, boss) =>
    at.x < -1
      ? { from: at.add(v(1.7, 2.0, 3.5)), to: v(-0.9, 3.1, boss.z + 1.4), fov: 0.9 }
      : { from: v(6.3, 1.9, boss.z + 2.7), to: v(0, 2.75, boss.z + 1.75), fov: 1.0 },
  bossTurn: at => ({ from: v(at.x * 0.55 + 0.9, 2.6, at.z + 6.9), to: v(at.x * 0.45 - 0.1, 3.25, -1.2), fov: 0.86 }),
  // De profil aussi, du côté où aucune colonne ni aucun compagnon ne gêne.
  counter: (_, boss) => ({ from: boss.add(v(boss.x > 1 ? -4.8 : 5.9, 1.6, 1.1)), to: boss.add(v(0, 2.8, 1.15)), fov: 1.0 }),
  enrage: (_, boss) => ({ from: boss.add(v(0.9, 3.9, 6.2)), to: boss.add(v(0, 5.75, 0.4)), fov: 0.7 }),
  end: () => ({ from: v(-4.4, 1.6, 9.4), to: v(0.4, 2.6, -2), fov: 0.8 }),
};

const ease = (t: number) => t * t * (3 - 2 * t);

export function createCameraRig(scene: Scene, homeOf: (actor: ActorId) => Vector3, bossNow: () => Vector3): CameraRig {
  const camera = new TargetCamera('camera', new Vector3(0, 2, 12), scene);
  camera.minZ = 0.1;
  camera.maxZ = 60;
  const pose = (shot: Shot, focus: ActorId) => SHOTS[shot](homeOf(focus), shot === 'counter' ? bossNow() : homeOf('boss'));
  let from = pose('title', 'duelist');
  let to = from;
  let progress = 1;
  let duration = 1;
  let trauma = 0;

  const mix = (): Pose => {
    const t = ease(progress);
    return { from: Vector3.Lerp(from.from, to.from, t), to: Vector3.Lerp(from.to, to.to, t), fov: from.fov + (to.fov - from.fov) * t };
  };

  return {
    camera,
    cut(shot, focus) {
      from = to = pose(shot, focus);
      progress = 1;
    },
    blend(shot, focus, ms) {
      from = mix();
      to = pose(shot, focus);
      progress = 0;
      duration = Math.max(1, ms);
    },
    shake(power) {
      trauma = Math.min(1, trauma + power);
    },
    update(dtMs, nowMs) {
      progress = Math.min(1, progress + dtMs / duration);
      trauma = Math.max(0, trauma - dtMs / 450);
      const current = mix();
      const t = nowMs * 0.001;
      // Respiration lente en permanence, secousse seulement après un choc.
      const drift = v(Math.sin(t * 0.31) * 0.07, Math.sin(t * 0.47) * 0.05, 0);
      const jolt = trauma * trauma * 0.32;
      const shake = v(Math.sin(t * 61) * jolt, Math.sin(t * 73 + 1) * jolt, 0);
      camera.position.copyFrom(current.from).addInPlace(drift).addInPlace(shake);
      camera.setTarget(current.to.add(shake.scale(0.5)));
      camera.fov = current.fov;
    },
  };
}
