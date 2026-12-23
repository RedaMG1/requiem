import { expect, test } from 'vitest';
import { candlesLit } from '../src/scene/candles';

test.each([[340, 100], [170, 50], [1, 1], [0, 0], [339, 99]])('%i PV sur 340 → %i bougies', (hp, lit) => {
  expect(candlesLit(hp, 340)).toBe(lit);
});
