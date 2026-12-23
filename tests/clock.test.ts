import { expect, test } from 'vitest';
import { createClock } from '../src/input/clock';

test('le temps de jeu suit le temps réel', () => {
  const c = createClock();
  c.tick(1000);
  expect(c.tick(1016)).toBe(16);
  expect(c.now).toBe(16);
});
test('le premier appel ne compte pas le temps de chargement', () => {
  expect(createClock().tick(5000)).toBe(0);
});
test('un trou de 5 s ne compte que 100 ms', () => {
  const c = createClock();
  c.tick(0);
  expect(c.tick(5000)).toBe(100);
});
test('au ralenti 0,5, 100 ms réelles font 50 ms de jeu', () => {
  const c = createClock();
  c.tick(0);
  c.setScale(0.5);
  expect(c.tick(100)).toBe(50);
});
test('un appui entre deux images est daté au bon moment', () => {
  const c = createClock();
  c.tick(0);
  c.tick(20);
  c.setScale(0.5);
  expect(c.toGame(32)).toBe(26);
});
test('un appui plus vieux que la dernière image ne remonte pas le temps au-delà de celle-ci', () => {
  const c = createClock();
  c.tick(0);
  c.tick(20);
  expect(c.toGame(5)).toBe(20);
});
test('en pause le temps s’arrête, puis reprend sans saut', () => {
  const c = createClock();
  c.tick(0);
  c.tick(50);
  c.pause();
  expect(c.tick(1050)).toBe(0);
  expect(c.toGame(1100)).toBe(50);
  c.resume(9000);
  expect(c.tick(9016)).toBe(16);
  expect(c.now).toBe(66);
});
