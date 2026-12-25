import { expect, test } from 'vitest';
import { FOES, HOMES } from '../src/map/plan';
import { sightline } from '../src/world/field';
import { canStrike, createWatcher, isAmbush, stepWatcher, type Watcher } from '../src/map/watcher';

const DT = 1 / 60;
const [path] = [FOES[0]!.path];
const home = HOMES[0]!;
const see = (x0: number, z0: number, x1: number, z1: number) => sightline(x0, z0, x1, z1, false);

/** Fait vivre un veilleur face à une héroïne, et note ce qui se passe. */
function live(w: Watcher, hero: (t: number) => { x: number; z: number; pace: number }, seconds: number) {
  const log: string[] = [];
  for (let t = 0; t < seconds; t += DT) {
    const said = stepWatcher(w, hero(t), home, DT, see);
    if (said) log.push(said);
  }
  return log;
}
const away = () => ({ x: 0, z: 40, pace: 0 });

test('seul, il fait sa ronde entre ses deux bornes', () => {
  const w = createWatcher(path);
  const zs: number[] = [];
  for (let t = 0; t < 40; t += DT) { stepWatcher(w, away(), home, DT, see); zs.push(w.z); }
  expect(Math.min(...zs)).toBeLessThan(-29.3);
  expect(Math.max(...zs.slice(1200))).toBeGreaterThan(-20.7);
  expect(w.mood).toBe('calm');
});

test('il voit devant lui, hésite, puis poursuit et attrape', () => {
  const w = createWatcher(path); // Il part vers le nord, dos à la mer.
  const log = live(w, () => ({ x: 0, z: -28, pace: 0 }), 4);
  expect([...new Set(log)]).toEqual(['noticed', 'caught']);
});

test('il laisse le temps de réagir avant de courir', () => {
  const w = createWatcher(path);
  stepWatcher(w, { x: 0, z: -28, pace: 0 }, home, DT, see);
  expect(w.mood).toBe('alert');
  const z = w.z;
  live(w, () => ({ x: 0, z: -28, pace: 0 }), 0.5);
  expect(Math.abs(w.z - z)).toBeLessThan(0.05);
});

test('dans son dos, il n’entend pas marcher, mais il entend courir', () => {
  const behind = (pace: number) => { const w = createWatcher(path); return live(w, () => ({ x: w.x, z: w.z + 3.4, pace }), 1.5)[0]; };
  expect(behind(2.3)).toBeUndefined();
  expect(behind(6.2)).toBe('noticed');
});

test('il ne voit pas à travers les murs', () => {
  const w = createWatcher(FOES[1]!.path); // Dans la galerie du cloître.
  const log: (string | null)[] = [];
  for (let t = 0; t < 2; t += DT) log.push(stepWatcher(w, { x: w.x + 4, z: w.z + 6, pace: 6 }, HOMES[1]!, DT, see));
  expect(log.filter(Boolean)).toEqual([]);
});

test('il renonce quand elle quitte son quartier, cherche, et reprend sa ronde', () => {
  const w = createWatcher(path);
  const log = live(w, t => (t < 1 ? { x: 0, z: -27, pace: 0 } : { x: 0, z: -46, pace: 6 }), 7);
  expect(log).toEqual(['noticed', 'lost']);
  expect(w.mood).toBe('calm');
  live(w, away, 30);
  expect(Math.abs(w.x)).toBeLessThan(0.6);
});

test('on frappe de près, devant soi', () => {
  const w = createWatcher(path);
  const hero = { x: w.x, z: w.z + 2.6, a: Math.PI };
  expect(canStrike(w, hero)).toBe(true);
  expect(canStrike(w, { ...hero, z: w.z + 5 })).toBe(false);
  expect(canStrike(w, { ...hero, a: 0 })).toBe(false);
  expect(canStrike({ ...w, dead: true }, hero)).toBe(false);
});

test('c’est une embuscade seulement s’il ne l’a pas vue', () => {
  const w = createWatcher(path);
  expect(isAmbush(w)).toBe(true);
  stepWatcher(w, { x: 0, z: -28, pace: 0 }, home, DT, see);
  expect(isAmbush(w)).toBe(false);
});
