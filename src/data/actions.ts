/** Temps des actions des héros, en ms de jeu : moment de l'effet, puis fin du tour. */
export const ACTION_MS = {
  attack: { impact: 600, end: 1300 },
  skill: { impact: 900, end: 1900 },
  heal: { impact: 600, end: 1200 },
  revive: { impact: 900, end: 1600 },
  guard: { impact: 400, end: 900 },
  counter: { impact: 500, end: 1200 },
} as const;

/** Souffle entre le dernier coup du boss et le tour suivant. */
export const BOSS_RECOVERY_MS = 700;
export const ENRAGE_MS = 3000;
