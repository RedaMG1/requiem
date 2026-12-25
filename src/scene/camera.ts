import { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import type { ActorId } from '../core/types';

export type Shot = 'title' | 'introFar' | 'introNear' | 'heroMenu' | 'heroAttack' | 'finisher' | 'draw' | 'lunge' | 'charge' | 'bossTurn' | 'bossHigh' | 'counter' | 'together' | 'ultimate' | 'impact' | 'broken' | 'enrage' | 'requiem' | 'endFar' | 'end';

export interface CameraRig {
  readonly camera: TargetCamera;
  cut(shot: Shot, focus: ActorId): void;
  blend(shot: Shot, focus: ActorId, ms: number): void;
  shake(power: number): void;
  /** Resserre le cadre, de 0 à 1, pendant qu'on attend un coup. */
  focus(amount: number): void;
  /** Petit à-coup vers l'avant, pour un choc net. */
  punch(power: number): void;
  /** Taille de l'adversaire, comparée au Veilleur : le cadre descend pour garder son visage. */
  stature: number;
  /** Assombrit l'image autour des lames pendant ce temps de jeu. */
  dim(ms: number): void;
  /** `realMs` : temps écoulé pour le joueur. Un choc dure autant pour lui, même quand le jeu ralentit. */
  update(dtMs: number, nowMs: number, realMs?: number): void;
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
  // Coup final : au ras du sol, le boss au-dessus de nous.
  finisher: (_, boss) => ({ from: boss.add(v(3.0, 0.7, 6.9)), to: boss.add(v(-0.35, 2.7, 0.2)), fov: 0.96 }),
  // Estocade : son visage et sa lame de près, puis la nef de profil quand elle part.
  draw: at => ({ from: at.add(v(-2.5, 1.1, -2.9)), to: at.add(v(-0.5, 1.65, 0.5)), fov: 0.86 }),
  lunge: (_, boss) => ({ from: v(7.0, 1.35, boss.z + 4.6), to: v(0, 2.0, boss.z + 3.0), fov: 1.04 }),
  // Bélier : il fonce vers nous.
  charge: (at, boss) => ({ from: v(at.x * 0.1 - 0.2, 0.95, boss.z + 3.5), to: at.add(v(-0.5, 1.7, 0)), fov: 0.9 }),
  bossTurn: at => ({ from: v(at.x * 0.55 + 0.9, 2.6, at.z + 6.9), to: v(at.x * 0.68 - 0.1, 3.05, -1.2), fov: 0.88 }),
  // Il lève sa lame au ciel : plus bas, et tourné vers le haut, pour la suivre là-haut sans perdre celui qu'il vise.
  bossHigh: at => ({ from: v(at.x * 0.55 + 0.9, 1.95, at.z + 7.1), to: v(at.x * 0.68 - 0.1, 3.95, -1.2), fov: 1.0 }),
  // Contre : au ras du sol, derrière l'épaule du héros, du côté où aucun allié ne cache la vue.
  counter: (_, boss) => {
    const side = boss.x > 1 ? -1 : 1;
    return { from: boss.add(v(1.9 * side, 0.65, 5.9)), to: boss.add(v(-0.25 * side, 2.7, 0)), fov: 1.0 };
  },
  // Contre à trois : de haut, pour les voir converger.
  together: (_, boss) => ({ from: boss.add(v(-4.4, 3.1, 8.6)), to: boss.add(v(1.3, 2.0, 1.4)), fov: 0.98 }),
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
  // Il est à genoux, accroché à son épée : assez loin pour voir l'homme, la lame et la pierre.
  broken: (_, boss) => ({ from: boss.add(v(2.35, 1.35, 6.8)), to: boss.add(v(0, 3.05, 0.4)), fov: 0.94 }),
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

/** Ses coups, vus de profil. Le frère porte du sombre contre une robe sombre : on s'approche, et on vise un peu plus vers lui. */
const HIS_BLOWS: readonly Shot[] = ['heroAttack', 'finisher', 'lunge', 'counter', 'ultimate'];
const CLOSE_IN = 0.76;

/** Ces cadrages regardent un héros : la taille de l'adversaire n'y change rien. */
const ON_HERO: readonly Shot[] = ['draw', 'charge', 'ultimate'];
/** Ceux-ci sont à hauteur de son visage : la caméra descend avec lui. */
const ON_FACE: readonly Shot[] = ['introNear', 'enrage', 'together'];

const ease = (t: number) => t * t * (3 - 2 * t);

export function createCameraRig(scene: Scene, homeOf: (actor: ActorId) => Vector3, bossNow: () => Vector3, close = false): CameraRig {
  const camera = new TargetCamera('camera', new Vector3(0, 2, 12), scene);
  camera.minZ = 0.1;
  camera.maxZ = 60;
  let stature = 1;
  const pose = (shot: Shot, focus: ActorId): Pose => {
    const seen = framed(shot, focus);
    if (!close || focus !== 'duelist' || !HIS_BLOWS.includes(shot)) return seen;
    const boss = shot === 'counter' ? bossNow() : homeOf('boss');
    const to = Vector3.Lerp(seen.to, boss.add(v(0, 1.7, 3.6)), 0.35);
    return { from: Vector3.Lerp(to, seen.from, CLOSE_IN), to, fov: seen.fov };
  };
  const framed = (shot: Shot, focus: ActorId): Pose => {
    const { from, to, fov } = SHOTS[shot](homeOf(focus), shot === 'counter' || shot === 'together' ? bossNow() : homeOf('boss'));
    if (stature === 1 || ON_HERO.includes(shot)) return { from, to, fov };
    const low = 0.25 + 0.75 * stature;
    return { from: ON_FACE.includes(shot) ? v(from.x, from.y * low, from.z) : from, to: v(to.x, to.y * low, to.z), fov };
  };
  let from = pose('title', 'duelist');
  let to = from;
  let progress = 1;
  let duration = 1;
  let trauma = 0;
  let wanted = 0;
  let tight = 0;
  let gloomMs = 0;
  let kick = 0;
  /** Temps réel, en secondes, pour la secousse. */
  let felt = 0;

  const mix = (): Pose => {
    const t = ease(progress);
    return { from: Vector3.Lerp(from.from, to.from, t), to: Vector3.Lerp(from.to, to.to, t), fov: from.fov + (to.fov - from.fov) * t };
  };

  return {
    camera,
    get stature() {
      return stature;
    },
    set stature(value) {
      stature = value;
    },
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
    dim(ms) {
      gloomMs = ms;
    },
    update(dtMs, nowMs, realMs = dtMs) {
      gloomMs -= dtMs;
      tight += (Math.max(wanted, gloomMs > 0 ? 1 : 0) - tight) * (1 - Math.exp(-dtMs / 90));
      kick = Math.max(0, kick - realMs / 240);
      progress = Math.min(1, progress + dtMs / duration);
      trauma = Math.max(0, trauma - realMs / 450);
      felt += realMs * 0.001;
      const current = mix();
      const t = nowMs * 0.001;
      // Respiration lente en permanence, secousse seulement après un choc.
      const drift = v(Math.sin(t * 0.31) * 0.07, Math.sin(t * 0.47) * 0.05, 0);
      const jolt = trauma * trauma * 0.32;
      const shake = v(Math.sin(felt * 61) * jolt, Math.sin(felt * 73 + 1) * jolt, 0);
      camera.position.copyFrom(current.from).addInPlace(drift).addInPlace(shake);
      camera.setTarget(current.to.add(shake.scale(0.5)));
      camera.fov = frameFov(current.fov * (1 - 0.055 * tight - 0.05 * kick * kick), scene.getEngine().getScreenAspectRatio());
    },
  };
}
