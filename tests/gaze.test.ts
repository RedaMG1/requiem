import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { expect, test } from 'vitest';
import { easeGaze, GAZE_MAX, gazeTo } from '../src/scene/gaze';

test('droit devant : la tête ne bouge pas', () => {
  expect(gazeTo(new Vector3(0, 0, 5))).toEqual({ yaw: 0, pitch: 0 });
});
test('sur le côté : elle tourne vers la cible', () => {
  expect(gazeTo(new Vector3(1, 0, 5)).yaw).toBeCloseTo(Math.atan2(1, 5));
  expect(gazeTo(new Vector3(-1, 0, 5)).yaw).toBeCloseTo(-Math.atan2(1, 5));
});
test('plus bas : elle se penche, plus haut : elle se lève', () => {
  expect(gazeTo(new Vector3(0, -1, 5)).pitch).toBeGreaterThan(0);
  expect(gazeTo(new Vector3(0, 1, 5)).pitch).toBeLessThan(0);
});
test('jamais plus loin que ce qu’un cou permet', () => {
  expect(gazeTo(new Vector3(9, 0, 1)).yaw).toBeCloseTo(GAZE_MAX.yaw);
  expect(GAZE_MAX.yaw).toBeCloseTo((32 * Math.PI) / 180);
  expect(gazeTo(new Vector3(0, -9, 1)).pitch).toBeCloseTo(GAZE_MAX.down);
  expect(gazeTo(new Vector3(0, 9, 1)).pitch).toBeCloseTo(-GAZE_MAX.up);
});
test('derrière lui : il regarde devant plutôt que de se tordre', () => {
  expect(gazeTo(new Vector3(0.5, 0, -3))).toEqual({ yaw: 0, pitch: 0 });
});
test('sans cible, il revient droit', () => {
  expect(gazeTo(null)).toEqual({ yaw: 0, pitch: 0 });
});
test('le regard se déplace en douceur, à la même vitesse quel que soit le rythme d’image', () => {
  let slow = 0, fast = 0;
  for (let i = 0; i < 6; i++) slow = easeGaze(slow, 1, 32);
  for (let i = 0; i < 24; i++) fast = easeGaze(fast, 1, 8);
  expect(slow).toBeCloseTo(fast, 6);
  expect(easeGaze(0, 1, 16)).toBeLessThan(0.15);
  expect(slow).toBeGreaterThan(0.6);
});
