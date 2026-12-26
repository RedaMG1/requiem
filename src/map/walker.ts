import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Gait } from './gait';
import type { Body } from './plan';
import { smoothDamp, type Spring, turnDamp, wrap } from './smooth';
import type { Ride, Tread } from './steps';

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const spring = (value = 0): Spring => ({ value, speed: 0 });
/** Pivoter fait marcher les pieds : allure, en m/s, par radian par seconde. */
const PIVOT = 0.24;
const LEAP = 1.5;
/** Contre un mur, il pousse un instant, puis se tient debout. */
const BLOCKED = { pace: 0.3, seconds: 0.22 };

/** Le terrain sous ses pieds : sa hauteur, et ce qui l'arrête. */
export interface Terrain {
  ground(x: number, z: number): number;
  /** Le dessus exact de ce qu'on foule, marche par marche. Sans lui, c'est `ground`. */
  tread?: Tread;
  /** Ramène le corps là où il a le droit d'être, en le laissant glisser le long des murs. */
  slide(body: Body): void;
}
/** Ce que le joueur demande. `course` : l'angle de sa route. `want` : son allure, en m/s, 0 pour s'arrêter. `yaw` : où regarde la caméra. `turn` : vers où se tourner, si ce n'est pas vers sa route. */
export interface Wish { course: number; want: number; run: boolean; yaw: number; turn?: number }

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
  private readonly ride: Ride = { x: 0, y: 0, z: 0, yaw: Math.PI, heading: Math.PI, speed: 0, going: false };
  private readonly tread: Tread;
  /** Temps passé à pousser contre un mur. */
  private stuck = 0;
  /** Où étaient ses pieds : plus loin que ça d'une image à l'autre, on l'a déplacé, il n'a pas marché. */
  private last = { x: 0, z: 0 };

  constructor(readonly root: TransformNode, private readonly terrain: Terrain) {
    this.gait = new Gait(root);
    this.tread = terrain.tread ?? ((x, z) => terrain.ground(x, z));
  }

  /** Pose le corps là, arrêté, les deux pieds au sol. */
  place(x: number, z: number, face: number): void {
    this.pos.set(x, this.terrain.ground(x, z), z);
    this.rest();
    this.height.value = this.pos.y;
    this.height.speed = 0;
    this.face.value = face;
    this.face.speed = 0;
    this.stuck = 0;
    this.gait.place(this.where(false), this.tread);
    this.last = { x, z };
  }
  /** Coupe son élan. */
  rest(): void {
    for (const k of [this.vx, this.vz, this.lean, this.bank, this.ahead, this.pace]) k.value = k.speed = 0;
  }

  /** Où en est le corps, pour ses jambes. */
  private where(going: boolean): Ride {
    const { ride, pos, vx, vz, face } = this, real = Math.hypot(vx.value, vz.value);
    ride.x = pos.x; ride.y = pos.y; ride.z = pos.z; ride.yaw = face.value;
    // Il pose ses pas dans le sens où il avance, même s'il regarde encore ailleurs.
    const drift = real > 0.4 ? wrap(Math.atan2(vx.value, vz.value) - face.value) : 0;
    ride.heading = face.value + drift * clamp((real - 0.4) / 1.2, 0, 1);
    ride.speed = this.pace.value;
    ride.going = going;
    return ride;
  }

  /** Avance d'une image. Rend la vitesse vraiment parcourue. */
  move(dt: number, { course, want, run, yaw, turn }: Wish): number {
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
    // Il se tourne vers sa route, se penche dans les virages, et son regard y arrive avant son corps.
    const turning = face.speed;
    if (turn !== undefined) turnDamp(face, turn, 0.17, dt); else if (going) turnDamp(face, course, run ? 0.13 : 0.16, dt); else smoothDamp(face, face.value, 0.1, dt);
    // Les pieds suivent ce qu'il parcourt vraiment, et le pivot de son corps.
    const real = Math.hypot(pos.x - bx, pos.z - bz) / Math.max(dt, 1e-4), moved = smoothDamp(this.pace, going ? Math.hypot(real, Math.abs(face.speed) * PIVOT) : real, 0.07, dt);
    this.stuck = going && moved < BLOCKED.pace ? this.stuck + dt : 0;
    const s = Math.sin(face.value), c = Math.cos(face.value), push = ((vx.value - ox) * s + (vz.value - oz) * c) / Math.max(dt, 1e-3);
    smoothDamp(this.lean, clamp(push * 0.012, -0.17, 0.2), 0.14, dt);
    smoothDamp(this.bank, clamp(-turning * moved * 0.011, -0.24, 0.24), 0.13, dt);
    smoothDamp(this.ahead, going ? clamp(wrap(course - face.value) * 0.8, -0.8, 0.8) : clamp(wrap(yaw + Math.PI - face.value) * 0.35, -0.5, 0.5), 0.16, dt);
    this.where(going && this.stuck < BLOCKED.seconds);
    this.root.position.copyFrom(pos);
    this.root.rotation.y = face.value;
    return moved;
  }

  /** À appeler après la pose de repos : la marche se pose par-dessus. */
  stride(dt: number): void {
    const { ride, last } = this;
    if (Math.hypot(ride.x - last.x, ride.z - last.z) > LEAP) this.gait.place(ride, this.tread);
    last.x = ride.x; last.z = ride.z;
    this.gait.update(dt, this.ride, this.lean.value, this.bank.value, this.ahead.value, this.tread);
  }
}
