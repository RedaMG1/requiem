import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { mix, smoothstep } from './smooth';

/** Les allures du joueur, en m/s. `stroll` : le pas lent des scènes. `jog` : l'allure normale, une petite foulée. `sprint` : Maj. */
export const SPEED = { stroll: 1.45, jog: 4, sprint: 8.4 };
/** De 0 à 1 : la course devient un sprint. */
const sprinting = (speed: number) => smoothstep(6, 8.4, speed);

/** Durée d'un cycle complet, deux pas, et part du temps où chaque pied est posé. En sprint, les pas s'enchaînent plus vite et touchent à peine le sol. */
export function cycleOf(speed: number): { seconds: number; duty: number } {
  const seconds = speed < 2.2 ? mix(1.2, 0.98, speed / 2.2) : mix(0.98, 0.64, smoothstep(2.2, 6.2, speed)) - 0.13 * sprinting(speed);
  return { seconds, duty: mix(0.62, 0.3, smoothstep(2.4, 5.6, speed)) - 0.05 * sprinting(speed) };
}

export interface Foot { z: number; y: number; pitch: number; planted: boolean }

/**
 * Où est l'avant du pied à cet instant du cycle, devant (+) ou derrière (−) la hanche.
 * Posé, il recule exactement à la vitesse du corps : il ne glisse donc jamais au sol, quelle que soit l'allure.
 */
export function footAt(phase: number, speed: number, out: Foot): Foot {
  const { seconds, duty } = cycleOf(speed), run = smoothstep(2.6, 5.6, speed), alive = smoothstep(0, 1.1, speed);
  const travel = speed * duty * seconds, front = travel * mix(0.56, 0.47, run) + 0.06 * alive;
  const off = mix(0.72, 1.05, run) * alive, strike = mix(-0.26, -0.05, run) * alive;
  const p = phase - Math.floor(phase);
  if (p < duty) {
    const t = p / duty;
    out.planted = true;
    out.z = front - travel * t;
    out.y = 0;
    out.pitch = strike * (1 - smoothstep(0, 0.22, t)) + off * smoothstep(0.52, 1, t) ** 1.5;
    return out;
  }
  const s = (p - duty) / (1 - duty), s2 = s * s, s3 = s2 * s;
  // Le pied quitte le sol et le retrouve à la vitesse du sol : ni secousse au départ, ni choc à la pose.
  const slope = -speed * (1 - duty) * seconds * 0.6, back = front - travel;
  out.planted = false;
  out.z = (2 * s3 - 3 * s2 + 1) * back + (s3 - 2 * s2 + s) * slope + (3 * s2 - 2 * s3) * front + (s3 - s2) * slope;
  out.y = mix(0.13, 0.42, run) * alive * Math.sin(Math.PI * s ** 0.82) ** 1.15;
  out.pitch = mix(off, strike, smoothstep(0.12, 0.9, s)) + run * 0.55 * Math.sin(Math.PI * Math.min(1, s * 1.25)) ** 2;
  return out;
}

/** Longueur de jambe à donner pour atteindre `wanted`. Près de l'extension, elle freine en douceur : un genou qui se tend d'un coup claque. */
export function reachOf(wanted: number, full: number): number {
  const soft = full * 0.13, from = full * 0.995 - soft;
  return wanted <= from ? wanted : from + soft * (1 - Math.exp(-(wanted - from) / soft));
}

const X = new Vector3(1, 0, 0);
/** De la cheville à l'avant du pied, pied à plat, et l'épaisseur dessous. Mesuré sur chaque corps : ses pieds touchent alors juste le sol. */
interface Ball { up: number; back: number; sole: number }

interface Leg { thigh: TransformNode; shin: TransformNode; foot: TransformNode; toes: TransformNode; side: number; rest: Quaternion; restToes: Quaternion; thighIn: Quaternion; shinIn: Quaternion; at: Foot; idle: Vector3 }

/** Les bras de tous les corps du jeu ont ce repos, bras en croix, paumes vers le bas : `scripts/humains/skeleton.py`. */
const SPREAD = { upper: [-0.5141, -0.4855, -0.4855, 0.5141], lower: [0, 0, -0.0553, 0.99847], wrist: [0, 0, 0.0267, 0.99964] } as const;
const RAD = Math.PI / 180;
/** Debout, à l'arrêt : l'écart de chaque pied, l'avance de l'un sur l'autre, et la part de la longueur de jambe : le genou garde un peu de souplesse. */
const STANCE = { wide: 0.17, stagger: 0.07, straight: 0.99 };

interface Arm { upper: TransformNode; lower: TransformNode; wrist: TransformNode; hand: TransformNode; side: number; upperIn: Quaternion; lowerIn: Quaternion; wristIn: Quaternion }
/** Un bras, en degrés. `out` : écarté du corps. `swing` : levé vers l'avant. `bend` : coude plié. `inward` : l'avant-bras rentre devant le corps. `roll` : la paume tourne vers le sol. `cock` : le poignet plie vers la paume. */
interface Aim { out: number; swing: number; bend: number; inward: number; roll: number; cock: number }
const AIM: Aim = { out: 0, swing: 0, bend: 0, inward: 0, roll: 0, cock: 0 };

/** Marche et course calculées à chaque image : les allures s'enchaînent sans changement d'animation. */
export class Gait {
  phase = 0.1;
  /** Vrai à l'image où un pied touche le sol. */
  landed = false;
  /** Sa main gauche porte la lanterne : à redire à chaque image. */
  lamp = false;
  private breath = 0;
  private readonly bone: (name: string) => TransformNode;
  private readonly legs: Leg[];
  private readonly limbs: Arm[];
  private readonly ball: Ball;
  private readonly q = Array.from({ length: 8 }, () => new Quaternion());
  private readonly v = Array.from({ length: 8 }, () => new Vector3());

  constructor(private readonly root: TransformNode) {
    const nodes = new Map(root.getDescendants(false).map(n => [n.name, n as TransformNode]));
    this.bone = name => nodes.get(name)!;
    this.legs = (['l', 'r'] as const).map((s, i) => {
      const [thigh, shin, foot, toes] = ['upperleg', 'lowerleg', 'foot', 'toes'].map(n => this.bone(`${n}.${s}`)) as [TransformNode, TransformNode, TransformNode, TransformNode];
      return { thigh, shin, foot, toes, side: i === 0 ? 1 : -1, rest: this.modelRotation(foot, new Quaternion()).clone(), restToes: this.modelRotation(toes, new Quaternion()).clone(), thighIn: this.inFrame(thigh), shinIn: this.inFrame(shin), at: { z: 0, y: 0, pitch: 0, planted: true }, idle: new Vector3() };
    });
    this.limbs = (['l', 'r'] as const).map((s, i) => {
      const side = i === 0 ? 1 : -1, [upper, lower, wrist, hand] = ['upperarm', 'lowerarm', 'wrist', 'hand'].map(n => this.bone(`${n}.${s}`)) as [TransformNode, TransformNode, TransformNode, TransformNode];
      // Le côté droit est le reflet du gauche. Bras en croix, le coude plie vers l'avant.
      const spread = ([x, y, z, w]: readonly [number, number, number, number]) => new Quaternion(x, y * side, z * side, w).normalize();
      const cross = spread(SPREAD.upper), fore = cross.multiply(spread(SPREAD.lower)), hinge = new Vector3(0, -side, 0);
      const within = (q: Quaternion) => {
        const along = Vector3.Up().applyRotationQuaternionInPlace(q).normalize();
        return this.frame(along, hinge.subtract(along.scale(Vector3.Dot(hinge, along))).normalize(), new Quaternion()).conjugate().multiply(q);
      };
      return { upper, lower, wrist, hand, side, upperIn: within(cross), lowerIn: within(fore), wristIn: spread(SPREAD.wrist) };
    });
    const [ankle, front] = [this.modelPosition(this.legs[0]!.foot, new Vector3()), this.modelPosition(this.legs[0]!.toes, new Vector3())];
    this.ball = { up: ankle.y - front.y, back: Math.hypot(front.x - ankle.x, front.z - ankle.z), sole: front.y };
  }

  /** Repère d'un os de jambe : le long de l'os, et l'axe de la charnière du genou. */
  private readonly frame = (() => {
    const third = new Vector3();
    return (along: Vector3, hinge: Vector3, out: Quaternion) => {
      Vector3.CrossToRef(hinge, along, third);
      return Quaternion.RotationQuaternionFromAxisToRef(hinge, along, third, out), out;
    };
  })();
  /** Orientation de l'os dans ce repère, une fois pour toutes : la jambe ne peut plus se retourner, même très pliée. */
  private inFrame(node: TransformNode): Quaternion {
    const model = this.modelRotation(node, new Quaternion());
    const along = Vector3.Up().applyRotationQuaternionInPlace(model).normalize();
    const hinge = X.subtract(along.scale(Vector3.Dot(X, along))).normalize();
    return this.frame(along, hinge, new Quaternion()).conjugate().multiply(model);
  }

  /** Orientation d'un os dans le repère du personnage. */
  private modelRotation(node: TransformNode, out: Quaternion): Quaternion {
    out.copyFrom(node.rotationQuaternion!);
    for (let n = node.parent as TransformNode | null; n && n !== this.root; n = n.parent as TransformNode | null) if (n.rotationQuaternion) n.rotationQuaternion.multiplyToRef(out, out);
    return out;
  }
  private modelPosition(node: TransformNode, out: Vector3): Vector3 {
    out.setAll(0);
    for (let n: TransformNode | null = node; n && n !== this.root; n = n.parent as TransformNode | null) {
      out.multiplyInPlace(n.scaling);
      if (n.rotationQuaternion) out.applyRotationQuaternionInPlace(n.rotationQuaternion);
      out.addInPlace(n.position);
    }
    return out;
  }
  /** Fait tourner un os autour d'un axe du personnage, sans se soucier de son repère à lui. */
  private turn(node: TransformNode, yaw: number, pitch: number, roll: number): void {
    const [parent, twist, back] = this.q as [Quaternion, Quaternion, Quaternion];
    this.modelRotation(node.parent as TransformNode, parent);
    Quaternion.RotationYawPitchRollToRef(yaw, pitch, roll, twist);
    parent.conjugateToRef(back);
    twist.multiplyToRef(parent, twist);
    back.multiplyToRef(twist, twist);
    twist.multiplyToRef(node.rotationQuaternion!, node.rotationQuaternion!);
  }

  /**
   * À appeler après la pose de repos. `lean` : élan vers l'avant ; `bank` : penché dans le virage ; `ahead` : le buste regarde où l'on va.
   * `ground` : hauteur du sol sous un point, par rapport aux pieds.
   */
  update(dt: number, speed: number, lean: number, bank: number, ahead: number, ground: (forward: number, side: number) => number): void {
    const { seconds } = cycleOf(speed), on = smoothstep(0.05, 0.9, speed), run = smoothstep(2.6, 5.6, speed), dash = sprinting(speed);
    const before = this.phase;
    this.phase = (this.phase + dt / seconds) % 1;
    const half = Math.floor(this.phase * 2) !== Math.floor(before * 2);
    this.landed = half && speed > 0.5;
    const a = this.phase * Math.PI * 2, wave = Math.cos(a), twice = Math.cos(a * 2 + mix(-0.3, 1.5, run));
    // À l'arrêt, il se tient droit, un pied un peu devant l'autre : la figurine, elle, attendait genoux pliés, les pieds loin derrière.
    this.modelPosition(this.legs[0]!.thigh, this.v[0]!);
    this.legs.forEach(({ foot, side, idle }) => { this.modelPosition(foot, idle); idle.x = side * STANCE.wide; idle.z = side * STANCE.stagger - 0.02; });
    const rise = this.legs[0]!.shin.position.length() + this.legs[0]!.foot.position.length();
    this.bone('hips').position.y += (1 - on) * (Math.sqrt((rise * STANCE.straight) ** 2 - STANCE.stagger ** 2) - (this.v[0]!.y - this.legs[0]!.idle.y));
    // Bassin : il descend un peu, rebondit deux fois par cycle et accompagne la jambe qui avance.
    const hips = this.bone('hips');
    hips.position.y += on * (mix(-0.085, -0.17, run) - twice * mix(0.026, 0.05, run));
    hips.position.x += on * mix(0.035, 0.015, run) * Math.sin(a);
    this.turn(hips, on * -0.13 * wave, on * mix(0.03, 0.15, run) + dash * 0.06 + lean * 0.5, on * 0.05 * Math.sin(a) + bank * 0.6);

    // Jambes : on place le pied, la hanche et le genou suivent.
    const { ball } = this;
    const [, , , thighQ, shinQ, aim, foot] = this.q as [Quaternion, Quaternion, Quaternion, Quaternion, Quaternion, Quaternion, Quaternion];
    const [hip, goal, line, knee, dir, pole, hinge] = this.v as [Vector3, Vector3, Vector3, Vector3, Vector3, Vector3, Vector3];
    this.legs.forEach((leg, i) => {
      const at = footAt(this.phase + i * 0.5, speed, leg.at), c = Math.cos(at.pitch), s = Math.sin(at.pitch);
      const x = mix(leg.idle.x, leg.side * mix(0.1, 0.07, run), on);
      goal.set(x, ball.sole + at.y + ball.up * c + ball.back * s, at.z + ball.up * s - ball.back * c);
      Vector3.LerpToRef(leg.idle, goal, on, goal);
      goal.y += ground(goal.z + 0.1, x);
      this.modelPosition(leg.thigh, hip);
      const A = leg.shin.position.length(), B = leg.foot.position.length();
      goal.subtractToRef(hip, line);
      const span = reachOf(line.length(), A + B);
      line.normalize();
      pole.set(leg.side * 0.1, 0, 1).subtractInPlace(dir.copyFrom(line).scaleInPlace(Vector3.Dot(pole, line))).normalize();
      const near = (A * A - B * B + span * span) / (2 * span), out = Math.sqrt(Math.max(0, A * A - near * near));
      knee.copyFrom(hip).addInPlace(dir.copyFrom(line).scaleInPlace(near)).addInPlace(dir.copyFrom(pole).scaleInPlace(out));
      goal.copyFrom(hip).addInPlace(dir.copyFrom(line).scaleInPlace(span));
      // Cuisse, puis tibia : l'os vise le genou, puis la cheville, et plie toujours autour de la même charnière.
      const parentQ = this.modelRotation(leg.thigh.parent as TransformNode, this.q[7]!);
      Vector3.CrossToRef(pole, line, hinge); hinge.normalize();
      knee.subtractToRef(hip, dir); dir.normalize();
      this.frame(dir, hinge, thighQ).multiplyToRef(leg.thighIn, thighQ);
      parentQ.conjugateToRef(aim); aim.multiplyToRef(thighQ, leg.thigh.rotationQuaternion!);
      goal.subtractToRef(knee, dir); dir.normalize();
      this.frame(dir, hinge, shinQ).multiplyToRef(leg.shinIn, shinQ);
      thighQ.conjugateToRef(aim); aim.multiplyToRef(shinQ, leg.shin.rotationQuaternion!);
      // Pied à plat, puis déroulé ; les orteils restent au sol quand le talon se lève.
      Quaternion.RotationAxisToRef(X, at.pitch * on, foot);
      foot.multiplyToRef(leg.rest, foot);
      shinQ.conjugateToRef(aim);
      aim.multiplyToRef(foot, leg.foot.rotationQuaternion!);
      Quaternion.RotationAxisToRef(X, Math.min(0, at.pitch * on) + (at.planted ? 0 : Math.max(0, at.pitch) * 0.75 * on), aim);
      aim.multiplyToRef(leg.restToes, aim);
      foot.conjugateToRef(foot);
      foot.multiplyToRef(aim, leg.toes.rotationQuaternion!);
    });

    // Buste : les épaules tournent à l'envers du bassin, la tête reste droite et regarde où l'on va.
    this.turn(this.bone('spine'), on * 0.1 * wave + ahead * 0.25, on * mix(0.01, 0.07, run) + dash * 0.08 + lean * 0.35, bank * -0.25);
    this.turn(this.bone('chest'), on * mix(0.13, 0.2, run) * wave + ahead * 0.3, on * mix(0, 0.05, run) + lean * 0.15, bank * -0.2);
    this.turn(this.bone('head'), on * mix(-0.09, -0.15, run) * wave + ahead * 0.35, -on * mix(0.02, 0.2, run) - dash * 0.12 - lean * 0.7, bank * -0.15);

    this.arms(dt, a, speed);
  }

  /**
   * Les bras, posés de bout en bout : la pose de repos vient d'une figurine large, qui les tient écartés.
   * Une main vide balance à l'opposé de sa jambe. Celle qui tient la lanterne l'avance un peu, et ne balance presque pas.
   */
  private arms(dt: number, a: number, speed: number): void {
    const on = smoothstep(0.05, 0.9, speed), run = smoothstep(2.6, 5.6, speed), dash = sprinting(speed);
    this.breath = (this.breath + dt / 4.2) % 1;
    const air = Math.sin(this.breath * Math.PI * 2) * (1 - on), lamp = this.lamp;
    this.lamp = false;
    const chest = this.modelRotation(this.bone('chest'), this.q[7]!), ahead = this.v[0]!.set(0, 0, 1).applyRotationQuaternionInPlace(chest), yaw = Math.atan2(ahead.x, ahead.z);
    for (const arm of this.limbs) {
      const { side } = arm, forward = Math.cos(a - 0.35) * -side, held = lamp && side > 0;
      const swing = on * mix(mix(17, 36, run), 46, dash) * forward;
      const free: Aim = AIM;
      if (held) {
        free.out = mix(15, 17, on) + air * 0.4; free.swing = mix(9, 4, run) + swing * 0.14; free.bend = mix(24, 34, run) - on * 3 * forward; free.inward = -6; free.roll = 0; free.cock = mix(4, 10, run);
      } else {
        // En courant, le coude plie, et plie encore quand la main passe devant.
        free.out = mix(7, 11, run) + air * 0.5; free.swing = mix(-1, mix(-9, -14, dash), run) + swing; free.inward = mix(16, 8, run); free.roll = mix(0, 6, run); free.cock = mix(6, 2, run);
        free.bend = mix(13 + on * (7 + 9 * forward), mix(78, 88, dash) + 12 * forward, run);
      }
      this.reach(arm, free, chest, yaw);
    }
  }

  /** Pose un bras : épaule, coude, poignet, d'après ses angles. */
  private reach(arm: Arm, { out, swing, bend, inward, roll, cock }: Aim, chest: Quaternion, yaw: number): void {
    const { side } = arm, [parentQ, aim, upper, lower] = this.q as [Quaternion, Quaternion, Quaternion, Quaternion], [along, front, across, hinge, next] = this.v as [Vector3, Vector3, Vector3, Vector3, Vector3];
    const [so, co, ss, cs, si, ci, sb, cb] = [Math.sin(out * RAD), Math.cos(out * RAD), Math.sin(swing * RAD), Math.cos(swing * RAD), Math.sin(inward * RAD), Math.cos(inward * RAD), Math.sin(bend * RAD), Math.cos(bend * RAD)];
    // Le long du bras, puis ce qui est devant lui, puis ce qui est vers le corps : le coude plie entre les deux.
    along.set(side * so, -co * cs, co * ss);
    front.set(0, ss, cs);
    across.set(-side * co, -so * cs, so * ss);
    front.scaleInPlace(ci).addInPlace(across.scaleInPlace(si));
    Vector3.CrossToRef(along, front, hinge);
    next.copyFrom(along).scaleInPlace(cb).addInPlace(front.scaleInPlace(sb));
    Quaternion.RotationYawPitchRollToRef(yaw, 0, 0, aim);
    for (const v of [along, hinge, next]) v.applyRotationQuaternionInPlace(aim);
    this.frame(along, hinge, upper).multiplyToRef(arm.upperIn, upper);
    chest.conjugateToRef(parentQ);
    parentQ.multiplyToRef(upper, arm.upper.rotationQuaternion!);
    this.frame(next, hinge, lower).multiplyToRef(arm.lowerIn, lower);
    // La main tourne avec l'avant-bras : la moitié de la torsion s'y fait, l'autre au poignet.
    Quaternion.RotationAxisToRef(Vector3.UpReadOnly, side * roll * RAD * 0.5, aim);
    lower.multiplyToRef(aim, lower);
    upper.conjugateToRef(parentQ);
    parentQ.multiplyToRef(lower, arm.lower.rotationQuaternion!);
    Quaternion.RotationYawPitchRollToRef(side * roll * RAD * 0.5, cock * RAD, 0, aim);
    arm.wristIn.multiplyToRef(aim, arm.wrist.rotationQuaternion!);
    arm.hand.rotationQuaternion!.copyFromFloats(0, 0, 0, 1);
  }
}
