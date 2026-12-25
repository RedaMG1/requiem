import { createDefense, type HitResult, type PressResult } from '../core/defense';
import type { DefenseKind } from '../core/types';
import type { Difficulty } from '../data/difficulty';
import { focusAt, ringAt, type Ring } from '../scene/focus';
import type { Move } from '../scene/choreography';

/** Un coup à défendre, sans camp ni points : le même jeu qu'en combat, réduit à lui-même. */
export interface Blow {
  /** Son geste. Sans objet si l'assaut entier n'en fait qu'un. */
  move?: Move;
  /** Moment du choc, en ms depuis le début de l'assaut. */
  at: number;
  accepts: readonly DefenseKind[];
  /** L'onde part quand l'arme touche le sol, ce temps avant le choc. */
  travel?: number;
}

export type Rules = Pick<Difficulty, 'window' | 'lateGrace' | 'focus' | 'ring'>;

/** Un assaut en cours : ce que le joueur doit parer, où en est le cercle, et ce qui a été réussi. */
export interface Exchange {
  /** Heure de départ, en temps du jeu. */
  readonly startedAt: number;
  readonly blows: readonly Blow[];
  readonly results: readonly HitResult[];
  /** Tous les coups sont tombés. */
  readonly over: boolean;
  press(kind: DefenseKind, at: number): PressResult;
  /** Coups tombés depuis le dernier appel. */
  resolve(now: number): HitResult[];
  ring(now: number): Ring | null;
  /** Vitesse du temps voulue à cet instant. */
  focus(now: number): number;
  /** La défense est prête pour le prochain coup. */
  readonly armed: boolean;
}

export function createExchange(blows: readonly Blow[], startedAt: number, rules: () => Rules): Exchange {
  const defense = createDefense(rules);
  blows.forEach((blow, id) => defense.queue({ id, impactAt: startedAt + blow.at, accepts: blow.accepts }));
  const results: HitResult[] = [];
  const cue = () => {
    const { next } = defense;
    if (!next) return null;
    const { window } = rules();
    const windows = Object.fromEntries(next.accepts.map(kind => [kind, window[kind]])) as Partial<Record<DefenseKind, number>>;
    return { side: 'defend' as const, id: next.id, on: [], impactAt: next.impactAt, windowMs: window[next.accepts[0]!], windows, accepts: next.accepts, armed: next.armed, lockedUntil: next.lockedUntil };
  };
  return {
    startedAt,
    blows,
    results,
    get over() {
      return results.length === blows.length;
    },
    get armed() {
      return defense.next?.armed ?? false;
    },
    press: (kind, at) => defense.press(kind, at),
    resolve(now) {
      const done = defense.resolve(now);
      results.push(...done);
      return done;
    },
    ring: now => (rules().ring ? ringAt(cue(), now) : null),
    focus: now => focusAt(cue(), now, rules().focus),
  };
}
