import { expect, test } from 'vitest';
import { createRng } from '../src/core/rng';
import { createTimeline } from '../src/core/timeline';
import type { ActorId } from '../src/core/types';
import { SPEEDS } from '../src/data/heroes';

const all = () => true;

test('un héros ouvre le combat, puis le boss', () => {
  expect(createTimeline(SPEEDS).preview(6, all)).toEqual(['duelist', 'boss', 'mage', 'colossus', 'boss', 'duelist']);
});

test('le bélier retarde le boss derrière la mage', () => {
  const t = createTimeline(SPEEDS);
  t.delay('boss', 1 / 3);
  expect(t.preview(4, all)).toEqual(['duelist', 'mage', 'boss', 'colossus']);
});

test('un héros à terre est sauté', () => {
  const standing = (a: ActorId) => a !== 'duelist';
  expect(createTimeline(SPEEDS).preview(3, standing)).toEqual(['boss', 'mage', 'colossus']);
});

test('preview ne consomme aucun tour', () => {
  const t = createTimeline(SPEEDS);
  t.preview(6, all);
  expect(t.next(all)).toBe('duelist');
});

test('next suit exactement la prévision', () => {
  const t = createTimeline(SPEEDS);
  const forecast = t.preview(12, all);
  expect(Array.from({ length: 12 }, () => t.next(all))).toEqual(forecast);
});

test('une vitesse plus haute rapproche les tours suivants du boss', () => {
  const count = (boost: number) => {
    const t = createTimeline(SPEEDS);
    t.setSpeed('boss', SPEEDS.boss * boost);
    return Array.from({ length: 60 }, () => t.next(all)).filter(a => a === 'boss').length;
  };
  expect(count(1.5)).toBeGreaterThan(count(1));
});

test('un héros relevé repart d’un intervalle entier', () => {
  const t = createTimeline(SPEEDS);
  const standing = (a: ActorId) => a !== 'duelist';
  for (let i = 0; i < 5; i++) t.next(standing);
  t.reset('duelist');
  expect(t.preview(1, all)[0]).not.toBe('duelist');
  expect(t.preview(4, all)).toContain('duelist');
});

test('même graine, même tirage', () => {
  const a = createRng(7);
  const b = createRng(7);
  expect([a.next(), a.next(), a.next()]).toEqual([b.next(), b.next(), b.next()]);
});

test('pick respecte les poids nuls', () => {
  const rng = createRng(3);
  const picks = Array.from({ length: 200 }, () => rng.pick(['a', 'b', 'c'], [1, 0, 3]));
  expect(picks).not.toContain('b');
  expect(picks.filter(p => p === 'c').length).toBeGreaterThan(picks.filter(p => p === 'a').length);
});
