import { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import { wrap } from '../map/smooth';
import { frameFov } from '../scene/camera';

/** Un cadre : d'où l'on regarde, quoi, et avec quel angle. */
export interface Frame {
  eye: Vector3;
  at: Vector3;
  fov: number;
}

/** La caméra du prologue : des plans de cinéma, tenus à la main. */
export interface Lens {
  readonly camera: TargetCamera;
  /** Coupe. `push` : elle avance ensuite vers son sujet, en unités par seconde. */
  cut(frame: Frame, push?: number): void;
  /** Glisse vers ce cadre. */
  glide(frame: Frame, ms: number, push?: number): void;
  /** Cadre recalculé à chaque image, pour suivre quelqu'un. `around` : elle fait le tour de lui pour y venir, sans lui passer au travers. */
  follow(track: (out: Frame) => void, ms?: number, around?: Vector3): void;
  /** S'arrête où elle est. */
  stay(): void;
  shake(power: number): void;
  punch(power: number): void;
  /** Resserre un peu, pendant qu'on attend un coup. */
  focus(amount: number): void;
  readonly jolt: number;
  update(dtMs: number, realMs: number): void;
}

const ease = (t: number) => t * t * (3 - 2 * t);
const frame = (): Frame => ({ eye: new Vector3(), at: new Vector3(), fov: 0.8 });
const copy = (from: Frame, to: Frame) => {
  to.eye.copyFrom(from.eye);
  to.at.copyFrom(from.at);
  to.fov = from.fov;
};

export function createLens(scene: Scene, calm: () => boolean): Lens {
  const camera = new TargetCamera('lens', new Vector3(0, 2, 8), scene);
  camera.minZ = 0.08;
  camera.maxZ = 900;
  const from = frame();
  const to = frame();
  const now = frame();
  const aim = new Vector3();
  let track: ((out: Frame) => void) | null = null;
  let pivot: Vector3 | null = null;
  let progress = 1;
  let duration = 1;
  let push = 0;
  let pushed = 0;
  let trauma = 0;
  let kick = 0;
  let wanted = 0;
  let tight = 0;
  let felt = 0;

  const aimFor = (next: Frame, ms: number, speed: number) => {
    copy(now, from);
    copy(next, to);
    track = pivot = null;
    progress = ms <= 0 ? 1 : 0;
    duration = Math.max(1, ms);
    push = speed;
    pushed = 0;
    if (ms <= 0) copy(to, now);
  };
  return {
    camera,
    cut: (next, speed = 0) => aimFor(next, 0, speed),
    glide: (next, ms, speed = 0) => aimFor(next, ms, speed),
    follow(next, ms = 0, around) {
      copy(now, from);
      track = next;
      pivot = around ?? null;
      progress = ms <= 0 ? 1 : 0;
      duration = Math.max(1, ms);
      push = pushed = 0;
    },
    stay() {
      aimFor({ eye: now.eye.clone(), at: now.at.clone(), fov: now.fov }, 0, 0);
    },
    shake(power) {
      if (!calm()) trauma = Math.min(1, trauma + power);
    },
    punch(power) {
      if (!calm()) kick = Math.max(kick, power);
    },
    focus(amount) {
      wanted = amount;
    },
    get jolt() {
      return kick;
    },
    update(dtMs, realMs) {
      progress = Math.min(1, progress + dtMs / duration);
      trauma = Math.max(0, trauma - realMs / 450);
      kick = Math.max(0, kick - realMs / 240);
      tight += (wanted - tight) * (1 - Math.exp(-dtMs / 90));
      felt += realMs * 0.001;
      track?.(to);
      const t = ease(progress);
      pushed += (push * dtMs) / 1000;
      Vector3.LerpToRef(from.eye, to.eye, t, now.eye);
      if (pivot && progress < 1) {
        const ax = from.eye.x - pivot.x, az = from.eye.z - pivot.z, bx = to.eye.x - pivot.x, bz = to.eye.z - pivot.z, a = Math.atan2(ax, az), turn = wrap(Math.atan2(bx, bz) - a) * t, far = Math.hypot(ax, az) * (1 - t) + Math.hypot(bx, bz) * t;
        now.eye.x = pivot.x + Math.sin(a + turn) * far;
        now.eye.z = pivot.z + Math.cos(a + turn) * far;
      }
      Vector3.LerpToRef(from.at, to.at, t, now.at);
      now.fov = from.fov + (to.fov - from.fov) * t;
      if (progress >= 1) copy(to, now);
      if (pushed !== 0) {
        aim.copyFrom(now.at).subtractInPlace(now.eye);
        const length = aim.length();
        // Elle ne traverse jamais son sujet.
        now.eye.addInPlace(aim.scaleInPlace(Math.min(pushed, length * 0.6) / length));
      }
      // Tenue à la main : elle respire, toujours un peu. Une secousse seulement après un choc.
      const sway = calm() ? 0 : 0.012;
      const jolt = trauma * trauma * 0.3;
      const x = Math.sin(felt * 0.83) * sway + Math.sin(felt * 1.9 + 1) * sway * 0.4 + Math.sin(felt * 61) * jolt;
      const y = Math.sin(felt * 1.07 + 2) * sway + Math.sin(felt * 73 + 1) * jolt;
      camera.position.copyFrom(now.eye);
      camera.position.x += x;
      camera.position.y += y;
      aim.copyFrom(now.at);
      aim.x += x * 0.45;
      aim.y += y * 0.45;
      camera.setTarget(aim);
      camera.fov = frameFov(now.fov * (1 - 0.05 * tight - 0.05 * kick * kick), scene.getEngine().getScreenAspectRatio());
    },
  };
}
