import { mix, smoothstep } from './smooth';

/** La foulée en chiffres : la cadence, la course d'un pied, la portée d'une jambe. Rien que des nombres, donc facile à tester. Les pas eux-mêmes sont dans `steps.ts`. */

/** Les allures du joueur, en m/s. `stroll` : le pas lent des scènes. `jog` : l'allure normale, une petite foulée. `sprint` : Maj. */
export const SPEED = { stroll: 1.45, jog: 4, sprint: 8.4 };
/** De 0 à 1 : la marche devient une course. Il court déjà à son allure normale. */
export const running = (speed: number) => smoothstep(2.1, 3.9, speed);
/** De 0 à 1 : la course devient un sprint. */
export const sprinting = (speed: number) => smoothstep(5, 8.4, speed);

/**
 * Durée d'un cycle complet, deux pas, et part du temps où chaque pied est posé. En marche, un pied est toujours au sol ; en course, il y a un temps de vol.
 * Ce sont les cadences d'un vrai coureur de cette taille : 100 pas par minute au pas, 165 en petite foulée, 190 en sprint.
 */
export function cycleOf(speed: number): { seconds: number; duty: number } {
  const run = running(speed), dash = sprinting(speed);
  return { seconds: mix(mix(1.26, 1, Math.min(1, speed / 2.1)), 0.73, run) - 0.1 * dash, duty: mix(mix(0.65, 0.6, Math.min(1, speed / 2.1)), 0.36, run) - 0.1 * dash };
}

export interface Foot { z: number; y: number; pitch: number; planted: boolean }

/**
 * Où est l'avant du pied à cet instant du cycle, devant (+) ou derrière (−) la hanche.
 * Posé, il recule exactement à la vitesse du corps : à allure constante, il ne glisse jamais au sol.
 */
export function footAt(phase: number, speed: number, out: Foot): Foot {
  const { seconds, duty } = cycleOf(speed), run = running(speed), dash = sprinting(speed), alive = smoothstep(0, 1.1, speed);
  // En marche il pose le talon loin devant ; en course, le pied tombe presque sous lui.
  const travel = speed * duty * seconds, front = travel * mix(0.56, 0.45, run) + 0.06 * alive;
  const off = mix(0.72, 1, run) * alive, strike = mix(-0.27, -0.06, run) * alive;
  const p = phase - Math.floor(phase);
  if (p < duty) {
    const t = p / duty;
    out.planted = true;
    out.z = front - travel * t;
    out.y = 0;
    out.pitch = strike * (1 - smoothstep(0, 0.25, t)) + off * smoothstep(0.46, 1, t) ** 1.4;
    return out;
  }
  const s = (p - duty) / (1 - duty), s2 = s * s, s3 = s2 * s;
  // Le pied quitte le sol et le retrouve à la vitesse du sol : ni secousse au départ, ni choc à la pose.
  const slope = -speed * (1 - duty) * seconds * 0.6, back = front - travel;
  out.planted = false;
  out.z = (2 * s3 - 3 * s2 + 1) * back + (s3 - 2 * s2 + s) * slope + (3 * s2 - 2 * s3) * front + (s3 - s2) * slope;
  // Le talon remonte derrière lui, puis le pied redescend presque à plat.
  out.y = mix(mix(0.1, 0.25, run), 0.44, dash) * alive * Math.sin(Math.PI * s ** 0.8) ** 1.25;
  out.pitch = mix(off, strike, smoothstep(0.1, 0.88, s)) + mix(0, mix(0.5, 0.75, dash), run) * Math.sin(Math.PI * Math.min(1, s * 1.3)) ** 2;
  return out;
}

/** Longueur de jambe à donner pour atteindre `wanted`. Près de l'extension, elle freine en douceur : un genou qui se tend d'un coup claque. */
export function reachOf(wanted: number, full: number): number {
  const soft = full * 0.045, from = full * 0.998 - soft;
  return wanted <= from ? wanted : from + soft * (1 - Math.exp(-(wanted - from) / soft));
}
