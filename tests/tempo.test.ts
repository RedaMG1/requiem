import { expect, test } from 'vitest';
import { createClock } from '../src/input/clock';
import { createTempo } from '../src/scene/tempo';

function setup(base = 1) {
  const clock = createClock();
  const tempo = createTempo(clock, base);
  tempo.update(0);
  return { clock, tempo };
}

test('l’arrêt sur image dure 80 ms réelles, puis le temps repart', () => {
  const { clock, tempo } = setup();
  tempo.hitStop(80);
  tempo.update(10);
  expect(clock.scale).toBeLessThan(0.1);
  tempo.update(79);
  expect(clock.scale).toBeLessThan(0.1);
  tempo.update(91);
  expect(clock.scale).toBe(1);
});
test('le ralenti revient en douceur à la vitesse normale', () => {
  const { clock, tempo } = setup();
  tempo.slowMo(0.35, 600);
  tempo.update(300);
  expect(clock.scale).toBeCloseTo(0.35);
  tempo.update(700);
  expect(clock.scale).toBeGreaterThan(0.35);
  expect(clock.scale).toBeLessThan(1);
  tempo.update(1000);
  expect(clock.scale).toBe(1);
});
test('un arrêt pendant un ralenti rend la main au ralenti', () => {
  const { clock, tempo } = setup();
  tempo.slowMo(0.35, 600);
  tempo.update(100);
  tempo.hitStop(80);
  tempo.update(110);
  expect(clock.scale).toBeLessThan(0.1);
  tempo.update(200);
  expect(clock.scale).toBeCloseTo(0.35);
});
test('la vitesse de base des essais est respectée', () => {
  const { clock, tempo } = setup(4);
  tempo.slowMo(0.5, 100);
  tempo.update(50);
  expect(clock.scale).toBeCloseTo(2);
});
test('reset oublie les effets en cours', () => {
  const { clock, tempo } = setup();
  tempo.slowMo(0.2, 5000);
  tempo.reset();
  tempo.update(10);
  expect(clock.scale).toBe(1);
});

test('la concentration ralentit en douceur, puis relâche plus vite qu’un ralenti', () => {
  const { clock, tempo } = setup();
  tempo.focus(0.5);
  tempo.update(16);
  expect(clock.scale).toBeLessThan(1);
  expect(clock.scale).toBeGreaterThan(0.5);
  tempo.update(100);
  expect(clock.scale).toBeCloseTo(0.5);
  tempo.focus(1);
  tempo.update(200);
  expect(clock.scale).toBeCloseTo(1);
});
test('concentration et arrêt sur image : l’arrêt gagne', () => {
  const { clock, tempo } = setup();
  tempo.focus(0.5);
  tempo.update(100);
  tempo.hitStop(80);
  tempo.update(110);
  expect(clock.scale).toBeLessThan(0.1);
});
test('concentration pendant un ralenti : on garde le plus lent des deux, sans les cumuler', () => {
  const { clock, tempo } = setup();
  tempo.focus(0.5);
  tempo.slowMo(0.35, 600);
  tempo.update(100);
  expect(clock.scale).toBeCloseTo(0.35);
});
