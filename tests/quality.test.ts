import { expect, test } from 'vitest';
import { createQuality, nextScale } from '../src/scene/quality';

test.each([
  [1, 45, 2000, 1.25],
  [1.25, 45, 2000, 1.5],
  [2, 30, 2000, 2],
  [1, 45, 500, 1],
  [1.25, 60, 10000, 1],
  [1.25, 60, 4000, 1.25],
  [1, 60, 20000, 1],
  [1.25, 54, 20000, 1.25],
])('échelle %f à %i images/s depuis %i ms → %f', (scale, fps, ms, expected) => {
  expect(nextScale(scale, fps, ms)).toBe(expected);
});
test('une saccade isolée ne change rien', () => {
  const q = createQuality();
  let t = 0;
  for (let i = 0; i < 300; i++) q.frame((t += i === 100 ? 180 : 16.7));
  expect(q.scale).toBe(1);
});
test('un jeu qui rame à 30 images/s baisse la résolution, puis se stabilise', () => {
  const q = createQuality();
  let t = 0;
  for (let i = 0; i < 400; i++) q.frame((t += 33));
  expect(q.scale).toBe(2);
});
test('après une longue absence, la mesure repart de zéro', () => {
  const q = createQuality();
  let t = 0;
  for (let i = 0; i < 100; i++) q.frame((t += 16.7));
  q.frame((t += 60000));
  for (let i = 0; i < 100; i++) q.frame((t += 16.7));
  expect(q.scale).toBe(1);
});
