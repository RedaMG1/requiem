import type { CombatEvent } from '../core/combat';
import type { HitResult } from '../core/defense';
import type { ActorId } from '../core/types';

export interface Feedback {
  id: number;
  kind: 'word' | 'damage' | 'heal';
  tone: 'good' | 'bad' | 'info';
  text: string;
  on: ActorId;
  at: number;
}

export interface FeedbackQueue {
  push(event: CombatEvent, nowMs: number): void;
  list(nowMs: number): Feedback[];
}

const LIFETIME_MS = 1100;

function wordFor(result: HitResult): Pick<Feedback, 'text' | 'tone'> | null {
  switch (result.outcome) {
    case 'parried':
      return { text: 'Parade', tone: 'good' };
    case 'dodged':
      return result.parryable ? { text: 'Parable !', tone: 'info' } : { text: 'Esquive', tone: 'info' };
    case 'jumped':
      return { text: 'Saut', tone: 'good' };
    case 'hit':
      if (result.miss === 'early') return { text: 'Trop tôt', tone: 'bad' };
      if (result.miss === 'wrong') return { text: 'Mauvaise défense', tone: 'bad' };
      return null;
  }
}

/** Mots de défense et chiffres de dégâts affichés pendant le combat. */
export function createFeedback(): FeedbackQueue {
  let items: Feedback[] = [];
  let nextId = 0;
  /** Une onde touche trois héros, mais ne mérite qu'un mot. */
  let lastHitId = -1;

  const add = (item: Omit<Feedback, 'id'>) => {
    items.push({ ...item, id: nextId });
    nextId += 1;
  };

  return {
    push(event, at) {
      if (event.type === 'press' && event.result === 'late') {
        add({ kind: 'word', tone: 'bad', text: 'Trop tard', on: event.hero, at });
      }
      if (event.type === 'hitResolved') {
        const word = event.result.id === lastHitId ? null : wordFor(event.result);
        lastHitId = event.result.id;
        if (word) add({ kind: 'word', ...word, on: event.hero, at });
        if (event.damage > 0) add({ kind: 'damage', tone: 'bad', text: String(event.damage), on: event.hero, at });
      }
      if (event.type === 'bossDamaged') {
        add({ kind: 'damage', tone: 'good', text: String(event.amount), on: 'boss', at });
      }
    },
    list(now) {
      items = items.filter(item => now - item.at < LIFETIME_MS);
      return items;
    },
  };
}
