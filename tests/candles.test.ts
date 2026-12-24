import { describe, expect, test } from 'vitest';
import { candlesLit, CROWN_SNUFF_MS, crownLife } from '../src/scene/candles';

test.each([[340, 100], [170, 50], [1, 1], [0, 0], [339, 99]])('%i PV sur 340 → %i bougies', (hp, lit) => {
  expect(candlesLit(hp, 340)).toBe(lit);
});

describe('la couronne du boss s’éteint avec lui', () => {
  const at = (ms: number) => Array.from({ length: 11 }, (_, i) => crownLife(i, 11, ms));
  test('toutes allumées au coup fatal, toutes éteintes à la fin', () => {
    expect(at(0)).toEqual(Array(11).fill(1));
    expect(at(CROWN_SNUFF_MS)).toEqual(Array(11).fill(0));
    expect(at(Infinity)).toEqual(Array(11).fill(0));
  });
  test('une à une, d’un bord à l’autre', () => {
    const halfway = at(CROWN_SNUFF_MS / 2);
    expect(halfway[0]).toBe(0);
    expect(halfway[10]).toBe(1);
    for (let i = 1; i < 11; i++) expect(halfway[i]!).toBeGreaterThanOrEqual(halfway[i - 1]!);
  });
});
