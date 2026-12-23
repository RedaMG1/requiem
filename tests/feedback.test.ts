import { expect, test } from 'vitest';
import { createFeedback } from '../src/ui/feedback';
import type { CombatEvent } from '../src/core/combat';
import type { HitResult } from '../src/core/defense';

const hit = (result: Partial<HitResult>, hero: 'mage' | 'duelist' = 'mage', damage = 0): CombatEvent => ({
  type: 'hitResolved', hero, damage,
  result: { id: 1, outcome: 'hit', offsetMs: null, parryable: false, miss: null, ...result },
});
const words = (...events: CombatEvent[]) => {
  const feedback = createFeedback();
  events.forEach(e => feedback.push(e, 0));
  return feedback.list(0).filter(f => f.kind === 'word').map(f => f.text);
};

test.each([
  [{ outcome: 'parried' }, 'Parade'],
  [{ outcome: 'dodged' }, 'Esquive'],
  [{ outcome: 'dodged', parryable: true }, 'Parable !'],
  [{ outcome: 'jumped' }, 'Saut'],
  [{ outcome: 'hit', miss: 'early' }, 'Trop tôt'],
  [{ outcome: 'hit', miss: 'wrong' }, 'Mauvaise défense'],
] as [Partial<HitResult>, string][])('%j → %s', (result, text) => {
  expect(words(hit(result))).toEqual([text]);
});
test('aucun appui : pas de mot, les dégâts suffisent', () => {
  expect(words(hit({ miss: 'none' }))).toEqual([]);
});
test('un appui tardif affiche Trop tard', () => {
  expect(words(hit({ miss: 'none' }), { type: 'press', hero: 'mage', kind: 'parry', result: 'late' })).toEqual(['Trop tard']);
});
test('une onde sur trois héros ne donne qu’un mot', () => {
  expect(words(hit({ outcome: 'jumped' }, 'mage'), hit({ outcome: 'jumped' }, 'duelist'))).toEqual(['Saut']);
});
test('les dégâts s’affichent sur celui qui les prend', () => {
  const feedback = createFeedback();
  feedback.push(hit({ miss: 'none' }, 'mage', 30), 0);
  feedback.push({ type: 'bossDamaged', amount: 40, by: 'duelist', counter: false }, 0);
  expect(feedback.list(0).map(f => [f.on, f.text])).toEqual([['mage', '30'], ['boss', '40']]);
});
test('un message disparaît après un moment', () => {
  const feedback = createFeedback();
  feedback.push(hit({ outcome: 'parried' }), 0);
  expect(feedback.list(500)).toHaveLength(1);
  expect(feedback.list(2000)).toHaveLength(0);
});
