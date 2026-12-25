import type { BossAttackId } from '../data/boss';

/** Une attaque du Veilleur, d'un seul tenant : forgée par `scripts/gestes`, jouée à sa vitesse. */
export interface BossMove {
  clip: string;
  /** Instants du geste où la lame touche, en secondes. Pour une onde, c'est la pierre qu'elle touche. */
  contacts: readonly number[];
  /** Côté où part la lame à chaque coup : 1 vers sa gauche, −1 vers sa droite, 0 tout droit. */
  sides: readonly number[];
  /** Distance entre lui et sa proie au départ du coup, à la longueur de sa lame. 0 : il frappe de sa place. */
  reach: number;
  /** Moment où il lève sa lame au ciel, en ms : la caméra la suit. */
  high?: number;
}

export const BOSS_MOVES: Record<BossAttackId, BossMove> = {
  slash: { clip: 'Taillade', contacts: [0.9], sides: [1], reach: 5.3 },
  chain: { clip: 'Enchainement', contacts: [0.8, 1.3, 2.2], sides: [-1, 1, 0], reach: 5.3, high: 1360 },
  wave: { clip: 'Onde', contacts: [0.88], sides: [0], reach: 0, high: 0 },
  sweep: { clip: 'Fauche', contacts: [1.4], sides: [1], reach: 5 },
  pierce: { clip: 'Saignee', contacts: [1.35], sides: [0], reach: 6.9 },
  fury: { clip: 'Fureur', contacts: [0.7, 1.15, 2, 2.45, 3.25, 4.03], sides: [-1, 1, -1, 1, 0, 0], reach: 5.3, high: 2560 },
};
/** Il se jette en avant de cette distance dans chaque coup. */
export const LUNGE = 0.45;
/** Le dernier coup du prologue. */
export const COUPERET: BossMove = { clip: 'Couperet', contacts: [1.75], sides: [0], reach: 5.2, high: 300 };

/** Ses autres gestes. */
export const BOSS_CLIPS = {
  idle: 'Garde',
  /** Un coup léger, un coup lourd, et sa lame renvoyée par une parade. */
  hit: 'Touche', heavy: 'Choc', thrown: 'Repousse',
  /** Il s'effondre sur son épée, y reste, et se relève. */
  break: 'Brise', broken: 'Abattu', rise: 'Releve',
  death: 'Chute', rage: 'Colere',
} as const;

/** Une lame parée repart de ce temps en arrière dans son geste. */
export const REBOUND_SEC = 0.2;
/** Juste avant le premier coup, le geste va toujours à sa vitesse : c'est ce départ que le joueur apprend à lire. */
const TRUE_MS = 520;

/**
 * Instant du geste à montrer, `tMs` après le début d'une attaque dont les coups tombent à `impactsMs`.
 * Quand le combat laisse plus de temps que le geste, c'est l'élan qui prend le sien. Le coup, lui, ne change jamais de vitesse.
 */
export function wholeSecond(tMs: number, impactsMs: readonly number[], { contacts }: Pick<BossMove, 'contacts'>): number {
  const impact = impactsMs[0]!, contact = contacts[0]! * 1000;
  const lead = Math.min(TRUE_MS, contact * 0.6);
  const [ready, start] = [impact - lead, contact - lead];
  if (tMs >= ready) return (tMs + contact - impact) / 1000;
  const x = Math.max(0, tMs) / ready;
  // Part doucement, et arrive à la vitesse du geste.
  const slow = Math.max(0, 2 - ready / start);
  return (start * (slow * x + (1 - slow) * x * x)) / 1000;
}
