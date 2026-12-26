import { mix, smoothstep, wrap } from './smooth';
import { cycleOf, footAt, running, type Foot } from './stride';

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Où le corps en est. `heading` : vers où il avance vraiment, qui n'est pas toujours là où il regarde. */
export interface Ride { x: number; y: number; z: number; yaw: number; heading: number; speed: number; /** Le joueur veut avancer. */ going: boolean }
/** Hauteur de ce qu'on foule en ce point : le dessus d'une marche, le dos d'un pont. */
export type Tread = (x: number, z: number) => number;

/** Une pose d'arrêt : pour chaque pied, son écart vers sa gauche, son avance, et le talon levé. Le gauche d'abord. */
export type Stance = readonly [Spot, Spot];
export interface Spot { readonly x: number; readonly z: number; readonly pitch: number }
/** Debout, un pied un peu devant l'autre. Un genou à terre, pour ramasser. En fente, pour pousser ou tendre la main. */
export const STANCES = {
  stand: [{ x: 0.17, z: 0.03, pitch: 0 }, { x: -0.17, z: -0.1, pitch: 0 }],
  kneel: [{ x: 0.2, z: 0.3, pitch: 0 }, { x: -0.17, z: -0.42, pitch: 0.95 }],
  lunge: [{ x: 0.17, z: 0.24, pitch: 0 }, { x: -0.19, z: -0.34, pitch: 0.28 }],
} as const satisfies Record<string, Stance>;
export type StanceId = keyof typeof STANCES;

/** Un pied. `x`, `y`, `z` sont dans le monde ; `pitch` et `yaw`, dans le repère du corps. */
export interface Footfall {
  x: number; y: number; z: number; pitch: number;
  /** De combien il reste tourné par rapport au corps : posé, il ne tourne pas avec lui. */
  yaw: number;
  /** Il porte : il ne bouge plus d'un millimètre. */
  down: boolean;
  /** Part du poids qu'il porte, de 0 à 1. */
  load: number;
}
interface Leg extends Footfall {
  /** Là où il s'est posé, et son cap. */
  ax: number; az: number; aa: number;
  /** Écart avec l'endroit où la foulée le voudrait, à l'instant où il a quitté le sol. */
  ex: number; ez: number; ea: number; ey: number;
  /** Hauteur et bascule qui restent d'avant, après un changement d'allure : elles s'effacent. */
  ry: number; rp: number;
  /** Avancée d'un pas d'ajustement, de 0 à 1. */
  t: number;
  /** Ce qu'il a à monter ou à descendre pendant ce pas. */
  climb: number;
}

/** Au-delà de `far`, la jambe ne suit plus : le pied posé cède, à `give` mètres par seconde au plus. Jamais d'un coup. À l'arrêt, `still` lui laisse le temps de faire un pas. */
const STRETCH = { far: 0.5, still: 0.72, give: 5, turn: 1 };
/** Allure sous laquelle il ne marche plus, une fois la touche lâchée : le pied en l'air va droit à sa place, et l'autre le rejoint. */
const REST = 3;
/** À l'arrêt, un pied se replace s'il est à plus de cette distance de sa place, ou plus tourné que ça. */
const RESTLESS = { far: 0.1, turn: 0.42 };
const FADE_S = 0.055;
/** Part de l'écart qui reste à ce moment du vol : il a tout rattrapé avant de se poser. */
const catching = (s: number) => 1 - smoothstep(0, 0.88, s);
/** Le pied gauche, le droit, ou aucun. */
export type Side = -1 | 0 | 1;
/** Un pied de rang pair est à gauche. */
const SIDES = [1, -1] as const;

/**
 * Les deux pieds, posés dans le monde. Un pied qui porte reste cloué où il s'est posé, même si le corps freine, tourne ou s'arrête ;
 * c'est en l'air qu'il rattrape la foulée. À l'arrêt, chaque pied mal placé fait un petit pas, l'un après l'autre.
 */
export class Steps {
  /** Où il en est dans son cycle de deux pas, de 0 à 1 : à 0, le pied gauche se pose. */
  phase = 0.1;
  striding = false;
  /** Un pied vient de toucher le sol, à cette image. */
  landed = false;
  /** Le pied qui vient de se poser, et celui qui vient de quitter le sol, à cette image : 0 à gauche, 1 à droite, -1 pour aucun. Les petits pas sur place comptent aussi. */
  fell: Side = -1;
  rose: Side = -1;
  stance: StanceId = 'stand';
  readonly feet: readonly [Leg, Leg] = [leg(), leg()];
  private readonly at: Foot = { z: 0, y: 0, pitch: 0, planted: true };

  /** `tall` : la longueur de ses jambes, comparée à celles du frère. */
  constructor(private readonly tall = 1) {}

  /** Pose les deux pieds à leur place, tout de suite. */
  place(ride: Ride, tread: Tread): void {
    this.striding = this.landed = false;
    this.phase = 0.1;
    this.stance = 'stand';
    this.feet.forEach((foot, i) => {
      Object.assign(foot, leg());
      this.rest(ride, i, foot);
      foot.y = foot.ey = tread(foot.x, foot.z);
      foot.ax = foot.x; foot.az = foot.z; foot.aa = ride.yaw;
    });
  }

  update(dt: number, ride: Ride, tread: Tread): void {
    this.landed = false;
    this.fell = this.rose = -1;
    const { speed, going } = ride;
    if (this.striding ? !going && speed < REST : going || speed > REST) this.change(ride, tread);
    if (this.striding) this.stride(dt, ride, tread); else this.settle(dt, ride, tread);
  }

  /** De l'arrêt à la marche, ou l'inverse : chaque pied part d'où il est vraiment. */
  private change(ride: Ride, tread: Tread): void {
    this.striding = !this.striding;
    const { feet } = this;
    if (this.striding) {
      // Le pied déjà en l'air continue. Sinon, celui qui est derrière part le premier.
      const s = Math.sin(ride.heading), c = Math.cos(ride.heading), ahead = (f: Leg) => f.x * s + f.z * c;
      const first = !feet[0].down ? 0 : !feet[1].down ? 1 : ahead(feet[0]) <= ahead(feet[1]) ? 0 : 1;
      const { duty } = cycleOf(ride.speed), share = feet[first]!.down ? 0 : Math.min(0.35, feet[first]!.t);
      const phase = duty + share * (1 - duty) - first * 0.5;
      this.phase = phase - Math.floor(phase);
    }
    feet.forEach((foot, i) => {
      const { x, y, z, pitch, yaw } = foot;
      let part = 1;
      foot.ry = foot.rp = foot.t = 0;
      foot.ey = foot.down || !this.striding ? y : tread(x, z);
      if (this.striding) {
        const at = this.want(ride, i, foot);
        foot.rp = pitch - at.pitch;
        if (!foot.down) {
          foot.ry = y - foot.ey - at.y * this.tall;
          part = catching(this.swinging(i, ride.speed));
        }
      } else this.rest(ride, i, foot);
      foot.ex = (x - foot.x) / part; foot.ez = (z - foot.z) / part; foot.ea = yaw / part;
      foot.x = x; foot.y = y; foot.z = z; foot.pitch = pitch;
    });
  }
  /** Avancée du pied en l'air, de 0 à 1. */
  private swinging(i: number, speed: number): number {
    const { duty } = cycleOf(speed / this.tall), p = this.phase + i * 0.5;
    return clamp((p - Math.floor(p) - duty) / (1 - duty), 0, 1);
  }

  /** Où la foulée voudrait ce pied, dans le monde. Écrit dans `x` et `z`. */
  private want(ride: Ride, i: number, out: { x: number; z: number }): Foot {
    const { yaw, heading, speed } = ride, { tall } = this, side = SIDES[i]!, at = footAt(this.phase + i * 0.5, speed / tall, this.at), wide = side * mix(0.105, 0.07, running(speed)) * tall;
    out.x = ride.x + Math.cos(yaw) * wide + Math.sin(heading) * at.z * tall;
    out.z = ride.z - Math.sin(yaw) * wide + Math.cos(heading) * at.z * tall;
    return at;
  }
  private rest(ride: Ride, i: number, out: { x: number; z: number }): void {
    const { x, z } = STANCES[this.stance][i]!, s = Math.sin(ride.yaw), c = Math.cos(ride.yaw), { tall } = this;
    out.x = ride.x + (c * x + s * z) * tall;
    out.z = ride.z + (c * z - s * x) * tall;
  }

  private stride(dt: number, ride: Ride, tread: Tread): void {
    const { speed, yaw, heading } = ride, { seconds, duty } = cycleOf(speed / this.tall), cycle = seconds * Math.sqrt(this.tall);
    this.phase = (this.phase + dt / cycle) % 1;
    this.feet.forEach((foot, i) => {
      const at = this.want(ride, i, foot), { pitch, y: up } = at;
      this.wane(foot, dt);
      if (at.planted) {
        if (!foot.down) this.land(foot, foot.x, foot.z, yaw + foot.yaw, tread, speed);
        this.hold(foot, yaw, STRETCH.far, dt);
        foot.y = foot.ey;
        const p = this.phase + i * 0.5, t = (p - Math.floor(p)) / duty;
        foot.load = smoothstep(0, 0.12, t) * (1 - smoothstep(0.86, 1, t));
      } else {
        const s = this.swinging(i, speed);
        const leaves = foot.down;
        if (leaves) { foot.down = false; this.rose = i as Side; foot.ex = foot.ax - foot.x; foot.ez = foot.az - foot.z; foot.ea = foot.yaw; }
        // En l'air, il rejoint la foulée ; et il vise dès maintenant la marche où il va se poser.
        const fade = catching(s), left = (1 - s) * (1 - duty) * cycle, goes = at.z * this.tall, lands = footAt(duty * 0.02, speed / this.tall, this.at).z * this.tall;
        foot.x += foot.ex * fade;
        foot.z += foot.ez * fade;
        foot.yaw = foot.ea * fade;
        const next = tread(foot.x + Math.sin(heading) * (lands - goes + speed * left), foot.z + Math.cos(heading) * (lands - goes + speed * left));
        // La marche visée peut changer en route, s'il accélère : le pied s'y fait en douceur.
        foot.climb += (next - foot.ey - foot.climb) * (leaves ? 1 : 1 - Math.exp(-dt / 0.04));
        // Pour monter, il se lève d'abord, puis il avance : sinon il traverserait le coin de la marche. Pour descendre, il attend d'avoir passé le bord.
        const { climb } = foot, wait = smoothstep(0.03, 0.15, climb) * (1 - smoothstep(0.04, 0.5, s));
        foot.x += (foot.ax - foot.x) * wait;
        foot.z += (foot.az - foot.z) * wait;
        foot.y = foot.ey + climb * (climb > 0 ? smoothstep(0, 0.36, s) : smoothstep(0.3, 1, s)) + up * this.tall;
        foot.load = 0;
      }
      foot.y += foot.ry;
      foot.pitch = pitch + foot.rp;
    });
  }

  private settle(dt: number, ride: Ride, tread: Tread): void {
    const { feet } = this;
    // Si l'autre pied est resté loin derrière, il n'attend pas que le premier soit posé.
    const late = feet.some(foot => foot.down && Math.hypot(foot.ex, foot.ez) > 0.4);
    let free = feet.every(foot => foot.down || foot.t > (late ? 0.4 : 0.62));
    feet.forEach((foot, i) => {
      this.rest(ride, i, foot);
      this.wane(foot, dt);
      if (foot.down) this.hold(foot, ride.yaw, STRETCH.still, dt);
    });
    if (free) {
      const off = (foot: Leg) => (foot.down ? Math.max(Math.hypot(foot.ex, foot.ez) / RESTLESS.far, Math.abs(foot.yaw) / RESTLESS.turn) : 0), a = off(feet[0]), b = off(feet[1]);
      const worst = feet[a >= b ? 0 : 1];
      if (Math.max(a, b) > 1) { worst.down = false; this.rose = a >= b ? 0 : 1; worst.t = 0; worst.ea = worst.yaw; worst.rp = 0; worst.ey = worst.y; free = false; this.rest(ride, a >= b ? 0 : 1, worst); }
    }
    feet.forEach((foot, i) => {
      const goal = STANCES[this.stance][i]!.pitch;
      if (foot.down) {
        foot.y = foot.ey;
        foot.pitch += (goal - foot.pitch) * (1 - Math.exp(-dt / 0.09));
        foot.load = Math.min(1, foot.load + dt / 0.12);
        return;
      }
      const far = Math.hypot(foot.ex, foot.ez);
      foot.t = Math.min(1, foot.t + dt / (0.24 + Math.min(0.14, far * 0.16)));
      const { t } = foot, k = t * t * t * (t * (6 * t - 15) + 10), left = 1 - k, arc = Math.sin(Math.PI * t);
      foot.x += foot.ex * left;
      foot.z += foot.ez * left;
      foot.yaw = foot.ea * left;
      foot.y = foot.ey * left + tread(foot.x, foot.z) * k + clamp(0.045 + far * 0.2, 0.05, 0.15) * arc;
      foot.pitch += (goal + clamp(far * 0.9, 0.12, 0.4) * Math.sin(Math.PI * Math.min(1, t * 1.25)) - foot.pitch) * (1 - Math.exp(-dt / 0.05));
      foot.load = 0;
      if (t >= 1) this.land(foot, foot.x, foot.z, ride.yaw, tread, 0);
    });
  }

  private wane(foot: Leg, dt: number): void {
    const left = Math.exp(-dt / FADE_S);
    foot.ry *= left;
    foot.rp *= left;
  }
  private land(foot: Leg, x: number, z: number, yaw: number, tread: Tread, speed: number): void {
    foot.down = true;
    foot.ax = x; foot.az = z; foot.aa = yaw;
    const ground = tread(x, z);
    foot.ry = clamp(foot.y - ground, -0.08, 0.08);
    foot.ey = ground;
    this.landed ||= speed > 0.5;
    this.fell = foot === this.feet[0] ? 0 : 1;
  }
  /** Cloué au sol. Trop loin du corps, il finit par céder un peu. */
  private hold(foot: Leg, yaw: number, most: number, dt: number): void {
    let dx = foot.ax - foot.x, dz = foot.az - foot.z;
    const far = Math.hypot(dx, dz);
    if (far > most) { const k = Math.max(most, far - STRETCH.give * dt) / far; dx *= k; dz *= k; foot.ax = foot.x + dx; foot.az = foot.z + dz; }
    foot.ex = dx; foot.ez = dz;
    foot.x = foot.ax; foot.z = foot.az;
    const turned = clamp(wrap(foot.aa - yaw), -STRETCH.turn, STRETCH.turn);
    foot.aa = yaw + turned;
    foot.yaw = turned;
  }
}

function leg(): Leg {
  return { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, down: true, load: 1, ax: 0, az: 0, aa: 0, ex: 0, ez: 0, ea: 0, ey: 0, ry: 0, rp: 0, t: 0, climb: 0 };
}
