import { describe, expect, test } from 'vitest';
import { createQuality, LEVELS, startLevel } from '../src/scene/quality';

const play = (q: ReturnType<typeof createQuality>, from: number, count: number, frameMs: (i: number) => number, calm = true) => {
  let t = from;
  let changes = 0;
  for (let i = 0; i < count; i++) if (q.frame((t += frameMs(i)), calm)) changes += 1;
  return { t, changes };
};

describe('niveau de départ', () => {
  test('un ordinateur commence en haut, un téléphone au milieu', () => {
    expect(LEVELS[startLevel(false)]!.name).toBe('haute');
    expect(LEVELS[startLevel(true)]!.name).toBe('moyenne');
  });
  test('chaque niveau coûte moins que le précédent', () => {
    for (let i = 1; i < LEVELS.length; i++) {
      const [better, lighter] = [LEVELS[i - 1]!, LEVELS[i]!];
      expect(lighter.scale).toBeGreaterThanOrEqual(better.scale);
      expect(Number(lighter.reflections)).toBeLessThanOrEqual(Number(better.reflections));
      expect(lighter.shadows).toBeLessThanOrEqual(better.shadows);
      expect(Number(lighter.weave)).toBeLessThanOrEqual(Number(better.weave));
    }
  });
});

test('à 60 images/s, rien ne bouge', () => {
  const q = createQuality(0);
  expect(play(q, 0, 3000, () => 16.7).changes).toBe(0);
});
test('une saccade isolée ne change rien', () => {
  const q = createQuality(0);
  expect(play(q, 0, 600, i => (i % 200 === 100 ? 180 : 16.7)).changes).toBe(0);
});
test('54 images/s en continu : le niveau baisse d’un cran, et y reste', () => {
  const q = createQuality(0);
  let t = 0;
  for (let i = 0; i < 1500; i++) q.frame((t += q.level === 0 ? 18.5 : 16.7), true);
  expect(q.level).toBe(1);
});
test('une carte graphique trop faible descend jusqu’à un niveau fluide', () => {
  const q = createQuality(0);
  let t = 0;
  for (let i = 0; i < 1500; i++) q.frame((t += [40, 34, 28, 22, 16.6][q.level]!), true);
  expect(q.level).toBe(4);
});
test('écran bloqué à 30 images/s (économie d’énergie) : alléger ne sert à rien, on garde la belle image', () => {
  const q = createQuality(1);
  play(q, 0, 900, () => 33);
  expect(q.level).toBe(1);
  expect(play(q, 1e6, 3000, () => 33).changes).toBe(0);
});
test('un niveau qui rame vraiment n’est réessayé qu’une fois, après une minute sans accroc', () => {
  const q = createQuality(0);
  // Rame au niveau 0, fluide en dessous.
  const seen: [at: number, level: number][] = [];
  let t = 0;
  for (let i = 0; i < 30000; i++) if (q.frame((t += q.level === 0 ? 22 : 16.6), true)) seen.push([t, q.level]);
  expect(seen.map(([, level]) => level)).toEqual([1, 0, 1]);
  expect(seen[1]![0] - seen[0]![0]).toBeGreaterThanOrEqual(60_000);
});
test('un trou passager ne coûte pas la belle image pour toute la partie', () => {
  const q = createQuality(0);
  const { t } = play(q, 0, 600, () => 16.7);
  const dip = play(q, t, 200, () => 20);
  expect(q.level).toBe(1);
  play(q, dip.t, 4000, () => 16.7);
  expect(q.level).toBe(0);
});
test('les trois premières secondes ne comptent pas : le navigateur finit de s’installer', () => {
  const q = createQuality(0);
  const { t } = play(q, 0, 100, () => 29);
  expect(play(q, t, 600, () => 16.7).changes).toBe(0);
});
test('changer la taille de la fenêtre ne compte pas non plus', () => {
  const q = createQuality(0);
  const { t } = play(q, 0, 600, () => 16.7);
  q.settle();
  const resized = play(q, t, 100, () => 29);
  expect(play(q, resized.t, 600, () => 16.7).changes + resized.changes).toBe(0);
});
test('à 60 images/s, un téléphone ne tente pas mieux que son niveau de départ : rien ne dit qu’il le tiendrait', () => {
  const q = createQuality(1);
  expect(play(q, 0, 12000, () => 16.7).changes).toBe(0);
});
test('un écran rapide laisse remonter plus vite', () => {
  const q = createQuality(1);
  play(q, 0, 2400, () => 8);
  expect(q.level).toBe(0);
});
test('attend un moment calme pour changer', () => {
  const q = createQuality(0);
  const { t, changes } = play(q, 0, 400, () => 33, false);
  expect(changes).toBe(0);
  expect(q.frame(t + 33, true)).toBe(true);
});
test('après une longue absence, la mesure repart de zéro', () => {
  const q = createQuality(0);
  play(q, 0, 100, () => 16.7);
  q.frame(60000, true);
  expect(play(q, 60000, 100, () => 16.7).changes).toBe(0);
});

test('donne le rythme mesuré, pour le panneau d’essai', () => {
  const q = createQuality(0);
  expect(q.fps).toBe(0);
  play(q, 0, 200, () => 20);
  expect(q.fps).toBeCloseTo(50, 0);
});

test('un gros ralentissement passager n’empêche pas de s’adapter ensuite', () => {
  const q = createQuality(0);
  // Rien n'aide pendant 25 s : un autre programme occupe la machine.
  const trouble = play(q, 0, 500, () => 50);
  expect(q.level).toBe(0);
  let { t } = trouble;
  for (let i = 0; i < 1500; i++) q.frame((t += q.level === 0 ? 22 : 16.7), true);
  expect(q.level).toBe(1);
});
test('un écran bridé à 30 images par seconde, avec de petites variations, ne relance pas les essais', () => {
  const q = createQuality(0);
  const { t } = play(q, 0, 900, () => 33);
  expect(play(q, t, 9000, i => (i % 300 < 30 ? 37 : 33)).changes).toBe(0);
  expect(q.level).toBe(0);
});
