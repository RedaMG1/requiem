import { describe, expect, test } from 'vitest';
import { burstAt, clipTimeAt, coilAt, reboundAt, strikeAt, weightAt, weightOver } from '../src/scene/clipSync';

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
  test('la lame s’arme vite, puis reste suspendue avant de partir', () => {
    const [half, late] = [clipTimeAt(325, 900, 0.43), clipTimeAt(585, 900, 0.43)];
    expect(half).toBeGreaterThan(0.18 * 0.7);
    expect(0.18 - late).toBeLessThan(0.01);
  });
  test('après l’impact, le geste s’amortit au lieu de repartir pour un tour', () => {
    expect(clipTimeAt(950, 900, 0.75, 250, 0.3)).toBeGreaterThan(0.78);
    expect(clipTimeAt(5000, 900, 0.75, 250, 0.3)).toBeCloseTo(1.05);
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

test('reboundAt : la lame parée repart en arrière d’un coup, puis revient', () => {
  expect(reboundAt(-10)).toBe(0);
  expect(reboundAt(0)).toBe(0);
  expect(reboundAt(90)).toBe(1);
  expect(reboundAt(200)).toBeLessThan(0.8);
  expect(reboundAt(400)).toBe(0);
});

test('weightAt : tout le poids du corps est dans la lame à l’impact, puis il se redresse', () => {
  expect(weightAt(500, 900)).toBe(0);
  expect(weightAt(900, 900)).toBe(1);
  expect(weightAt(1000, 900)).toBe(1);
  expect(weightAt(1200, 900)).toBeLessThan(1);
  expect(weightAt(1700, 900)).toBe(0);
});

describe('weightOver : dans un enchaînement, le corps passe d’un coup à l’autre sans à-coup', () => {
  const impacts = [800, 1300, 2200];
  test('tout le poids à chaque impact', () => {
    for (const impact of impacts) expect(weightOver(impact, impacts, [1, 1, 1])).toBe(1);
  });
  test('l’inclinaison suit celle du coup en cours', () => {
    expect(weightOver(800, impacts, [0.2, 0.3, 0.4])).toBeCloseTo(0.2);
    expect(weightOver(2200, impacts, [0.2, 0.3, 0.4])).toBeCloseTo(0.4);
  });
  test('jamais de saut d’une image à l’autre', () => {
    let before = 0;
    for (let t = 0; t < 3200; t += 8) {
      const now = weightOver(t, impacts, [1, 0.7, 1]);
      expect(Math.abs(now - before)).toBeLessThan(0.06);
      before = now;
    }
  });
});

test('burstAt : un départ vif mais lisible, puis un retour plus lent', () => {
  expect(burstAt(0, 130, 480)).toBe(0);
  expect(burstAt(130, 130, 480)).toBe(1);
  expect(burstAt(480, 130, 480)).toBeCloseTo(0);
  // À 60 images par seconde, un bond de 1,5 m ne parcourt jamais plus d'un quart du trajet en une image.
  for (let t = 0; t < 480; t += 4) expect(Math.abs(burstAt(t + 16.7, 130, 480) - burstAt(t, 130, 480))).toBeLessThan(0.25);
});

describe('coilAt : le buste s’arme, se déroule et dépasse', () => {
  test('au repos bien avant et bien après', () => {
    expect(coilAt(-2000)).toBeCloseTo(0);
    expect(coilAt(2000)).toBeCloseTo(0);
  });
  test('armé à fond juste avant le coup, droit devant à l’impact, passé de l’autre côté ensuite', () => {
    expect(coilAt(-100)).toBeCloseTo(-1);
    expect(Math.abs(coilAt(0))).toBeLessThan(0.3);
    expect(coilAt(80)).toBeGreaterThan(0.8);
  });
  test('un geste qui prend son temps s’arme plus tôt', () => {
    expect(coilAt(-400, 600)).toBeLessThan(coilAt(-400, 260) - 0.2);
  });
  test('sans à-coup', () => {
    for (let t = -900; t < 900; t += 8) expect(Math.abs(coilAt(t + 8) - coilAt(t))).toBeLessThan(0.16);
  });
});
