import type { Difficulty } from '../data/difficulty';
import { tuning } from '../data/tuning';
import type { DefenseKind } from './types';

export type PressResult = 'armed' | 'early' | 'late' | 'wrong' | 'locked' | 'idle';

export interface IncomingHit {
  id: number;
  impactAt: number;
  accepts: readonly DefenseKind[];
}

export interface HitResult {
  id: number;
  outcome: 'parried' | 'dodged' | 'jumped' | 'hit';
  /** Écart entre l'appui et l'impact. Négatif : en avance. */
  offsetMs: number | null;
  /** Parade tout près de l'impact : elle rapporte davantage. */
  perfect: boolean;
  /** Vrai pour une esquive qui aurait aussi réussi en parade. */
  parryable: boolean;
  miss: 'early' | 'wrong' | 'none' | null;
}

/** Prochain coup attendu, et si une défense est déjà prête à le recevoir. */
export type NextHit = IncomingHit & { armed: boolean; lockedUntil: number };

export interface Defense {
  readonly next: NextHit | null;
  /** Impact du dernier coup encaissé. */
  readonly lastTakenAt: number;
  queue(hit: IncomingHit): void;
  press(kind: DefenseKind, at: number): PressResult;
  /** Rend les coups tombés : dès l'impact si une défense est armée, sinon une fois la tolérance écoulée. */
  resolve(now: number): HitResult[];
  clear(): void;
}

const OUTCOME = { parry: 'parried', dodge: 'dodged', jump: 'jumped' } as const;

export function createDefense(rules: () => Pick<Difficulty, 'window' | 'lateGrace'>): Defense {
  let pending: IncomingHit[] = [];
  let armed: { kind: DefenseKind; at: number } | null = null;
  let lockedUntil = -Infinity;
  let lastMiss: 'early' | 'wrong' | null = null;
  let lastHitTakenAt = -Infinity;

  const reject = (kind: DefenseKind, at: number, reason: 'early' | 'wrong') => {
    lockedUntil = at + tuning.lock[kind];
    lastMiss = reason;
    return reason;
  };

  const settle = (hit: IncomingHit): HitResult => {
    if (!armed) {
      lastHitTakenAt = hit.impactAt;
      return { id: hit.id, outcome: 'hit', offsetMs: null, perfect: false, parryable: false, miss: lastMiss ?? 'none' };
    }
    const offsetMs = armed.at - hit.impactAt;
    return {
      id: hit.id,
      outcome: OUTCOME[armed.kind],
      offsetMs,
      perfect: armed.kind === 'parry' && Math.abs(offsetMs) <= tuning.perfectMs,
      parryable: armed.kind === 'dodge' && hit.accepts.includes('parry') && -offsetMs <= rules().window.parry,
      miss: null,
    };
  };

  return {
    get next() {
      return pending[0] ? { ...pending[0], armed: armed !== null, lockedUntil } : null;
    },
    get lastTakenAt() {
      return lastHitTakenAt;
    },
    queue(hit) {
      pending.push(hit);
      pending.sort((a, b) => a.impactAt - b.impactAt);
    },
    press(kind, at) {
      if (armed || at < lockedUntil) return 'locked';
      const hit = pending[0];
      const justHit = at - lastHitTakenAt <= tuning.lateNotice;
      if (!hit) return justHit ? 'late' : 'idle';
      // Une image lente peut nous donner l'appui avant d'avoir compté le coup : passé la tolérance, il est perdu.
      if (at > hit.impactAt + rules().lateGrace) return 'late';
      const tooEarly = hit.impactAt - at > rules().window[kind];
      // En retard sur le coup d'avant : on le dit, sans pénaliser la défense du suivant.
      if (tooEarly && justHit) return 'late';
      if (!hit.accepts.includes(kind)) return reject(kind, at, 'wrong');
      if (tooEarly) return reject(kind, at, 'early');
      armed = { kind, at };
      return 'armed';
    },
    resolve(now) {
      const done: HitResult[] = [];
      const isOver = (hit: IncomingHit) => (armed ? now >= hit.impactAt : now > hit.impactAt + rules().lateGrace);
      while (pending[0] && isOver(pending[0])) {
        done.push(settle(pending[0]));
        pending = pending.slice(1);
        armed = null;
        lastMiss = null;
      }
      return done;
    },
    clear() {
      pending = [];
      armed = null;
      lastMiss = null;
    },
  };
}
