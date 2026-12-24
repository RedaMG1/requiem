import { describe, expect, test } from 'vitest';
import { HERO_IDS } from '../src/core/types';
import { actionTiming, counterTiming } from '../src/data/actions';
import { actAt, blowsOf, counterOf, strikeOf, track, type Choreography } from '../src/scene/choreography';

describe('track : une valeur qui passe par des étapes datées', () => {
  test('avant la première et après la dernière, elle ne bouge plus', () => {
    expect(track(-50, [[0, 2], [100, 4]])).toBe(2);
    expect(track(900, [[0, 2], [100, 4]])).toBe(4);
  });
  test('elle passe exactement par chaque étape', () => {
    const keys = [[0, 0], [100, 1, 'dash'], [300, -2, 'land'], [400, 0, 'line']] as const;
    for (const [at, value] of keys) expect(track(at, keys)).toBeCloseTo(value);
  });
  test('un élan part doucement, une réception s’amortit', () => {
    expect(track(50, [[0, 0], [100, 1, 'dash']])).toBeLessThan(0.45);
    expect(track(50, [[0, 0], [100, 1, 'land']])).toBeGreaterThan(0.55);
    expect(track(50, [[0, 0], [100, 1, 'line']])).toBeCloseTo(0.5);
  });
  test('sans étape : zéro', () => expect(track(10, undefined)).toBe(0));
});

const all: [string, Choreography, readonly number[], number][] = HERO_IDS.flatMap(id => [
  ...(['attack', 'skill'] as const).map(type => {
    const { impacts, end } = actionTiming(id, type, 3);
    return [`${id} ${type}`, strikeOf(id, type, impacts, end), impacts, end] as [string, Choreography, readonly number[], number];
  }),
  (() => {
    const { impacts, end } = counterTiming([id]);
    return [`${id} contre`, counterOf(id, impacts, end), impacts, end] as [string, Choreography, readonly number[], number];
  })(),
]);

describe.each(all)('%s', (_, scene, impacts, end) => {
  test('les étapes se suivent dans l’ordre, et tout tient dans le tour', () => {
    for (const keys of [scene.reach, scene.side, scene.recoil, scene.high, scene.turn, scene.crouch, scene.lean]) {
      const times = (keys ?? []).map(([at]) => at);
      expect(times).toEqual([...times].sort((a, b) => a - b));
      expect(times.at(-1) ?? 0).toBeLessThanOrEqual(end);
    }
  });
  test('à la fin : revenu à sa place, au sol, face au boss, debout', () => {
    expect(track(end, scene.reach)).toBe(0);
    expect(track(end, scene.side)).toBe(0);
    expect(track(end, scene.recoil)).toBe(0);
    expect(track(end, scene.high)).toBe(0);
    expect(Math.abs(Math.sin(track(end, scene.turn) / 2))).toBeLessThan(1e-9);
    expect(track(end, scene.crouch)).toBe(0);
    expect(track(end, scene.lean)).toBe(0);
  });
  test('jamais sous le sol', () => {
    for (let t = 0; t <= end; t += 10) expect(track(t, scene.high)).toBeGreaterThanOrEqual(0);
  });
  test('un geste à chaque instant, avec un temps valable', () => {
    for (let t = 0; t <= end; t += 10) {
      const { clip, seconds } = actAt(t, scene.acts);
      expect(clip).not.toBe('');
      expect(Number.isFinite(seconds) && seconds >= 0).toBe(true);
    }
  });
  test('au moins un coup est réglé sur chaque impact, ou juste avant pour un tir', () => {
    const strikes = blowsOf(scene).map(({ impact }) => impact);
    if (scene.melee) expect(strikes).toEqual([...impacts]);
    else expect(strikes[0]!).toBeLessThanOrEqual(impacts[0]!);
  });
  test('en mêlée : au contact à chaque coup', () => {
    if (scene.melee) for (const impact of impacts) expect(track(impact, scene.reach)).toBeGreaterThan(0.9);
  });
});

describe('la Duelliste joue chaque attaque d’un seul tenant', () => {
  test.each(all.filter(([name]) => name.startsWith('duelist')))('%s : un seul geste, à sa vitesse, sans posture par-dessus', (name, scene, impacts, end) => {
    // Le contre part du choc de la parade.
    expect(actAt(0, scene.acts).clip).toBe(name.endsWith('contre') ? 'Parade' : actAt(end, scene.acts).clip);
    for (const t of [0, ...impacts, end]) expect(actAt(t, scene.acts).seconds).toBeCloseTo(t / 1000);
    expect(scene.crouch).toBeUndefined();
    expect(scene.lean).toBeUndefined();
  });
  test.each(all.filter(([name]) => name.startsWith('duelist')))('%s : elle fait face au boss au moment du coup', (_, scene, impacts) => {
    for (const t of impacts) expect(Math.abs(Math.sin(track(t, scene.turn) / 2))).toBeLessThan(0.15);
  });
});
test('un geste peut démarrer plus loin que son début', () => {
  expect(actAt(150, [{ from: 100, clip: 'Taille', start: 1.5 }])).toEqual({ clip: 'Taille', seconds: 1.55, from: 100 });
});
