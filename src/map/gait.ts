import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { mix, smoothDamp, smoothstep, type Spring, swingTo } from './smooth';
import { type Ride, STANCES, Steps, type Tread } from './steps';
import { cycleOf, reachOf, running, sprinting } from './stride';

const X = new Vector3(1, 0, 0);
const RAD = Math.PI / 180, TURN = Math.PI * 2;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const spring = (value = 0): Spring => ({ value, speed: 0 });
/** Longueur des jambes du frère : les autres corps font des pas à leur taille. */
const LEGS = 1.281;

/** De la cheville à l'avant du pied, pied à plat, et l'épaisseur dessous. Mesuré sur chaque corps : ses pieds touchent alors juste le sol. */
interface Ball { up: number; back: number; sole: number }
interface Leg { thigh: TransformNode; shin: TransformNode; foot: TransformNode; toes: TransformNode; side: number; rest: Quaternion; restToes: Quaternion; thighIn: Quaternion; shinIn: Quaternion; ankle: Vector3; pitch: number; yaw: number; load: number }

/** Les bras de tous les corps du jeu ont ce repos, bras en croix, paumes vers le bas : `scripts/humains/skeleton.py`. */
const SPREAD = { upper: [-0.5141, -0.4855, -0.4855, 0.5141], lower: [0, 0, -0.0553, 0.99847], wrist: [0, 0, 0.0267, 0.99964] } as const;
/** À l'arrêt, le genou garde un peu de souplesse : part de la longueur de jambe. */
const STRAIGHT = 0.993;

/** Un bras, en degrés. `out` : écarté du corps. `swing` : levé vers l'avant. `bend` : coude plié. `inward` : l'avant-bras rentre devant le corps. `roll` : la paume tourne vers le sol. `cock` : le poignet plie vers la paume. */
interface Aim { out: number; swing: number; bend: number; inward: number; roll: number; cock: number }
const PARTS = ['out', 'swing', 'bend', 'inward', 'roll', 'cock'] as const;
interface Arm { upper: TransformNode; lower: TransformNode; wrist: TransformNode; hand: TransformNode; side: number; upperIn: Quaternion; lowerIn: Quaternion; wristIn: Quaternion; at: Record<keyof Aim, Spring> }

/** Ce qu'un geste demande au corps par-dessus sa marche : voir `gesture.ts`. Tout à zéro, il ne demande rien. */
export interface Bearing {
  /** De combien le bassin descend et recule, en mètres. */
  drop: number;
  back: number;
  /** Buste penché en avant, tourné vers sa gauche, et couché sur sa droite, en radians. */
  bow: number;
  twist: number;
  tilt: number;
  /** Où il regarde, dans le repère du corps, et combien, de 0 à 1. */
  look: number;
  lookYaw: number;
  lookPitch: number;
}
export const upright = (): Bearing => ({ drop: 0, back: 0, bow: 0, twist: 0, tilt: 0, look: 0, lookYaw: 0, lookPitch: 0 });

/**
 * Marche et course calculées à chaque image : les allures s'enchaînent sans changement d'animation.
 * Les pieds d'abord (`steps.ts`), puis le bassin qui les suit, le buste qui équilibre, la tête qui reste calme, et les bras qui balancent avec un peu de retard.
 */
export class Gait {
  readonly steps: Steps;
  readonly bearing = upright();
  /** Sa main gauche porte la lanterne : à redire à chaque image. */
  lamp = false;
  private readonly bone: (name: string) => TransformNode;
  private readonly legs: Leg[];
  private readonly limbs: Arm[];
  private readonly ball: Ball;
  private readonly tall: number;
  /** De 0, arrêté, à 1, en route ; ce qui manque à ses jambes pour atteindre le sol ; la hauteur moyenne de ses pieds. */
  private readonly on = spring();
  private readonly sink = spring();
  private readonly footing = spring();
  /** Son essoufflement, de 0 à 1 ; son souffle et son appui d'une jambe sur l'autre, en tours. */
  private effort = 0;
  private breath = 0;
  private sway = 0;
  private readonly aim: Aim = { out: 0, swing: 0, bend: 0, inward: 0, roll: 0, cock: 0 };
  private readonly calm = new Quaternion();
  private readonly q = Array.from({ length: 8 }, () => new Quaternion());
  private readonly v = Array.from({ length: 8 }, () => new Vector3());

  constructor(private readonly root: TransformNode) {
    const nodes = new Map(root.getDescendants(false).map(n => [n.name, n as TransformNode]));
    this.bone = name => nodes.get(name)!;
    this.legs = (['l', 'r'] as const).map((s, i) => {
      const [thigh, shin, foot, toes] = ['upperleg', 'lowerleg', 'foot', 'toes'].map(n => this.bone(`${n}.${s}`)) as [TransformNode, TransformNode, TransformNode, TransformNode];
      return { thigh, shin, foot, toes, side: i === 0 ? 1 : -1, rest: this.modelRotation(foot, new Quaternion()).clone(), restToes: this.modelRotation(toes, new Quaternion()).clone(), thighIn: this.inFrame(thigh), shinIn: this.inFrame(shin), ankle: new Vector3(), pitch: 0, yaw: 0, load: 1 };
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
      return { upper, lower, wrist, hand, side, upperIn: within(cross), lowerIn: within(fore), wristIn: spread(SPREAD.wrist), at: Object.fromEntries(PARTS.map(p => [p, spring()])) as Arm['at'] };
    });
    const [ankle, front] = [this.modelPosition(this.legs[0]!.foot, new Vector3()), this.modelPosition(this.legs[0]!.toes, new Vector3())];
    this.ball = { up: ankle.y - front.y, back: Math.hypot(front.x - ankle.x, front.z - ankle.z), sole: front.y };
    this.tall = (this.legs[0]!.shin.position.length() + this.legs[0]!.foot.position.length()) / LEGS;
    this.steps = new Steps(this.tall);
    this.settle();
  }

  get phase(): number { return this.steps.phase; }
  /** Vrai à l'image où un pied touche le sol. */
  get landed(): boolean { return this.steps.landed; }

  /** Pose le corps là, debout, sans reste de son élan. */
  place(ride: Ride, tread: Tread): void {
    this.steps.place(ride, tread);
    for (const s of [this.on, this.sink, this.footing]) s.value = s.speed = 0;
    this.effort = 0;
    this.settle();
  }
  /** Laisse tomber les bras, tout de suite. */
  private settle(): void {
    for (const arm of this.limbs) {
      this.aimOf(arm, 0, 0);
      for (const p of PARTS) { arm.at[p].value = this.aim[p]; arm.at[p].speed = 0; }
    }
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

  /** À appeler après la pose de repos. `lean` : élan vers l'avant ; `bank` : penché dans le virage ; `ahead` : le buste regarde où l'on va. */
  update(dt: number, ride: Ride, lean: number, bank: number, ahead: number, tread: Tread): void {
    const { speed } = ride, { bearing: b, steps, ball, tall } = this;
    steps.update(dt, ride, tread);
    const on = smoothDamp(this.on, smoothstep(0.1, 1.2, speed), 0.09, dt), run = running(speed), dash = sprinting(speed);
    this.breathe(dt, dash);
    // `mid` : 1 quand le pied gauche porte tout le corps, −1 pour le droit. `bob` : 1 à chaque appui. `wave` : 1 quand le pied gauche est le plus loin devant.
    const { duty } = cycleOf(speed / tall), a = steps.phase * TURN, m = duty * Math.PI, mid = Math.cos(a - m), bob = Math.cos((a - m) * 2), wave = Math.cos(a);
    const idle = 1 - on, air = Math.sin(this.breath * TURN), puff = idle * (1 + 2.2 * this.effort) * air, shift = idle * (0.65 * Math.sin(this.sway * TURN) + 0.35 * Math.sin(this.sway * 1.7 * TURN)) * (1 - Math.min(1, b.drop * 3));
    this.calm.copyFrom(this.modelRotation(this.bone('head'), this.q[7]!));

    // Les pieds, dans le repère du corps.
    const s = Math.sin(ride.yaw), c = Math.cos(ride.yaw), hips = this.bone('hips');
    this.legs.forEach((leg, i) => {
      const foot = steps.feet[i]!, dx = foot.x - ride.x, dz = foot.z - ride.z, z = s * dx + c * dz, cp = Math.cos(foot.pitch), sp = Math.sin(foot.pitch), { ankle } = leg, cy = Math.cos(foot.yaw), sy = Math.sin(foot.yaw), along = ball.up * sp - ball.back * cp;
      ankle.set(c * dx - s * dz + along * sy, foot.y - ride.y + ball.sole + ball.up * cp + ball.back * sp, z + along * cy);
      leg.pitch = foot.pitch; leg.yaw = foot.yaw; leg.load = foot.load;
    });
    // Sur une marche ou un pont, le corps se place entre ses deux pieds.
    const under = (tread(steps.feet[0]!.x, steps.feet[0]!.z) + tread(steps.feet[1]!.x, steps.feet[1]!.z)) / 2 - ride.y;
    smoothDamp(this.footing, clamp(under, -0.3, 0.3), 0.13, dt);

    // Bassin : en marche il passe par-dessus la jambe qui porte ; en course il s'enfonce dessus, puis s'envole.
    const [hip, line, knee, dir, pole, hinge, goal] = this.v as [Vector3, Vector3, Vector3, Vector3, Vector3, Vector3, Vector3];
    this.modelPosition(this.legs[0]!.thigh, hip);
    const rise = this.legs[0]!.shin.position.length() + this.legs[0]!.foot.position.length(), stand = (STANCES.stand[0].z - STANCES.stand[1].z) / 2 * tall;
    // La figurine attendait genoux pliés : debout, il se tient droit.
    hips.position.y += Math.sqrt((rise * STRAIGHT) ** 2 - stand ** 2) + (ball.up + ball.sole) - hip.y;
    hips.position.y += this.footing.value - b.drop + tall * (on * mix(-0.044, mix(-0.075, -0.1, dash), run) + on * bob * mix(0.026, mix(-0.058, -0.05, dash), run) + 0.004 * puff);
    hips.position.x += tall * (on * mid * mix(0.04, 0.014, run) + shift * 0.03 - bank * 0.4);
    hips.position.z += tall * (lean * 0.42 + on * mix(0.01, 0.05, run) - b.back);
    this.turn(hips, on * -0.13 * wave + b.twist * 0.25, on * mix(0.02, 0.1, run) + dash * 0.08 + lean * 0.42 + b.bow * 0.38, on * mid * mix(0.05, 0.075, run) + shift * 0.028 + bank * 0.55 + b.tilt * 0.3);
    // Une jambe qui porte n'est jamais trop courte : c'est le bassin qui descend.
    let short = 0;
    for (const leg of this.legs) {
      if (leg.load <= 0) continue;
      this.modelPosition(leg.thigh, hip);
      const flat = Math.hypot(leg.ankle.x - hip.x, leg.ankle.z - hip.z), most = rise * 0.985;
      short = Math.max(short, leg.load * (hip.y - leg.ankle.y - Math.sqrt(Math.max(0.05, most * most - flat * flat))));
    }
    hips.position.y -= smoothDamp(this.sink, clamp(short, 0, 0.5), 0.045, dt);

    this.legs.forEach(leg => this.bend(leg, hip, line, knee, dir, pole, hinge, goal));

    // Buste : les épaules tournent à l'envers du bassin et restent de niveau, la poitrine respire.
    const spine = this.bone('spine'), chest = this.bone('chest');
    this.turn(spine, on * mix(0.1, 0.12, run) * wave + ahead * 0.22 + b.twist * 0.35, on * mix(0.01, 0.06, run) + dash * 0.07 + lean * 0.3 + b.bow * 0.34 + on * run * 0.02 * bob + this.effort * idle * 0.07, on * mid * mix(-0.035, -0.045, run) - shift * 0.02 + bank * -0.2 + b.tilt * 0.35);
    this.turn(chest, on * mix(0.12, 0.2, run) * wave + ahead * 0.28 + b.twist * 0.4, on * mix(0, 0.04, run) + lean * 0.12 + b.bow * 0.28 - puff * 0.014, on * mid * -0.03 - shift * 0.012 + bank * -0.15 + b.tilt * 0.35);
    this.face(on * mix(0.02, 0.05, run) + dash * 0.03 + lean * 0.12 - puff * 0.004, ahead, bank);
    this.arms(dt, a, speed, puff);
  }

  /** Le souffle : lent au repos, court après un sprint. */
  private breathe(dt: number, dash: number): void {
    this.effort = clamp(this.effort + (dash > 0.5 ? dt / 3.5 : -dt / 6), 0, 1);
    this.breath = (this.breath + dt / mix(4.3, 1.5, this.effort)) % 1;
    this.sway = (this.sway + dt / 8.5) % 10;
  }

  /** Une jambe : la hanche et le genou vont chercher le pied. */
  private bend(leg: Leg, hip: Vector3, line: Vector3, knee: Vector3, dir: Vector3, pole: Vector3, hinge: Vector3, goal: Vector3): void {
    const [, , , thighQ, shinQ, aim, foot] = this.q as [Quaternion, Quaternion, Quaternion, Quaternion, Quaternion, Quaternion, Quaternion];
    this.modelPosition(leg.thigh, hip);
    const A = leg.shin.position.length(), B = leg.foot.position.length();
    leg.ankle.subtractToRef(hip, line);
    const span = reachOf(line.length(), A + B);
    line.normalize();
    // Le genou regarde entre le corps et la pointe du pied.
    const turned = leg.yaw * 0.6 + leg.side * 0.1;
    pole.set(Math.sin(turned), 0, Math.cos(turned)); pole.subtractInPlace(dir.copyFrom(line).scaleInPlace(Vector3.Dot(pole, line))).normalize();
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
    Quaternion.RotationYawPitchRollToRef(leg.yaw, leg.pitch, 0, foot);
    foot.multiplyToRef(leg.rest, foot);
    shinQ.conjugateToRef(aim);
    aim.multiplyToRef(foot, leg.foot.rotationQuaternion!);
    Quaternion.RotationYawPitchRollToRef(leg.yaw, Math.min(0, leg.pitch) + (1 - Math.min(1, leg.load * 6)) * Math.max(0, leg.pitch) * 0.7, 0, aim);
    aim.multiplyToRef(leg.restToes, aim);
    foot.conjugateToRef(foot);
    foot.multiplyToRef(aim, leg.toes.rotationQuaternion!);
  }

  /** La tête reste calme : le corps rebondit, le regard non. */
  private face(pitch: number, ahead: number, bank: number): void {
    const { look, lookYaw, lookPitch } = this.bearing, head = this.bone('head'), [parent, wanted, now, neck] = this.q as [Quaternion, Quaternion, Quaternion, Quaternion];
    this.modelRotation(head.parent as TransformNode, parent);
    parent.multiplyToRef(head.rotationQuaternion!, now);
    Quaternion.RotationYawPitchRollToRef(mix(ahead, lookYaw, look), mix(pitch, lookPitch, look), bank * 0.25 * (1 - look), wanted);
    wanted.multiplyToRef(this.calm, wanted);
    Quaternion.SlerpToRef(now, wanted, mix(0.86, 0.95, look), wanted);
    parent.conjugateToRef(neck);
    neck.multiplyToRef(wanted, head.rotationQuaternion!);
  }

  /** Où ce bras devrait être. Une main vide balance à l'opposé de sa jambe ; celle qui tient la lanterne l'avance un peu, et ne balance presque pas. */
  private aimOf({ side }: Arm, a: number, speed: number, puff = 0): Aim {
    const { aim, lamp } = this, on = smoothstep(0.1, 1.2, speed), run = smoothstep(2, 3.7, speed), dash = sprinting(speed);
    // Le coude suit l'épaule avec un peu de retard. L'avance rattrape celui du ressort.
    const forward = Math.cos(a + 0.12) * -side, late = Math.cos(a - 0.3) * -side, swing = on * mix(mix(17, 25, run), 44, dash) * forward;
    if (lamp && side > 0) {
      aim.out = mix(14, 16, on) + puff * 0.4; aim.swing = mix(8, mix(9, 4, dash), run) + swing * 0.16; aim.bend = mix(22, mix(38, 32, dash), run) - on * 3 * late; aim.inward = -6; aim.roll = 0; aim.cock = mix(4, 10, run);
    } else {
      // En courant, le coude plie, plie encore quand la main passe devant, et la main rentre vers le milieu du corps.
      aim.out = mix(7, 11, run) + puff * 0.6; aim.swing = mix(-1, mix(-11, -15, dash), run) + swing; aim.inward = mix(14 + on * 4 * forward, 16 + 9 * forward, run);
      aim.roll = mix(0, 8, run); aim.cock = mix(6, 2, run) + on * 4 * late;
      aim.bend = mix(12 + on * (7 + 9 * late), mix(76, 90, dash) + mix(9, 15, dash) * late, run);
    }
    return aim;
  }

  /** Les bras, posés de bout en bout : la pose de repos vient d'une figurine large, qui les tient écartés. Un ressort les mène : ils finissent leur balancement quand le corps s'arrête. */
  private arms(dt: number, a: number, speed: number, puff: number): void {
    const go = smoothstep(0.4, 1.6, speed), beat = mix(9.5, 27, go), quiet = mix(0.5, 0.78, go);
    const chest = this.modelRotation(this.bone('chest'), this.q[7]!), ahead = this.v[0]!.set(0, 0, 1).applyRotationQuaternionInPlace(chest), yaw = Math.atan2(ahead.x, ahead.z);
    for (const arm of this.limbs) {
      const aim = this.aimOf(arm, a, speed, puff);
      for (const p of PARTS) aim[p] = swingTo(arm.at[p], aim[p], beat, quiet, dt);
      aim.bend = Math.max(4, aim.bend);
      this.reach(arm, aim, chest, yaw);
    }
    this.lamp = false;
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
