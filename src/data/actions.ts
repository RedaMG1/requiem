import type { HeroId } from '../core/types';

export interface ActionTiming {
  /** Moments où l'action fait effet, en ms de jeu. */
  impacts: readonly number[];
  /** Part des dégâts de chaque impact. */
  shares: readonly number[];
  /** Impacts entourés d'un cercle : une frappe juste y est possible. */
  rings: readonly number[];
  /** Fin du tour. */
  end: number;
}

export type StrikeType = 'attack' | 'skill' | 'ultimate';
export type SupportType = 'heal' | 'revive' | 'guard';

const strike = (impacts: number[], shares: number[], rings: number[], end: number): ActionTiming => ({ impacts, shares, rings, end });
const support = (impact: number, end: number): ActionTiming => ({ impacts: [impact], shares: [1], rings: [], end });

const SUPPORTS: Record<SupportType, ActionTiming> = {
  heal: support(600, 1200),
  revive: support(900, 1600),
  guard: support(400, 900),
};

const STRIKES: Record<HeroId, Record<StrikeType, ActionTiming>> = {
  duelist: {
    attack: strike([560, 800, 1240], [0.25, 0.25, 0.5], [2], 2050),
    skill: strike([1020, 1440], [0.7, 0.3], [0], 2250),
    ultimate: strike([900, 1300, 1700, 2350], [0.25, 0.25, 0.25, 0.25], [0, 1, 2, 3], 3300),
  },
  colossus: {
    attack: strike([780, 1330], [0.4, 0.6], [1], 2200),
    skill: strike([960, 1420], [0.6, 0.4], [0], 2300),
    ultimate: strike([1500], [1], [0], 2700),
  },
  mage: {
    attack: strike([860], [1], [0], 1600),
    skill: strike([1150], [1], [0], 2000),
    ultimate: strike([1900], [1], [0], 3100),
  },
};

/** Écart entre deux marques qui éclatent. */
const MARK_MS = 170;

/** Éclat : les marques éclatent l'une après l'autre, et c'est la dernière qui porte le cercle. */
function burst(marks: number): ActionTiming {
  const [first] = STRIKES.mage.skill.impacts;
  const impacts = Array.from({ length: Math.max(1, marks) }, (_, i) => first! + i * MARK_MS);
  return strike(impacts, impacts.map(() => 1 / impacts.length), [impacts.length - 1], impacts.at(-1)! + 850);
}

export function actionTiming(hero: HeroId, action: StrikeType | SupportType, marks = 1): ActionTiming {
  if (action === 'heal' || action === 'revive' || action === 'guard') return SUPPORTS[action];
  return hero === 'mage' && action === 'skill' ? burst(marks) : STRIKES[hero][action];
}

export interface CounterTiming {
  impacts: readonly number[];
  shares: readonly number[];
  /** Qui porte chaque coup. */
  by: readonly HeroId[];
  end: number;
}

const COUNTERS: Record<HeroId, Omit<CounterTiming, 'by'>> = {
  duelist: { impacts: [430, 690], shares: [0.4, 0.6], end: 1450 },
  colossus: { impacts: [580], shares: [1], end: 1450 },
  mage: { impacts: [520], shares: [1], end: 1350 },
};
/** Contre à trois : la duelliste ouvre, le colosse conclut. */
const TOGETHER: readonly HeroId[] = ['duelist', 'mage', 'colossus'];
const TOGETHER_MS = { first: 480, gap: 260, end: 900 };

/** Contre-attaque d'un héros, ou de tous ceux que le coup visait. */
export function counterTiming(heroes: readonly HeroId[]): CounterTiming {
  if (heroes.length === 1) {
    const [hero] = heroes;
    const own = COUNTERS[hero!];
    return { ...own, by: own.impacts.map(() => hero!) };
  }
  const by = TOGETHER.filter(id => heroes.includes(id));
  const impacts = by.map((_, i) => TOGETHER_MS.first + i * TOGETHER_MS.gap);
  return { by, impacts, shares: by.map(() => 1 / by.length), end: impacts.at(-1)! + TOGETHER_MS.end };
}

/** Souffle entre le dernier coup du boss et le tour suivant. */
export const BOSS_RECOVERY_MS = 700;
export const ENRAGE_MS = 3000;
/** Le boss s'effondre, brisé. */
export const BREAK_MS = 1900;
/** Souffle entre deux attaques à l'entraînement. */
export const DRILL_PAUSE_MS = 500;
/** Il se relève avant de frapper. */
export const RECOVER_MS = 900;
