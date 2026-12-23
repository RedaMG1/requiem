import { BOSS_SPEED } from './heroes';

export type BossAttackId = 'slash' | 'chain' | 'wave' | 'fury';

export interface BossHit {
  at: number;
  damage: number;
  kind: 'weapon' | 'wave';
}

export interface BossAttack {
  weight: number;
  hits: readonly BossHit[];
}

export const BOSS = { name: 'Le Veilleur', maxHp: 1400, speed: BOSS_SPEED };

const weapon = (at: number, damage: number): BossHit => ({ at, damage, kind: 'weapon' });
const wave = (at: number, damage: number): BossHit => ({ at, damage, kind: 'wave' });

/** `chain` disparaît sous 50 % de vie, remplacé par `fury`. */
export const BOSS_ATTACKS: Record<BossAttackId, BossAttack> = {
  slash: { weight: 4, hits: [weapon(900, 50)] },
  chain: { weight: 4, hits: [weapon(800, 30), weapon(1300, 30), weapon(2200, 30)] },
  wave: { weight: 3, hits: [wave(1200, 45)] },
  fury: {
    weight: 4,
    hits: [weapon(700, 30), weapon(1150, 30), weapon(2000, 30), weapon(2450, 30), weapon(3250, 30), wave(4350, 35)],
  },
};
