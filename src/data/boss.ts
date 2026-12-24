import type { DefenseKind } from '../core/types';
import { BOSS_SPEED } from './heroes';

export type BossAttackId = 'slash' | 'chain' | 'wave' | 'sweep' | 'pierce' | 'fury';
export type HitKind = 'weapon' | 'wave' | 'sweep' | 'pierce';

export interface BossHit {
  at: number;
  damage: number;
  kind: HitKind;
}

export interface BossAttack {
  name: string;
  /** Comment y répondre, en quelques mots. */
  hint: string;
  weight: number;
  hits: readonly BossHit[];
}

export const BOSS = { name: 'Le Veilleur', maxHp: 2000, speed: BOSS_SPEED };

/** Ce qui protège de chaque coup. La première réponse est celle que le jeu conseille. */
export const ANSWERS: Record<HitKind, readonly DefenseKind[]> = {
  weapon: ['parry', 'dodge'],
  sweep: ['parry', 'dodge'],
  pierce: ['dodge', 'parry'],
  wave: ['jump'],
};
/** Ces coups touchent tous les héros debout, et une seule défense vaut pour tous. */
export const HITS_EVERYONE: Record<HitKind, boolean> = { weapon: false, pierce: false, sweep: true, wave: true };

/** PA retirés par une saignée subie. */
export const PIERCE_DRAIN = 2;

const weapon = (at: number, damage: number): BossHit => ({ at, damage, kind: 'weapon' });
const wave = (at: number, damage: number): BossHit => ({ at, damage, kind: 'wave' });

/** `chain` disparaît sous 50 % de vie, remplacé par `fury`. */
export const BOSS_ATTACKS: Record<BossAttackId, BossAttack> = {
  slash: { name: 'Taillade', hint: 'Pare pour contre-attaquer, ou esquive', weight: 3, hits: [weapon(900, 50)] },
  chain: { name: 'Enchaînement', hint: 'Trois coups, le dernier se fait attendre', weight: 4, hits: [weapon(800, 30), weapon(1300, 30), weapon(2200, 30)] },
  wave: { name: 'Onde', hint: 'Saute', weight: 3, hits: [wave(1200, 45)] },
  sweep: { name: 'Fauche', hint: 'Pare ou esquive, un seul appui pour les trois', weight: 3, hits: [{ at: 1400, damage: 35, kind: 'sweep' }] },
  pierce: { name: 'Saignée', hint: 'Esquive ou pare, elle vole 2 PA', weight: 2, hits: [{ at: 1350, damage: 55, kind: 'pierce' }] },
  fury: {
    name: 'Fureur', hint: 'Cinq coups, puis saute', weight: 4,
    hits: [weapon(700, 30), weapon(1150, 30), weapon(2000, 30), weapon(2450, 30), weapon(3250, 30), wave(4350, 35)],
  },
};
