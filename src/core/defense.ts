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
  /** Vrai pour une esquive qui aurait aussi réussi en parade. */
  parryable: boolean;
  miss: 'early' | 'wrong' | 'none' | null;
}

export interface Defense {
  queue(hit: IncomingHit): void;
  press(kind: DefenseKind, at: number): PressResult;
  /** Rend les coups tombés : dès l'impact si une défense est armée, sinon une fois la tolérance écoulée. */
  resolve(now: number): HitResult[];
  clear(): void;
}

const OUTCOME = { parry: 'parried', dodge: 'dodged', jump: 'jumped' } as const;

export function createDefense(): Defense {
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
      return { id: hit.id, outcome: 'hit', offsetMs: null, parryable: false, miss: lastMiss ?? 'none' };
    }
    const offsetMs = armed.at - hit.impactAt;
    return {
      id: hit.id,
      outcome: OUTCOME[armed.kind],
      offsetMs,
      parryable: armed.kind === 'dodge' && hit.accepts.includes('parry') && -offsetMs <= tuning.window.parry,
      miss: null,
    };
  };

  return {
    queue(hit) {
      pending.push(hit);
      pending.sort((a, b) => a.impactAt - b.impactAt);
    },
    press(kind, at) {
      if (armed || at < lockedUntil) return 'locked';
      const hit = pending[0];
      const justHit = at - lastHitTakenAt <= tuning.lateNotice;
      if (!hit) return justHit ? 'late' : 'idle';
      const tooEarly = hit.impactAt - at > tuning.window[kind];
      if (tooEarly && justHit) {
        lockedUntil = at + tuning.lock[kind];
        return 'late';
      }
      if (!hit.accepts.includes(kind)) return reject(kind, at, 'wrong');
      if (tooEarly) return reject(kind, at, 'early');
      armed = { kind, at };
      return 'armed';
    },
    resolve(now) {
      const done: HitResult[] = [];
      const isOver = (hit: IncomingHit) => (armed ? now >= hit.impactAt : now > hit.impactAt + tuning.lateGrace);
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
