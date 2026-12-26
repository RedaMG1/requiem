import { expect, test } from 'vitest';
import { SPEED } from '../src/map/stride';
import { BRIDGES, CANAL, FOES, groundAt, room, sightline } from '../src/map/plan';
import { canStrike, createWatcher, farthest, isAmbush, PACE, stepWatcher, type Watcher } from '../src/map/watcher';

const DT = 1 / 60;
const { path, home } = FOES[0]!;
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

test('dans son dos, il n’entend pas l’allure normale, mais il entend sprinter', () => {
  const behind = (pace: number) => { const w = createWatcher(path); return live(w, () => ({ x: w.x, z: w.z + 3.4, pace }), 1.5)[0]; };
  expect(behind(SPEED.jog)).toBeUndefined();
  expect(behind(SPEED.sprint)).toBe('noticed');
});

test('il ne voit pas à travers les murs', () => {
  const w = createWatcher(FOES[1]!.path); // Dans la galerie du cloître.
  const log: (string | null)[] = [];
  for (let t = 0; t < 2; t += DT) log.push(stepWatcher(w, { x: w.x + 4, z: w.z + 6, pace: 6 }, FOES[1]!.home, DT, see));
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

test('on lui échappe en sprintant, pas à l’allure normale', () => {
  expect(PACE.chase).toBeGreaterThan(SPEED.jog + 1);
  expect(PACE.chase).toBeLessThan(SPEED.sprint - 2);
});

test('d’une rive à l’autre du canal, il passe par un pont au lieu de marcher sur l’eau', () => {
  const { path, home } = FOES.find(f => f.ground === 'canal')!;
  for (const [px, pz] of [[33.7, -12], [33.7, -4], [33.7, -20]] as const) {
    const w = createWatcher(path);
    Object.assign(w, { x: 24.2, z: pz, a: Math.PI / 2, mood: 'chase' });
    w.turn.value = w.a;
    let caught = false;
    for (let t = 0; t < 14 && !caught; t += DT) {
      caught = stepWatcher(w, { x: px, z: pz, pace: 0 }, home, DT, see) === 'caught';
      if (w.x > CANAL.x0 && w.x < CANAL.x1) expect(BRIDGES.some(b => w.z > b.z0 && w.z < b.z1)).toBe(true);
    }
    expect(caught).toBe(true);
  }
});

test('un étal sur sa route ne l’arrête pas : il le contourne', () => {
  const { path, home } = FOES.find(f => f.ground === 'port')!;
  const w = createWatcher(path);
  Object.assign(w, { x: -42.5, z: 7.5, a: Math.PI, mood: 'chase' });
  w.turn.value = w.a;
  let caught = false;
  for (let t = 0; t < 8 && !caught; t += DT) caught = stepWatcher(w, { x: -45.2, z: 1.7, pace: 0 }, home, DT, see) === 'caught';
  expect(caught).toBe(true);
});

test('après un combat, il reprend sa ronde loin du joueur', () => {
  for (const { path } of FOES) for (const [x, z] of path) {
    const [fx, fz] = path[farthest(path, x, z)]!;
    expect(Math.hypot(fx - x, fz - z)).toBeGreaterThan(9.5);
  }
});

test('chaque ronde passe partout au large des murs et du mobilier', () => {
  for (const { path, ground } of FOES) path.forEach(([x, z], i) => {
    const [nx, nz] = path[(i + 1) % path.length]!, steps = Math.ceil(Math.hypot(nx - x, nz - z) / 0.2);
    for (let k = 0; k <= steps; k++) expect(room(x + ((nx - x) * k) / steps, z + ((nz - z) * k) / steps, false), `${ground} ${i}`).toBeGreaterThan(0.75);
  });
});

test('on se relève debout, hors de son quartier et hors de sa vue', () => {
  for (const { path, home, safe: [x, z], ground } of FOES) {
    expect(room(x, z, false), ground).toBeGreaterThan(0.62);
    expect(x > home.x0 && x < home.x1 && z > home.z0 && z < home.z1, ground).toBe(false);
    for (const [px, pz] of path) expect(Math.hypot(px - x, pz - z), ground).toBeGreaterThan(7);
  }
});

test('les ponts montent et redescendent sans marche', () => {
  for (const { z0, z1, rise } of BRIDGES) {
    let top = 0;
    for (let x = 22; x < 36; x += 0.1) {
      const y = groundAt(x, (z0 + z1) / 2);
      expect(Math.abs(groundAt(x + 0.1, (z0 + z1) / 2) - y)).toBeLessThan(0.045);
      top = Math.max(top, y);
    }
    expect(top).toBeCloseTo(rise, 2);
  }
});
