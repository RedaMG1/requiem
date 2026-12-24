import { BOSS, type BossAttackId } from './boss';

/** Un adversaire. Tous partagent les mêmes gestes : chacun n'en connaît qu'une partie. */
export interface Foe {
  name: string;
  maxHp: number;
  /** Coups qu'il connaît, tant qu'il n'est pas en colère. */
  attacks: readonly BossAttackId[];
  /** Force de ses coups, comparée à celle du Veilleur. */
  might: number;
  /** Vrai s'il a une seconde moitié de combat, plus violente. */
  enrages: boolean;
  /** Ce qu'on lit quand il tombe. */
  farewell: string;
}

export const WATCHER: Foe = {
  name: BOSS.name, maxHp: BOSS.maxHp, attacks: ['slash', 'chain', 'wave', 'sweep', 'pierce'], might: 1, enrages: true,
  farewell: 'Le Veilleur a cessé de veiller.',
};

/** Les veilleurs errants de la carte, dans l'ordre de leurs rondes. Chacun apprend une chose : parer, lire une série, sauter. */
export const WANDERERS: readonly [Foe, Foe, Foe] = [
  { name: 'Veilleur de la ruelle', maxHp: 380, attacks: ['slash', 'sweep'], might: 0.6, enrages: false, farewell: 'La ruelle est à toi.' },
  { name: 'Veilleur du cloître', maxHp: 460, attacks: ['slash', 'chain', 'pierce'], might: 0.6, enrages: false, farewell: 'Le cloître se tait.' },
  { name: 'Veilleur des tombes', maxHp: 460, attacks: ['slash', 'wave', 'sweep'], might: 0.6, enrages: false, farewell: 'Les tombes retrouvent leur silence.' },
];
