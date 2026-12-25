import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Gait, SPEED } from './gait';
import type { Body } from './plan';
import { smoothDamp, type Spring, turnDamp, wrap } from './smooth';

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const spring = (value = 0): Spring => ({ value, speed: 0 });

/** Le terrain sous ses pieds : sa hauteur, et ce qui l'arrête. */
export interface Terrain {
  ground(x: number, z: number): number;
  /** Ramène le corps là où il a le droit d'être, en le laissant glisser le long des murs. */
  slide(body: Body): void;
}
/** Ce que le joueur demande. `course` : l'angle de sa route. `want` : son allure, en m/s, 0 pour s'arrêter. `yaw` : où regarde la caméra. */
export interface Wish { course: number; want: number; run: boolean; yaw: number }

/**
 * Le corps que le joueur dirige, en ville comme dans le prologue : une amorce, un freinage, un virage penché, et des pieds qui ne glissent pas.
 * Chaque grandeur a son amorti : rien ne change d'un coup.
 */
export class Walker {
  readonly pos = new Vector3();
  readonly vx = spring();
  readonly vz = spring();
  readonly face = spring(Math.PI);
  readonly lean = spring();
  readonly bank = spring();
  readonly ahead = spring();
  readonly height = spring();
  readonly pace = spring();
  readonly gait: Gait;
  private readonly body: Body = { x: 0, z: 0, vx: 0, vz: 0 };

  constructor(readonly root: TransformNode, private readonly terrain: Terrain) {
    this.gait = new Gait(root);
  }

  /** Pose le corps là, arrêté. */
  place(x: number, z: number, face: number): void {
    this.pos.set(x, this.terrain.ground(x, z), z);
    this.rest();
    this.height.value = this.pos.y;
    this.height.speed = 0;
    this.face.value = face;
    this.face.speed = 0;
  }
  /** Coupe son élan. */
  rest(): void {
    for (const k of [this.vx, this.vz, this.lean, this.bank, this.ahead, this.pace]) k.value = k.speed = 0;
  }

  private readonly floorAt = (forward: number, side: number): number => {
    const { pos, terrain } = this, s = Math.sin(this.face.value), c = Math.cos(this.face.value), k = 1.05;
    return clamp((terrain.ground(pos.x + (s * forward + c * side) * k, pos.z + (c * forward - s * side) * k) - pos.y) / k, -0.5, 0.5);
  };

  /** Avance d'une image. Rend la vitesse vraiment parcourue. */
  move(dt: number, { course, want, run, yaw }: Wish): number {
    const { pos, vx, vz, face, body, terrain } = this, going = want > 0;
    // Vitesse : elle part vite, s'arrête un peu plus vite encore, et tourne sans angle.
    const ease = going ? (run ? 0.24 : 0.17) : 0.13, ox = vx.value, oz = vz.value;
    smoothDamp(vx, Math.sin(course) * want, ease, dt);
    smoothDamp(vz, Math.cos(course) * want, ease, dt);
    const bx = pos.x, bz = pos.z;
    body.x = pos.x + vx.value * dt; body.z = pos.z + vz.value * dt; body.vx = vx.value; body.vz = vz.value;
    terrain.slide(body);
    pos.x = body.x; pos.z = body.z; vx.value = body.vx; vz.value = body.vz;
    pos.y = smoothDamp(this.height, terrain.ground(pos.x, pos.z), 0.07, dt);
    // En demi-tour, il continue de poser ses pas.
    const moved = smoothDamp(this.pace, Math.max(Math.hypot(pos.x - bx, pos.z - bz) / Math.max(dt, 1e-4), going && Math.abs(wrap(course - face.value)) > 0.5 ? SPEED.jog * 0.6 : 0), 0.1, dt);
    // Il se tourne vers sa route, se penche dans les virages, et son regard y arrive avant son corps.
    const turning = face.speed;
    if (going) turnDamp(face, course, run ? 0.13 : 0.16, dt); else smoothDamp(face, face.value, 0.1, dt);
    const s = Math.sin(face.value), c = Math.cos(face.value), push = ((vx.value - ox) * s + (vz.value - oz) * c) / Math.max(dt, 1e-3);
    smoothDamp(this.lean, clamp(push * 0.012, -0.16, 0.2), 0.14, dt);
    smoothDamp(this.bank, clamp(-turning * moved * 0.011, -0.24, 0.24), 0.13, dt);
    smoothDamp(this.ahead, going ? clamp(wrap(course - face.value) * 0.8, -0.8, 0.8) : clamp(wrap(yaw + Math.PI - face.value) * 0.35, -0.5, 0.5), 0.16, dt);
    this.root.position.copyFrom(pos);
    this.root.rotation.y = face.value;
    return moved;
  }

  /** À appeler après la pose de repos : la marche se pose par-dessus. */
  stride(dt: number, moved: number): void {
    this.gait.update(dt, moved, this.lean.value, this.bank.value, this.ahead.value, this.floorAt);
  }
}
