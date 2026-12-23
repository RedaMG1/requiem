export type HeroId = 'duelist' | 'colossus' | 'mage';
export type ActorId = HeroId | 'boss';
export type DefenseKind = 'parry' | 'dodge' | 'jump';

export const HERO_IDS: readonly HeroId[] = ['duelist', 'colossus', 'mage'];
