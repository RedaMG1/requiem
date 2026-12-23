import type { ActorId } from './types';

type Filter = (actor: ActorId) => boolean;

export interface Timeline {
  /** Donne l'acteur suivant et consomme son tour. */
  next(isActive: Filter): ActorId;
  /** Prévoit les tours à venir sans rien consommer. */
  preview(count: number, isActive: Filter): ActorId[];
  /** Repousse le prochain tour d'une fraction de l'intervalle de l'acteur. */
  delay(actor: ActorId, fraction: number): void;
  /** Vaut pour les intervalles suivants, pas pour celui en cours. */
  setSpeed(actor: ActorId, speed: number): void;
  /** Fait repartir l'acteur d'un intervalle entier, après un relèvement. */
  reset(actor: ActorId): void;
}

/** À égalité, l'ordre de cette liste décide. */
const PRIORITY: readonly ActorId[] = ['duelist', 'mage', 'colossus', 'boss'];
/** Le boss entre plus tard, pour qu'un héros ouvre toujours le combat. */
const BOSS_HEAD_START = 1.5;
const EPSILON = 1e-9;

export function createTimeline(initialSpeeds: Record<ActorId, number>): Timeline {
  const speeds = { ...initialSpeeds };
  const interval = (a: ActorId) => 100 / speeds[a];
  const nextAt = Object.fromEntries(
    PRIORITY.map(a => [a, interval(a) * (a === 'boss' ? BOSS_HEAD_START : 1)]),
  ) as Record<ActorId, number>;
  let now = 0;

  const step = (at: Record<ActorId, number>, isActive: Filter): ActorId => {
    if (!PRIORITY.some(isActive)) throw new Error('timeline : aucun acteur debout');
    for (;;) {
      const actor = PRIORITY.reduce((best, a) => (at[a] < at[best] - EPSILON ? a : best));
      const time = at[actor];
      at[actor] += interval(actor);
      if (isActive(actor)) {
        if (at === nextAt) now = time;
        return actor;
      }
    }
  };

  return {
    next: isActive => step(nextAt, isActive),
    preview(count, isActive) {
      const copy = { ...nextAt };
      return Array.from({ length: count }, () => step(copy, isActive));
    },
    delay(actor, fraction) {
      nextAt[actor] += interval(actor) * fraction;
    },
    setSpeed(actor, speed) {
      speeds[actor] = speed;
    },
    reset(actor) {
      nextAt[actor] = now + interval(actor);
    },
  };
}
