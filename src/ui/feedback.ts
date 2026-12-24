import type { CombatEvent } from '../core/combat';
import type { HitResult } from '../core/defense';
import type { ActorId } from '../core/types';

export interface Feedback {
  id: number;
  kind: 'word' | 'damage' | 'heal' | 'drain';
  tone: 'perfect' | 'good' | 'bad' | 'info';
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
      return result.perfect ? { text: 'Parade parfaite', tone: 'perfect' } : { text: 'Parade', tone: 'good' };
    case 'dodged':
      return { text: 'Esquive', tone: 'info' };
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
  /** Mot de la contre-attaque en cours, montré avec son premier coup. */
  let counterWord: Pick<Feedback, 'text' | 'tone'> | null = null;

  const add = (item: Omit<Feedback, 'id'>) => {
    // Un seul mot à la fois : dans un enchaînement, le dernier compte.
    if (item.kind === 'word') items = items.filter(other => other.kind !== 'word');
    items.push({ ...item, id: nextId });
    nextId += 1;
  };

  return {
    push(event, at) {
      if (event.type === 'press' && event.result === 'late') {
        add({ kind: 'word', tone: 'bad', text: 'Trop tard', on: event.heroes[0]!, at });
      }
      if (event.type === 'strike' && event.result === 'early') add({ kind: 'word', tone: 'bad', text: 'Trop tôt', on: event.hero, at });
      if (event.type === 'hitResolved') {
        const word = event.result.id === lastHitId ? null : wordFor(event.result);
        lastHitId = event.result.id;
        if (word) add({ kind: 'word', ...word, on: event.hero, at });
        if (event.damage > 0) add({ kind: 'damage', tone: 'bad', text: String(event.damage), on: event.hero, at });
      }
      if (event.type === 'counter') counterWord = event.perfect ? { text: 'Contre parfait', tone: 'perfect' } : { text: 'Contre', tone: 'good' };
      if (event.type === 'bossDamaged') {
        if (event.counter && counterWord) add({ kind: 'word', ...counterWord, on: 'boss', at });
        counterWord = null;
        if (event.timed) add({ kind: 'word', tone: 'perfect', text: 'Frappe juste', on: 'boss', at });
        add({ kind: 'damage', tone: event.timed ? 'perfect' : 'good', text: String(event.amount), on: 'boss', at });
      }
      if (event.type === 'drained') add({ kind: 'drain', tone: 'bad', text: `−${event.amount} PA`, on: event.hero, at });
      if (event.type === 'healed' && event.amount > 0) add({ kind: 'heal', tone: 'good', text: `+${event.amount}`, on: event.hero, at });
      if (event.type === 'broken') add({ kind: 'word', tone: 'perfect', text: 'Brisé', on: 'boss', at });
    },
    list(now) {
      items = items.filter(item => now - item.at < LIFETIME_MS);
      return items;
    },
  };
}
