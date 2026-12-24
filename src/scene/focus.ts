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
  return lead <= Math.max(FOCUS_LEAD_MS, Math.max(cue.windowMs, cue.windows.dodge ?? 0) + BEFORE_WINDOW_MS) ? strength : 1;
}

export interface Ring {
  /** Rayon du cercle mobile, en rayons de la cible : 1 à l'impact. */
  size: number;
  /** Une réponse serait acceptée maintenant. */
  open: boolean;
  /** On a le choix entre parer et esquiver. */
  either: boolean;
  /** Un appui raté bloque encore la défense. */
  blocked: boolean;
  /** Couleur : ce qu'on peut faire maintenant, ou ce qui est conseillé tant qu'il est trop tôt. */
  tone: DefenseKind | 'strike';
}

export function ringAt(cue: Cue | null, now: number): Ring | null {
  if (!cue) return null;
  const lead = cue.impactAt - now;
  if (lead > RING_LEAD_MS) return null;
  const blocked = now < cue.lockedUntil;
  const { parry = 0, dodge = 0 } = cue.windows;
  const either = parry > 0 && dodge > 0;
  // L'esquive s'ouvre la première, puis la parade, qui rapporte plus.
  const ready = !either ? (lead <= cue.windowMs ? 'advised' : null) : lead <= parry ? 'parry' : lead <= dodge ? 'dodge' : null;
  const advised = cue.side === 'strike' ? 'strike' : cue.accepts[0]!;
  return {
    size: 1 + ((START_SIZE - 1) * Math.max(-60, lead)) / RING_LEAD_MS,
    open: !blocked && ready !== null,
    blocked,
    either,
    tone: ready === null || ready === 'advised' ? advised : ready,
  };
}
