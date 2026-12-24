import { expect, test } from 'vitest';
import { createFeedback } from '../src/ui/feedback';
import type { CombatEvent } from '../src/core/combat';
import type { HitResult } from '../src/core/defense';

const hit = (result: Partial<HitResult>, hero: 'mage' | 'duelist' = 'mage', damage = 0): CombatEvent => ({
  type: 'hitResolved', hero, damage,
  result: { id: 1, outcome: 'hit', offsetMs: null, perfect: false, miss: null, ...result },
});
const words = (...events: CombatEvent[]) => {
  const feedback = createFeedback();
  events.forEach(e => feedback.push(e, 0));
  return feedback.list(0).filter(f => f.kind === 'word').map(f => f.text);
};

test.each([
  [{ outcome: 'parried' }, 'Parade'],
  [{ outcome: 'parried', perfect: true }, 'Parade parfaite'],
  [{ outcome: 'dodged' }, 'Esquive'],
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
  expect(words(hit({ miss: 'none' }), { type: 'press', heroes: ['mage'], kind: 'parry', result: 'late', offsetMs: 90 })).toEqual(['Trop tard']);
});
test('une onde sur trois héros ne donne qu’un mot', () => {
  expect(words(hit({ outcome: 'jumped' }, 'mage'), hit({ outcome: 'jumped' }, 'duelist'))).toEqual(['Saut']);
});
test('les dégâts s’affichent sur celui qui les prend', () => {
  const feedback = createFeedback();
  feedback.push(hit({ miss: 'none' }, 'mage', 30), 0);
  feedback.push({ type: 'bossDamaged', amount: 40, by: 'duelist', counter: false, timed: false, last: true }, 0);
  expect(feedback.list(0).map(f => [f.on, f.text])).toEqual([['mage', '30'], ['boss', '40']]);
});
test('un message disparaît après un moment', () => {
  const feedback = createFeedback();
  feedback.push(hit({ outcome: 'parried' }), 0);
  expect(feedback.list(500)).toHaveLength(1);
  expect(feedback.list(2000)).toHaveLength(0);
});

test('un nouveau mot remplace l’ancien, les chiffres restent', () => {
  const feedback = createFeedback();
  feedback.push(hit({ miss: 'none' }, 'mage', 30), 0);
  feedback.push({ ...hit({ id: 2, outcome: 'parried' }) }, 100);
  feedback.push({ ...hit({ id: 3, outcome: 'dodged' }) }, 200);
  expect(feedback.list(200).map(f => f.text)).toEqual(['30', 'Esquive']);
});
test('frappe juste : le mot et un chiffre qui ressort', () => {
  const feedback = createFeedback();
  feedback.push({ type: 'bossDamaged', amount: 52, by: 'duelist', counter: false, timed: true, last: true }, 0);
  expect(feedback.list(0).map(f => [f.text, f.tone])).toEqual([['Frappe juste', 'perfect'], ['52', 'perfect']]);
});
test('frappe manquée : Trop tôt', () => {
  expect(words({ type: 'strike', hero: 'duelist', result: 'early' })).toEqual(['Trop tôt']);
  expect(words({ type: 'strike', hero: 'duelist', result: 'armed' })).toEqual([]);
});
test('PA volés, soins et rupture se voient', () => {
  const feedback = createFeedback();
  feedback.push({ type: 'drained', hero: 'mage', amount: 2 }, 0);
  feedback.push({ type: 'healed', hero: 'duelist', amount: 30 }, 0);
  feedback.push({ type: 'healed', hero: 'colossus', amount: 0 }, 0);
  feedback.push({ type: 'broken', endMs: 1000 }, 0);
  expect(feedback.list(0).map(f => [f.on, f.kind, f.text])).toEqual([
    ['mage', 'drain', '−2 PA'], ['duelist', 'heal', '+30'], ['boss', 'word', 'Brisé'],
  ]);
});

test('contre-attaque : le mot vient avec le premier coup, sans effacer « Parade »', () => {
  const words = (perfect: boolean) => {
    const feedback = createFeedback();
    feedback.push({ type: 'counter', heroes: ['duelist'], perfect, impactsMs: [430, 690], by: ['duelist', 'duelist'], endMs: 1450 }, 0);
    expect(feedback.list(0)).toEqual([]);
    for (const last of [false, true]) feedback.push({ type: 'bossDamaged', amount: 30, by: 'duelist', counter: true, timed: false, last }, last ? 690 : 430);
    return feedback.list(700).filter(f => f.kind === 'word').map(f => [f.text, f.tone, f.at]);
  };
  expect(words(false)).toEqual([['Contre', 'good', 430]]);
  expect(words(true)).toEqual([['Contre parfait', 'perfect', 430]]);
});
