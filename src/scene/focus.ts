import type { Cue } from '../core/combat';
import type { DefenseKind } from '../core/types';

/** Le cercle apparaît au plus tôt ce temps avant l'impact, en ms de jeu. */
export const RING_LEAD_MS = 720;
/** Le temps ralentit au plus tard ce temps avant l'impact, ou juste avant l'ouverture de la fenêtre. */
const FOCUS_LEAD_MS = 320;
const BEFORE_WINDOW_MS = 40;
/** Taille de départ du cercle, en rayons de la cible. */
const START_SIZE = 3.1;

/** Vitesse du temps à cet instant : `strength` juste avant un coup à défendre, 1 sinon. */
export function focusAt(cue: Cue | null, now: number, strength: number): number {
  if (!cue || cue.side !== 'defend' || cue.armed) return 1;
  const lead = cue.impactAt - now;
  return lead <= Math.max(FOCUS_LEAD_MS, cue.windowMs + BEFORE_WINDOW_MS) ? strength : 1;
}

export interface Ring {
  /** Rayon du cercle mobile, en rayons de la cible : 1 à l'impact. */
  size: number;
  /** La réponse conseillée serait acceptée maintenant. */
  open: boolean;
  /** Un appui raté bloque encore la défense. */
  blocked: boolean;
  tone: DefenseKind | 'strike';
}

export function ringAt(cue: Cue | null, now: number): Ring | null {
  if (!cue) return null;
  const lead = cue.impactAt - now;
  if (lead > RING_LEAD_MS) return null;
  const blocked = now < cue.lockedUntil;
  return {
    size: 1 + ((START_SIZE - 1) * Math.max(-60, lead)) / RING_LEAD_MS,
    open: !blocked && lead <= cue.windowMs,
    blocked,
    tone: cue.side === 'strike' ? 'strike' : cue.accepts[0]!,
  };
}
