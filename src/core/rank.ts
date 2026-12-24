import type { CombatState } from './combat';

export type Rank = 'S' | 'A' | 'B' | 'C';

/** Meilleur combat d’un niveau. */
export interface Best {
  rank: Rank;
  ms: number;
}

type Defenses = Pick<CombatState['stats'], 'parried' | 'perfect' | 'dodged' | 'jumped' | 'hit'>;

/** Du meilleur au moins bon. */
export const RANKS: readonly Rank[] = ['S', 'A', 'B', 'C'];
const NEEDS = { S: 0.95, A: 0.85, B: 0.65 };
const PERFECT_SHARE = 1 / 3;

/** Part des coups du boss que l'équipe a parés, esquivés ou sautés. */
export function avoidedShare({ parried, dodged, jumped, hit }: Defenses): number {
  const avoided = parried + dodged + jumped;
  return avoided === 0 ? 0 : avoided / (avoided + hit);
}

/** Rang d'une victoire. */
export function rankOf(stats: Defenses): Rank {
  const share = avoidedShare(stats);
  if (share >= NEEDS.S && stats.perfect > 0 && stats.perfect >= stats.parried * PERFECT_SHARE) return 'S';
  if (share >= NEEDS.A) return 'A';
  return share >= NEEDS.B ? 'B' : 'C';
}

/** D'abord le rang, puis la durée. */
export function betterRecord(old: Best | undefined, next: Best): boolean {
  if (!old) return true;
  const gain = RANKS.indexOf(old.rank) - RANKS.indexOf(next.rank);
  return gain > 0 || (gain === 0 && next.ms < old.ms);
}
