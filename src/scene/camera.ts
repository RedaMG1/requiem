import { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import type { ActorId } from '../core/types';

export type Shot = 'title' | 'introFar' | 'introNear' | 'heroMenu' | 'heroAttack' | 'bossTurn' | 'counter' | 'ultimate' | 'impact' | 'broken' | 'enrage' | 'requiem' | 'endFar' | 'end';

export interface CameraRig {
  readonly camera: TargetCamera;
  cut(shot: Shot, focus: ActorId): void;
  blend(shot: Shot, focus: ActorId, ms: number): void;
  shake(power: number): void;
  /** Resserre le cadre, de 0 à 1, pendant qu'on attend un coup. */
  focus(amount: number): void;
  /** Petit à-coup vers l'avant, pour un choc net. */
  punch(power: number): void;
  update(dtMs: number, nowMs: number): void;
  /** Ce que le cadre ressent, de 0 à 1 : l'attente d'un coup, et le choc. */
  readonly tension: number;
  readonly jolt: number;
}

interface Pose {
  from: Vector3;
  to: Vector3;
  fov: number;
}

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** Cadrages du combat. `at` est la place du personnage suivi, `boss` celle du boss. */
const SHOTS: Record<Shot, (at: Vector3, boss: Vector3) => Pose> = {
  // Ouverture : au ras des bougies, puis jusqu'au visage.
  introFar: () => ({ from: v(1.75, 0.5, 8.6), to: v(-0.6, 3.2, -4), fov: 0.82 }),
  introNear: (_, boss) => ({ from: boss.add(v(-1.1, 4.2, 7.4)), to: boss.add(v(0, 5.2, 0.4)), fov: 0.72 }),
  title: () => ({ from: v(0.2, 1.0, 11.6), to: v(0, 4.0, -6), fov: 0.86 }),
  heroMenu: at => ({ from: at.add(v(1.35, 1.9, 4.2)), to: v(at.x * 0.3 - 0.25, 3.7, -3.4), fov: 0.92 }),
  // Mêlée : plein profil, le héros à gauche et le boss à droite. Mage : derrière son épaule, pour suivre la braise.
  heroAttack: (at, boss) =>
    at.x < -1
      ? { from: at.add(v(1.7, 2.0, 3.5)), to: v(-0.9, 3.1, boss.z + 1.4), fov: 0.9 }
      : { from: v(6.4, 1.7, boss.z + 6.1), to: v(-0.35, 2.75, boss.z + 1.5), fov: 0.96 },
  bossTurn: at => ({ from: v(at.x * 0.55 + 0.9, 2.6, at.z + 6.9), to: v(at.x * 0.68 - 0.1, 3.05, -1.2), fov: 0.88 }),
  // De profil aussi. Contre le colosse, le boss est à droite : on passe au-dessus de la duelliste, loin des colonnes et de sa lame.
  counter: (_, boss) =>
    boss.x > 1
      ? { from: boss.add(v(-1.6, 3.7, 7.6)), to: boss.add(v(1.5, 2.3, 1.2)), fov: 0.9 }
      : { from: boss.add(v(5.9, 1.6, 1.1)), to: boss.add(v(0, 2.8, 1.15)), fov: 1.0 },
  enrage: (_, boss) => ({ from: boss.add(v(0.9, 3.9, 6.2)), to: boss.add(v(0, 5.75, 0.4)), fov: 0.7 }),
  // Colosse et mage : de face, pendant qu'ils rassemblent leurs forces. Puis `impact` et `requiem` prennent la suite.
  ultimate: (at, boss) =>
    at.x < -1
      ? { from: at.add(v(1.7, 1.5, -3.9)), to: at.add(v(-0.1, 2.3, 0.2)), fov: 0.86 }
      : at.x > 1
        ? { from: at.add(v(-2.2, 1.7, -4.3)), to: at.add(v(0.1, 1.9, 0)), fov: 0.86 }
        : { from: v(6.0, 1.9, boss.z + 6.4), to: v(0.2, 2.6, boss.z + 2.0), fov: 0.98 },
  impact: (_, boss) => ({ from: v(4.5, 1.2, boss.z + 8.6), to: v(0.4, 2.9, boss.z + 2.0), fov: 1.02 }),
  requiem: () => ({ from: v(1.5, 2.3, 11.2), to: v(0, 4.1, -4), fov: 0.95 }),
  broken: (_, boss) => ({ from: boss.add(v(2.5, 1.4, 6.4)), to: boss.add(v(0, 3.0, 0.2)), fov: 0.82 }),
  // Entre la mage et la duelliste : le boss à terre, sous la lumière de la rosace.
  endFar: () => ({ from: v(-1.9, 1.5, 11.8), to: v(-0.3, 4.2, -6), fov: 0.9 }),
  end: () => ({ from: v(-1.9, 2.3, 10.2), to: v(-0.3, 3.1, -6), fov: 0.84 }),
};

/** Les cadrages sont pensés pour un écran au moins aussi large que ça. */
const NARROW = 1.5;
/**
 * Ouvre le cadre sur un écran étroit. À mi-chemin entre garder la hauteur, qui coupe les côtés,
 * et garder la largeur, qui déforme tout.
 */
export const frameFov = (fov: number, aspect: number): number =>
  aspect >= NARROW ? fov : 2 * Math.atan(Math.tan(fov / 2) * Math.sqrt(NARROW / aspect));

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
  let wanted = 0;
  let tight = 0;
  let kick = 0;

  const mix = (): Pose => {
    const t = ease(progress);
    return { from: Vector3.Lerp(from.from, to.from, t), to: Vector3.Lerp(from.to, to.to, t), fov: from.fov + (to.fov - from.fov) * t };
  };

  return {
    camera,
    get tension() {
      return tight;
    },
    get jolt() {
      return kick;
    },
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
    focus(amount) {
      wanted = amount;
    },
    punch(power) {
      kick = Math.max(kick, power);
    },
    update(dtMs, nowMs) {
      tight += (wanted - tight) * (1 - Math.exp(-dtMs / 90));
      kick = Math.max(0, kick - dtMs / 240);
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
      camera.fov = frameFov(current.fov * (1 - 0.055 * tight - 0.05 * kick * kick), scene.getEngine().getScreenAspectRatio());
    },
  };
}
