import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Gesture } from './gesture';
import { mix, smoothstep, wrap } from './smooth';
import { SPEED } from './stride';
import type { Walker, Wish } from './walker';

/** La bougie tombée au pied d'une niche : sa place, là où elle est, le sens de sa mèche, sa hauteur. */
export interface Candle { readonly home: Vector3; readonly lies: Vector3; readonly along: Vector3; readonly tall: number }
/**
 * Ce qui se passe à cette image. `kneel` : il se baisse. `knee` : son genou touche le sol. `lift` : il a la bougie en main. `light` : elle prend à la lanterne.
 * `rest` : elle est dans la niche. `rise` : il se relève. `drop` : lâchée en route, elle vient de retomber.
 */
export type Beat = 'kneel' | 'knee' | 'lift' | 'light' | 'rest' | 'rise' | 'drop';

/** Où il s'agenouille, devant la niche. */
const FRONT = 1.22;
/** Les temps du geste, en secondes, depuis qu'il est en place : il se baisse, la main se ferme, il la lève, elle prend, il la pose, il se relève. */
export const TIMES = { knee: 0.44, grab: 0.52, lift: 0.6, lit: 1.12, carry: 1.32, set: 1.76, up: 1.9 } as const;
/** Il renonce s'il n'arrive pas en place. */
const PATIENCE = 1.6;
/** Part de la bougie sous sa main. */
const HELD = 0.42;
const UP = new Vector3(0, 1, 0);

/**
 * Allumer une veilleuse, d'un seul geste : il met un genou à terre, ramasse la bougie tombée, l'allume à sa lanterne et la remet dans la niche.
 * Ici, il n'y a que des temps et des endroits : c'est `Gesture` qui plie le corps. Un autre objet à ramasser s'écrit de la même façon.
 */
export class Kindling {
  /** 'idle' : rien. 'walk' : il va se placer. 'act' : il fait le geste. 'fall' : il l'a lâchée, elle retombe. */
  state: 'idle' | 'walk' | 'act' | 'fall' = 'idle';
  /** Le pied de la bougie, et le sens de sa mèche : à recopier à l'écran quand `held` est vrai. */
  readonly base = new Vector3();
  readonly axis = new Vector3(0, 1, 0);
  private candle: Candle | null = null;
  private held = false;
  private t = 0;
  private next = 0;
  private facing = 0;
  /** Il avançait déjà en appuyant : cette touche-là ne l'interrompt pas. */
  private pushing = true;
  private readonly spot = new Vector3();
  private readonly aim = new Vector3();
  private readonly from = new Vector3();
  private readonly fromAxis = new Vector3();

  constructor(private readonly walker: Walker, private readonly gesture: Gesture, private readonly slot: TransformNode, private readonly glow: Vector3) {}

  get busy(): boolean { return this.state === 'walk' || this.state === 'act'; }
  /** La bougie bouge : il faut la redessiner. */
  get moves(): boolean { return this.held || this.state === 'fall'; }

  /** `niche` : son pied et le sens où elle s'ouvre. */
  start(niche: { x: number; z: number; a: number }, candle: Candle): void {
    this.candle = candle;
    this.facing = niche.a + Math.PI;
    this.spot.set(niche.x + Math.sin(niche.a) * FRONT, 0, niche.z + Math.cos(niche.a) * FRONT);
    this.state = 'walk';
    this.t = this.next = 0;
    this.held = false;
    this.pushing = true;
  }

  /** Il s'arrête là : la bougie, s'il la tenait, retombe où elle était. */
  stop(seconds = 0.35): void {
    if (!this.busy) return;
    if (this.state === 'act') this.gesture.end(seconds);
    this.state = this.held ? 'fall' : 'idle';
    this.t = 0;
    if (this.held) { this.held = false; this.from.copyFrom(this.base); this.fromAxis.copyFrom(this.axis); }
  }

  /** On recommence la partie : plus rien en main. */
  forget(): void {
    this.state = 'idle';
    this.held = false;
  }

  /** Où il veut aller, pendant ce geste. `pushed` : le joueur pousse une direction. Rend `false` quand il redevient libre. */
  steer(dt: number, pushed: boolean, wish: Wish): boolean {
    if (!this.busy) return false;
    if (!pushed) this.pushing = false; else if (!this.pushing) { this.stop(0.28); return false; }
    const { pos, face } = this.walker, dx = this.spot.x - pos.x, dz = this.spot.z - pos.z, far = Math.hypot(dx, dz);
    wish.run = false;
    wish.turn = far < 0.75 ? this.facing : undefined;
    wish.course = Math.atan2(dx, dz);
    wish.want = this.state === 'walk' && far > 0.05 ? Math.min(SPEED.stroll * 1.35, 0.35 + far * 3.2) : 0;
    if (this.state !== 'walk') return true;
    this.t += dt;
    if (far < 0.07 && Math.abs(wrap(this.facing - face.value)) < 0.3) { this.state = 'act'; this.t = 0; }
    else if (this.t > PATIENCE) { this.state = 'idle'; return false; }
    return true;
  }

  /** Avant la marche. Rend ce qui vient de se passer. */
  update(dt: number): Beat | null {
    if (this.state === 'fall') return this.fall(dt);
    if (this.state !== 'act') return null;
    const { gesture, candle, glow, aim } = this, { home, lies, along, tall } = candle!;
    const before = this.t;
    this.t += dt;
    const past = (at: number) => before < at && this.t >= at;
    if (this.next === 0) {
      this.next = 1;
      gesture.watch(aim.copyFrom(lies), 0.25);
      gesture.bend('kneel', lies, TIMES.grab);
      // La lanterne avance avec le bras, pour ne pas toucher le sol quand il se baisse.
      gesture.left.go({ at: LAMP.low, body: true }, TIMES.grab * 0.8);
      // La main vient par-dessus : son creux s'arrête un peu plus haut que le milieu de la bougie.
      gesture.right.go({ at: along.scale(tall * HELD).addInPlace(lies).addInPlaceFromFloats(0, 0.02, 0), axis: along }, TIMES.grab, 0.06);
      gesture.grip = 'run';
      return 'kneel';
    }
    if (past(TIMES.grab - 0.1)) gesture.grip = 'fist';
    if (past(TIMES.knee)) return 'knee';
    if (past(TIMES.lift)) {
      this.held = true;
      gesture.watch(glow, 0.25);
      gesture.pose('kneel', 0.72, TIMES.lit - TIMES.lift, 0.3);
      gesture.left.go({ at: LAMP.near, body: true }, TIMES.lit - TIMES.lift);
      gesture.right.go({ at: WICK.at, axis: WICK.axis, body: true }, TIMES.lit - TIMES.lift, 0.05);
      return 'lift';
    }
    if (past(TIMES.lit)) return 'light';
    if (past(TIMES.carry)) {
      const at = new Vector3(home.x, home.y + tall * HELD, home.z);
      gesture.watch(aim.copyFrom(at), 0.25);
      gesture.bend('kneel', at, TIMES.set - TIMES.carry, 0.1);
      gesture.left.go({ at: LAMP.low, body: true }, TIMES.set - TIMES.carry);
      gesture.right.go({ at, axis: UP }, TIMES.set - TIMES.carry, 0.05);
    }
    if (past(TIMES.set)) {
      this.held = false;
      this.base.copyFrom(home); this.axis.copyFrom(UP);
      gesture.grip = 'run';
      return 'rest';
    }
    if (past(TIMES.up)) { gesture.end(0.5); this.state = 'idle'; return 'rise'; }
    return null;
  }

  /** Après la marche et les mains : la bougie est dans sa main. */
  follow(): void {
    if (!this.held) return;
    this.axis.copyFrom(UP).applyRotationQuaternionInPlace(this.slot.absoluteRotationQuaternion);
    this.axis.scaleToRef(-this.candle!.tall * HELD, this.base).addInPlace(this.slot.getAbsolutePosition());
    // Ses doigts se referment à deux ou trois centimètres près : la bougie finit le chemin, au lieu d'y sauter.
    const near = smoothstep(TIMES.lift, TIMES.lift + 0.1, this.t);
    if (near === 1) return;
    Vector3.LerpToRef(this.candle!.lies, this.base, near, this.base);
    Vector3.LerpToRef(this.candle!.along, this.axis, near, this.axis);
    this.axis.normalize();
  }

  private fall(dt: number): Beat | null {
    const { from, fromAxis, candle, base, axis } = this, { lies, along } = candle!;
    this.t = Math.min(1, this.t + dt / 0.34);
    const k = smoothstep(0, 1, this.t);
    base.set(mix(from.x, lies.x, k), mix(from.y, lies.y, this.t * this.t), mix(from.z, lies.z, k));
    Vector3.LerpToRef(fromAxis, along, k, axis);
    axis.normalize();
    if (this.t < 1) return null;
    this.state = 'idle';
    return 'drop';
  }
}

/** Sa main gauche et la bougie, dans le repère de son corps : x vers sa gauche, z devant lui. */
const LAMP = { low: new Vector3(0.5, 1, 0.32), near: new Vector3(0.5, 1.14, 0.48) };
const WICK = { at: new Vector3(0.2, 0.64, 0.5), axis: new Vector3(0.6, 0.8, 0).normalize() };
