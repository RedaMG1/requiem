import type { HeroId } from '../core/types';

export interface ActionTiming {
  /** Moments où l'action fait effet, en ms de jeu. */
  impacts: readonly number[];
  /** Fin du tour. */
  end: number;
}

const ACTIONS = {
  attack: { impacts: [600], end: 1300 },
  skill: { impacts: [900], end: 1900 },
  heal: { impacts: [600], end: 1200 },
  revive: { impacts: [900], end: 1600 },
  guard: { impacts: [400], end: 900 },
} as const satisfies Record<string, ActionTiming>;

const ULTIMATES: Record<HeroId, ActionTiming> = {
  duelist: { impacts: [900, 1300, 1700, 2350], end: 3300 },
  colossus: { impacts: [1500], end: 2700 },
  mage: { impacts: [1900], end: 3100 },
};

export const actionTiming = (hero: HeroId, action: keyof typeof ACTIONS | 'ultimate'): ActionTiming =>
  action === 'ultimate' ? ULTIMATES[hero] : ACTIONS[action];

/** Contre-attaque offerte par un enchaînement entièrement paré. */
export const COUNTER_MS = { impact: 500, end: 1200 } as const;

/** Souffle entre le dernier coup du boss et le tour suivant. */
export const BOSS_RECOVERY_MS = 700;
export const ENRAGE_MS = 3000;
/** Le boss s'effondre, brisé. */
export const BREAK_MS = 1900;
/** Souffle entre deux attaques à l'entraînement. */
export const DRILL_PAUSE_MS = 500;
/** Il se relève avant de frapper. */
export const RECOVER_MS = 900;
