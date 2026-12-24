import { expect, test } from 'vitest';
import { frameFov } from '../src/scene/camera';

const halfWidth = (fov: number, aspect: number) => Math.tan(frameFov(fov, aspect) / 2) * aspect;

test('écran large : le cadrage prévu', () => {
  for (const aspect of [1.5, 16 / 9, 2.2]) expect(frameFov(0.9, aspect)).toBe(0.9);
});
test('plus l’écran est étroit, plus le cadre s’ouvre', () => {
  const [square, tall] = [frameFov(0.9, 1), frameFov(0.9, 0.46)];
  expect(square).toBeGreaterThan(0.9);
  expect(tall).toBeGreaterThan(square);
});
test('téléphone tenu droit : le héros visé reste dans l’image', () => {
  // Il est à 0,42 de la demi-hauteur d'écran sur le côté, au pire des cadrages d'attaque.
  expect(halfWidth(0.88, 0.46)).toBeGreaterThan(Math.tan(0.44) * 0.72);
});
test('jamais plus de 100° : au-delà, tout se déforme', () => {
  expect(frameFov(1.02, 0.4)).toBeLessThanOrEqual((100 * Math.PI) / 180);
});
