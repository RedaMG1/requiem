import type { DefenseKind } from '../core/types';

export const DIFFICULTY_IDS = ['story', 'normal', 'master'] as const;
export type DifficultyId = (typeof DIFFICULTY_IDS)[number];

/** Ce qui change d'un niveau à l'autre : le temps laissé pour se défendre, jamais les coups du boss. */
export interface Difficulty {
  name: string;
  detail: string;
  /** Avance maximale de l'appui sur l'impact, en ms de jeu. */
  window: Record<DefenseKind, number>;
  /** Retard toléré après l'impact, en ms de jeu. */
  lateGrace: number;
  /** Vitesse du temps juste avant un impact. 1 : pas de ralenti. */
  focus: number;
  /** Cercle qui se referme sur le héros visé. */
  ring: boolean;
  /** Multiplie les dégâts reçus. */
  damage: number;
}

/** Objet volontairement modifiable : le panneau de test écrit dedans en direct. */
export const DIFFICULTIES: Record<DifficultyId, Difficulty> = {
  story: {
    name: 'Histoire', detail: 'Le temps ralentit beaucoup avant chaque coup. Tu prends moins de dégâts.',
    window: { parry: 220, dodge: 320, jump: 360 }, lateGrace: 80, focus: 0.35, ring: true, damage: 0.7,
  },
  normal: {
    name: 'Normal', detail: 'Le temps ralentit avant chaque coup, et un cercle montre le bon moment.',
    window: { parry: 170, dodge: 290, jump: 330 }, lateGrace: 60, focus: 0.5, ring: true, damage: 1,
  },
  master: {
    name: 'Maître', detail: 'Ni ralenti ni cercle. Il faut lire les gestes du boss.',
    window: { parry: 130, dodge: 260, jump: 300 }, lateGrace: 40, focus: 1, ring: false, damage: 1,
  },
};

const FACTORY = structuredClone(DIFFICULTIES);
/** Vrai si le panneau d’essai n’a rien changé à ce niveau. */
export const isFactory = (id: DifficultyId) => JSON.stringify(DIFFICULTIES[id]) === JSON.stringify(FACTORY[id]);
export const resetDifficulty = (id: DifficultyId) => Object.assign(DIFFICULTIES[id], structuredClone(FACTORY[id]));
