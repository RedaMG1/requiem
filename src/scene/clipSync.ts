/** L'onde part quand la lame frappe le sol, et met ce temps à atteindre les héros. */
export const WAVE_TRAVEL_MS = 320;

const STRIKE_MS = 250;
/** Un geste se prolonge au plus de ce temps après son impact. */
const FOLLOW_MS = 200;

const ease = (t: number) => t * t * (3 - 2 * t);
const clamp = (t: number) => Math.min(1, Math.max(0, t));

/**
 * Instant à afficher dans une animation d'attaque, pour que l'arme touche exactement à l'impact.
 * Le geste s'arme lentement, puis part à vitesse réelle dans les dernières `strikeMs`.
 */
export function clipTimeAt(tMs: number, impactMs: number, contactSec: number, strikeMs = STRIKE_MS): number {
  const strike = Math.min(strikeMs, impactMs, contactSec * 1000);
  const ready = impactMs - strike;
  if (tMs >= ready) return contactSec + (tMs - impactMs) / 1000;
  return (tMs / ready) * (contactSec - strike / 1000);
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

/** Part du trajet vers la cible : 0 à sa place, 1 au contact. */
export function travelAt(tMs: number, impactMs: number, endMs: number): number {
  const arrive = impactMs * 0.75;
  const leave = impactMs + (endMs - impactMs) * 0.35;
  if (tMs < arrive) return ease(clamp(tMs / arrive));
  if (tMs < leave) return 1;
  return 1 - ease(clamp((tMs - leave) / (endMs - leave)));
}
