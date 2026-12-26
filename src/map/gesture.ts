import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Grip } from '../scene/hands';
import { findLimb, type Limb, reachFor, turnTo } from '../scene/reach';
import type { Bearing } from './gait';
import { Glide } from './glide';
import { smoothDamp, type Spring, wrap } from './smooth';
import type { StanceId } from './steps';
import type { Walker } from './walker';

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Un endroit où va une main. `body` : donné dans le repère du corps, x vers sa gauche ; sinon, dans le monde. `axis` : comment se tient ce qu'elle porte, du bas vers le haut. */
export interface Place { readonly at: Vector3; readonly body?: boolean; readonly axis?: Vector3 }

/** Ce que le corps du frère peut, pour aller chercher un point : le bassin qui descend, le buste qui se penche. Mesuré sur son modèle, en mètres. */
const TORSO = { hips: 1.33, parts: [[0.222, 0.38], [0.306, 0.72], [0.205, 1]], ahead: 0.037, aside: 0.274, arm: 0.84 } as const;
/** Jusqu'où il va dans chaque posture. `back` négatif : le bassin avance. */
const STOOP = {
  stand: { drop: 0.06, bow: 0.75, back: 0.08, tilt: 0.06 },
  lunge: { drop: 0.2, bow: 0.95, back: -0.12, tilt: 0.08 },
  kneel: { drop: 0.89, bow: 1.12, back: 0.14, tilt: 0.45 },
} as const satisfies Record<StanceId, Pick<Bearing, 'drop' | 'bow' | 'back' | 'tilt'>>;

/** Part de la posture qu'il faut, de 0 à 1, pour que la main droite atteigne ce point sans se tendre tout à fait. `ahead`, `up` : le point, devant ses pieds et au-dessus d'eux. */
export function stoopFor(stance: StanceId, ahead: number, up: number, right: number = TORSO.aside): number {
  const { drop, bow, back, tilt } = STOOP[stance];
  const far = (u: number) => {
    let y = TORSO.hips - drop * u, z = -back * u + TORSO.ahead;
    for (const [long, part] of TORSO.parts) { y += long * Math.cos(bow * u * part); z += long * Math.sin(bow * u * part); }
    return Math.hypot(ahead - z, y - TORSO.aside * Math.sin(tilt * u) - up, right - TORSO.aside);
  };
  let low = 0, high = 1;
  if (far(0) <= TORSO.arm) return 0;
  for (let i = 0; i < 12; i++) { const u = (low + high) / 2; if (far(u) > TORSO.arm) low = u; else high = u; }
  return high;
}

const UP = new Vector3(0, 1, 0);
const goal = new Vector3(), was = new Vector3(), axis = new Vector3(), had = new Vector3(), slot = new Vector3(), spot = new Vector3(), elbow = new Vector3();

/** Une main qu'on mène d'un endroit à l'autre. Entre deux endroits, elle passe par une courbe, pas par une ligne droite. */
class Lead {
  /** Ce qu'elle garde de la marche : 0, tout ; 1, elle est toute à son geste. */
  readonly amount = new Glide();
  private readonly way = new Glide(1);
  private readonly from: Vector3 = new Vector3();
  private readonly fromAxis: Vector3 = new Vector3();
  private to: Place | null = null;
  private arc = 0;
  private axisOn = new Glide();

  constructor(private readonly side: number, private readonly limb: Limb, private readonly hand: TransformNode, private readonly slot: TransformNode, private readonly chain: readonly TransformNode[]) {}

  /** Va là. `arc` : de combien elle passe au-dessus du chemin le plus court. */
  go(place: Place, seconds: number, arc = 0): void {
    // Première fois : elle part de là où la marche la tient, c'est `amount` qui fait le chemin.
    if (this.to === null || this.amount.value < 0.02) { this.way.set(1); this.amount.go(1, seconds); }
    else {
      this.from.copyFrom(this.seen); this.fromAxis.copyFrom(this.seenAxis);
      this.way.set(0).go(1, seconds);
      if (this.amount.goal !== 1) this.amount.go(1, seconds);
    }
    this.axisOn.go(place.axis ? 1 : 0, seconds * 0.8);
    this.to = place;
    this.arc = arc;
  }
  /** Revient à la marche. Elle reste d'abord près du corps : s'il part, elle ne traîne pas derrière. */
  free(seconds: number): void {
    if (this.to && this.busy) { this.to = { at: this.seen.clone(), body: true, axis: this.seenAxis.clone() }; this.way.set(1); }
    this.amount.go(0, seconds);
    this.axisOn.go(0, seconds * 0.7);
  }
  drop(): void {
    this.amount.set(0);
    this.axisOn.set(0);
    this.to = null;
  }
  get busy(): boolean { return this.amount.value > 1e-3 || this.amount.goal > 0; }

  /** Là où elle est, dans le repère du corps. */
  private readonly seen = new Vector3();
  private readonly seenAxis = new Vector3(0, 1, 0);

  apply(dt: number, { pos, face }: Walker): void {
    const { limb, amount, way, to, from, fromAxis } = this;
    amount.step(dt); way.step(dt); this.axisOn.step(dt);
    if (!to || !this.busy) { this.to = null; return; }
    const s = Math.sin(face.value), c = Math.cos(face.value);
    const out = (v: Vector3, o: Vector3) => o.set(c * v.x + s * v.z, v.y, c * v.z - s * v.x);
    if (to.body) out(to.at, goal).addInPlace(pos); else goal.copyFrom(to.at);
    if (to.body) out(to.axis ?? UP, axis); else axis.copyFrom(to.axis ?? UP);
    if (way.value < 1) {
      Vector3.LerpToRef(out(from, was).addInPlace(pos), goal, way.value, goal);
      Vector3.LerpToRef(out(fromAxis, was), axis, way.value, axis);
      axis.normalize();
    }
    goal.y += this.arc * Math.sin(Math.PI * (way.value < 1 ? way.value : amount.value));

    for (const node of this.chain) node.computeWorldMatrix(true);
    slot.copyFrom(this.slot.getAbsolutePosition());
    Vector3.LerpToRef(slot, goal, amount.value, goal);
    out(ELBOW, elbow);
    elbow.x += c * OUTWARD * this.side; elbow.z -= s * OUTWARD * this.side;
    // Le bras, puis la main, trois fois : tourner la main déplace un peu ce qu'elle tient.
    for (let i = 0; i < 3; i++) {
      spot.copyFrom(goal).subtractInPlace(this.slot.getAbsolutePosition()).addInPlace(limb.wrist.getAbsolutePosition());
      reachFor(limb, spot, 1, elbow, amount.value);
      this.hand.computeWorldMatrix(true); this.slot.computeWorldMatrix(true);
      if (this.axisOn.value > 0) {
        had.copyFrom(UP).applyRotationQuaternionInPlace(this.slot.absoluteRotationQuaternion);
        turnTo(this.hand, had, axis, this.axisOn.value, WRIST);
        this.slot.computeWorldMatrix(true);
      }
    }
    const now = this.slot.getAbsolutePosition(), dx = now.x - pos.x, dz = now.z - pos.z;
    this.seen.set(c * dx - s * dz, now.y - pos.y, s * dx + c * dz);
    had.copyFrom(UP).applyRotationQuaternionInPlace(this.slot.absoluteRotationQuaternion);
    this.seenAxis.set(c * had.x - s * had.z, had.y, s * had.x + c * had.z);
  }
}
/** Ce qu'un poignet peut tourner, en radians. */
const WRIST = 1.25;
/** Quand il tend la main, son coude pend, un peu en arrière et vers l'extérieur. */
const ELBOW = new Vector3(0, -0.8, -0.45), OUTWARD = 0.42;

/**
 * Un geste posé par-dessus la marche : se baisser, tendre la main, pousser. Il ne connaît aucun objet : on lui donne un point, il plie ce qu'il faut pour l'atteindre.
 * On peut l'interrompre à tout instant : chaque partie du corps repart d'où elle est.
 */
export class Gesture {
  readonly right: Lead;
  readonly left: Lead;
  /** Ce que fait sa main droite. `null` : ce que veut la marche. */
  grip: Grip | null = null;
  /** Ce qu'il regarde, dans le monde. */
  private watched: Vector3 | null = null;
  private readonly body = { drop: new Glide(), back: new Glide(), bow: new Glide(), twist: new Glide(), tilt: new Glide(), look: new Glide() };
  private readonly gazeYaw: Spring = { value: 0, speed: 0 };
  private readonly gazePitch: Spring = { value: 0, speed: 0 };
  private readonly head: TransformNode;

  constructor(private readonly walker: Walker) {
    const { root } = walker, nodes = root.getDescendants(false) as TransformNode[], find = (name: string) => nodes.find(n => n.name === name)!;
    const lead = (side: 'l' | 'r') => {
      const chain: TransformNode[] = [], hand = find(`hand.${side}`), slotNode = find(`handslot.${side}`);
      for (let n: TransformNode | null = slotNode; n; n = n.parent as TransformNode | null) chain.unshift(n);
      return new Lead(side === 'l' ? 1 : -1, findLimb(root, side), hand, slotNode, chain);
    };
    this.right = lead('r');
    this.left = lead('l');
    this.head = find('head');
  }

  /** Se baisse ou se penche jusqu'à pouvoir toucher ce point de la main droite. */
  bend(stance: StanceId, to: Vector3, seconds: number, twist = 0.12): void {
    const { pos, face } = this.walker, dx = to.x - pos.x, dz = to.z - pos.z, s = Math.sin(face.value), c = Math.cos(face.value);
    this.pose(stance, stoopFor(stance, s * dx + c * dz, to.y - pos.y, Math.abs(c * dx - s * dz)), seconds, twist);
  }
  /** Prend cette posture, en partie ou tout à fait. */
  pose(stance: StanceId, part: number, seconds: number, twist = 0): void {
    const { drop, bow, back, tilt } = STOOP[stance], { body } = this;
    this.walker.gait.steps.stance = stance;
    body.drop.go(drop * part, seconds); body.bow.go(bow * part, seconds); body.back.go(back * part, seconds); body.tilt.go(tilt * part, seconds);
    body.twist.go(twist, seconds);
  }
  /** Tourne la tête vers ce point. `null` : il regarde de nouveau devant lui. */
  watch(point: Vector3 | null, seconds = 0.3): void {
    if (point) this.watched = point;
    this.body.look.go(point ? 1 : 0, seconds);
  }
  /** Tout revient à la marche. */
  end(seconds = 0.4): void {
    this.pose('stand', 0, seconds);
    this.right.free(seconds * 0.9);
    this.left.free(seconds);
    this.watch(null, seconds);
    this.grip = null;
  }

  /** Oublie tout geste, tout de suite : on l'a déplacé, ou l'écran est caché. */
  drop(): void {
    for (const part of Object.values(this.body)) part.set(0);
    this.right.drop();
    this.left.drop();
    this.watched = this.grip = null;
    this.walker.gait.steps.stance = 'stand';
  }

  /** Avant la marche : ce que le bassin, le buste et la tête doivent faire. */
  lead(dt: number): void {
    const { bearing } = this.walker.gait, { body, watched, gazeYaw, gazePitch } = this, { face } = this.walker;
    bearing.drop = body.drop.step(dt); bearing.back = body.back.step(dt); bearing.bow = body.bow.step(dt); bearing.twist = body.twist.step(dt); bearing.tilt = body.tilt.step(dt); bearing.look = body.look.step(dt);
    if (!watched || bearing.look <= 0) return;
    // Lu sur l'image d'avant : la tête a bougé de quelques millimètres, cela ne se voit pas.
    const eye = this.head.getAbsolutePosition(), dx = watched.x - eye.x, dy = watched.y - eye.y - 0.12, dz = watched.z - eye.z;
    const yaw = Math.hypot(dx, dz) < 0.12 ? 0 : clamp(wrap(Math.atan2(dx, dz) - face.value), -0.95, 0.95), pitch = clamp(Math.atan2(-dy, Math.max(0.25, Math.hypot(dx, dz))), -0.5, 0.45 + bearing.bow * 0.85);
    smoothDamp(gazeYaw, yaw, 0.09, dt); smoothDamp(gazePitch, pitch, 0.09, dt);
    bearing.lookYaw = gazeYaw.value; bearing.lookPitch = gazePitch.value;
  }
  /** Après la marche : les mains vont où on leur a dit. */
  apply(dt: number): void {
    this.right.apply(dt, this.walker);
    this.left.apply(dt, this.walker);
  }
}
