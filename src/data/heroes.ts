import type { ActorId, HeroId } from '../core/types';

export interface HeroData {
  name: string;
  maxHp: number;
  speed: number;
  attackDamage: number;
  attackName: string;
  skillName: string;
  skillCost: number;
  ultimateName: string;
}

/** Qui tient la première place : la Duelliste du premier combat, ou le frère, dans l'aventure. Les mêmes chiffres pour les deux. */
export type Lead = 'duelist' | 'brother';
/** Reda ne lui a pas donné de nom. Le jour où il en a un, il se change ici, pour les dialogues comme pour les combats. */
export const BROTHER = 'Le frère';

export const HEROES: Record<HeroId, HeroData> = {
  duelist: { name: 'Duelliste', maxHp: 100, speed: 12, attackDamage: 40, attackName: 'Taille', skillName: 'Estocade', skillCost: 3, ultimateName: 'Danse des lames' },
  colossus: { name: 'Colosse', maxHp: 160, speed: 7, attackDamage: 50, attackName: 'Hache', skillName: 'Coup de bélier', skillCost: 3, ultimateName: 'Séisme' },
  mage: { name: 'Mage', maxHp: 80, speed: 9, attackDamage: 25, attackName: 'Marque', skillName: 'Éclat', skillCost: 3, ultimateName: 'Requiem' },
};

export const heroName = (id: HeroId, lead: Lead): string => (id === 'duelist' && lead === 'brother' ? BROTHER : HEROES[id].name);

export const BOSS_SPEED = 16;

export const SPEEDS: Record<ActorId, number> = {
  duelist: HEROES.duelist.speed,
  colossus: HEROES.colossus.speed,
  mage: HEROES.mage.speed,
  boss: BOSS_SPEED,
};
