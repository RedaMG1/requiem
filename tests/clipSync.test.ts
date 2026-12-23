import { describe, expect, test } from 'vitest';
import { clipTimeAt, strikeAt, travelAt } from '../src/scene/clipSync';

describe('clipTimeAt : la lame touche à l’impact', () => {
  test.each([[0, 0], [650, 0.18], [900, 0.43], [1000, 0.53]])('à %i ms → %f s', (t, seconds) => {
    expect(clipTimeAt(t, 900, 0.43)).toBeCloseTo(seconds);
  });
  test('un coup retardé touche au même point du geste', () => {
    expect(clipTimeAt(2000, 2000, 0.83)).toBeCloseTo(0.83);
    expect(clipTimeAt(1000, 2000, 0.83)).toBeLessThan(0.58);
  });
  test('un coup très rapide n’a jamais de temps négatif', () => {
    expect(clipTimeAt(0, 200, 0.4)).toBeGreaterThanOrEqual(0);
    expect(clipTimeAt(200, 200, 0.4)).toBeCloseTo(0.4);
  });
  test('le geste n’avance jamais à reculons', () => {
    const times = Array.from({ length: 120 }, (_, i) => clipTimeAt(i * 10, 900, 0.27));
    expect(times.every((v, i) => i === 0 || v >= times[i - 1]!)).toBe(true);
  });
});

describe('strikeAt : quel coup de l’enchaînement joue maintenant', () => {
  const impacts = [800, 1300, 2200];
  test('le premier coup part au début', () => {
    expect(strikeAt(0, impacts)).toEqual({ index: 0, elapsed: 0, impact: 800 });
  });
  test('le geste finit un peu après son impact', () => {
    expect(strikeAt(900, impacts).index).toBe(0);
  });
  test('puis le suivant s’arme, et tombe à son propre impact', () => {
    const next = strikeAt(1300, impacts);
    expect(next.index).toBe(1);
    expect(next.elapsed).toBe(next.impact);
  });
  test('après le dernier coup, il reste sur le dernier geste', () => {
    expect(strikeAt(3000, impacts).index).toBe(2);
  });
});

describe('travelAt : aller, frapper, revenir', () => {
  test('part de sa place, est arrivé avant l’impact, et revient à la fin', () => {
    expect(travelAt(0, 600, 1300)).toBe(0);
    expect(travelAt(500, 600, 1300)).toBe(1);
    expect(travelAt(600, 600, 1300)).toBe(1);
    expect(travelAt(1300, 600, 1300)).toBe(0);
  });
});
