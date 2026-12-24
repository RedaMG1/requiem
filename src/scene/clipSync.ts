/** L'onde part quand la lame frappe le sol, et met ce temps à atteindre les héros. */
export const WAVE_TRAVEL_MS = 320;

const STRIKE_MS = 250;
/** Un geste se prolonge au plus de ce temps après son impact. */
const FOLLOW_MS = 200;

const ease = (t: number) => t * t * (3 - 2 * t);
const clamp = (t: number) => Math.min(1, Math.max(0, t));

/**
 * Instant à afficher dans une animation d'attaque, pour que l'arme touche exactement à l'impact.
 * Le geste s'arme vite, reste suspendu un instant, puis part à vitesse réelle dans les dernières `strikeMs`.
 * Après l'impact il s'amortit, et s'arrête `followSec` plus loin.
 */
export function clipTimeAt(tMs: number, impactMs: number, contactSec: number, strikeMs = STRIKE_MS, followSec = Infinity): number {
  const strike = Math.min(strikeMs, impactMs, contactSec * 1000);
  const ready = impactMs - strike;
  const after = (tMs - impactMs) / 1000;
  if (after > 0 && followSec !== Infinity) return contactSec + followSec * (1 - Math.exp(-after / followSec));
  if (tMs >= ready) return contactSec + after;
  return (1 - (1 - tMs / ready) ** 3) * (contactSec - strike / 1000);
}

const BOUNCE_MS = 90;
const SETTLE_MS = 270;

/** Recul d'une lame parée : 0 au choc, 1 au plus loin, puis de nouveau 0. */
export function reboundAt(sinceMs: number): number {
  if (sinceMs <= 0) return 0;
  if (sinceMs <= BOUNCE_MS) return Math.sin((sinceMs / BOUNCE_MS) * (Math.PI / 2));
  return 1 - ease(clamp((sinceMs - BOUNCE_MS) / SETTLE_MS));
}

/** Coup d'un enchaînement en cours de jeu, avec le temps compté depuis le début de son geste. */
export function strikeAt(tMs: number, impacts: readonly number[]): { index: number; elapsed: number; impact: number } {
  let start = 0;
  for (const [index, impact] of impacts.entries()) {
    const next = impacts[index + 1];
    const end = next === undefined ? Infinity : impact + Math.min(FOLLOW_MS, (next - impact) * 0.45);
    if (tMs < end) return { index, elapsed: tMs - start, impact: impact - start };
    start = end;
  }
  throw new Error('strikeAt : aucun impact');
}

const LEAN_MS = 260;
const HOLD_MS = 130;
const RISE_MS = 440;

/** Poids porté dans le coup : 0 debout, 1 au moment de l'impact. */
export function weightAt(tMs: number, impactMs: number): number {
  if (tMs <= impactMs) return ease(clamp((tMs - impactMs + LEAN_MS) / LEAN_MS));
  return 1 - ease(clamp((tMs - impactMs - HOLD_MS) / RISE_MS));
}

/**
 * Poids porté à cet instant d'un enchaînement, chaque coup ayant le sien : `strengths[i]` à l'impact `i`.
 * On garde le plus fort des coups voisins, pour que le corps passe de l'un à l'autre sans se redresser d'un coup.
 */
export function weightOver(tMs: number, impacts: readonly number[], strengths: readonly number[]): number {
  let most = 0;
  for (let i = 0; i < impacts.length; i++) most = Math.max(most, weightAt(tMs, impacts[i]!) * strengths[i]!);
  return most;
}

/** Bond ou recul : 0, puis 1 après `riseMs`, puis retour à 0 à `totalMs`. */
export function burstAt(tMs: number, riseMs: number, totalMs: number): number {
  if (tMs <= riseMs) return Math.sin((Math.max(0, tMs) / riseMs) * (Math.PI / 2));
  return 1 - ease(clamp((tMs - riseMs) / (totalMs - riseMs)));
}

/** Le buste se déroule en ce temps, et passe droit devant juste au moment du coup. */
const UNWIND_MS = 100;
const OVER_MS = 70;
const KEEP_MS = 60;
const RELAX_MS = 320;
/** Jusqu'où il dépasse, par rapport à ce qu'il s'était armé. */
const OVERSHOOT = 0.85;
/** Temps qu'il met à s'armer, sauf avis contraire du geste. */
export const WIND_MS = 260;

/** Buste autour d'un coup : 0 au repos, −1 quand il est armé, puis il se déroule et dépasse de l'autre côté. */
export function coilAt(sinceMs: number, windMs = WIND_MS): number {
  if (sinceMs <= -UNWIND_MS) return -ease(clamp((sinceMs + UNWIND_MS + windMs) / windMs));
  if (sinceMs <= OVER_MS) return -1 + (1 + OVERSHOOT) * ease((sinceMs + UNWIND_MS) / (UNWIND_MS + OVER_MS));
  return OVERSHOOT * (1 - ease(clamp((sinceMs - OVER_MS - KEEP_MS) / RELAX_MS)));
}
