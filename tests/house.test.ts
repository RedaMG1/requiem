import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Scene } from '@babylonjs/core/scene';
import { afterAll, describe, expect, test } from 'vitest';
import { assemble, MOODS } from '../src/prologue/house';
import { BED, FOOTPRINTS, ROOM, TABLE } from '../src/prologue/house/layout';
import type { Matter } from '../src/prologue/house/matter';
import { PIECES } from '../src/prologue/house/pieces';
import type { MarkId, Mood } from '../src/prologue/types';

const engine = new NullEngine(), scene = new Scene(engine);
scene.useRightHandedSystem = true;
scene.activeCamera = new TargetCamera('camera', new Vector3(0, 2, 6), scene);
const plain = (name: string) => new PBRMaterial(name, scene);
const matter: Matter = { wall: plain('wall'), plaster: plain('plaster'), slate: plain('slate'), paving: plain('paving'), trim: plain('trim'), glow: plain('glow'), wood: plain('wood'), ground: plain('ground'), floor: plain('floor'), props: plain('props'), foliage: plain('foliage'), wind: { time: 0, force: 1 } };
const house = assemble(scene, matter);
afterAll(() => engine.dispose());

/** Tout ce qu'une heure règle : morceaux, maillages, lumières. */
const state = () => JSON.stringify([
  PIECES.map(name => [...house.wreckage.matrix(name).asArray()].map(v => Math.round(v * 1e4) / 1e4)),
  house.meshes.map(m => [m.name, m.isEnabled(), m.layerMask]),
  scene.lights.map(l => [l.name, Math.round(l.intensity * 1e3), l.diffuse.asArray()]),
  scene.fogDensity, scene.fogColor.asArray(),
]);
const enter = (mood: Mood) => {
  house.setMood(mood);
  house.update(16, 1000);
};

const MARKS: readonly MarkId[] = ['lessonBrother', 'lessonSister', 'door', 'tableBrother', 'tableSister', 'tableMother', 'window', 'bed', 'nightBrother', 'nightSister', 'nightMother', 'nightWatcher', 'dawnBrother', 'dawnMother', 'grave', 'stick', 'road'];
const SEATED: readonly MarkId[] = ['tableBrother', 'tableSister', 'tableMother'];
const { marks } = house;
const apart = (a: MarkId, b: MarkId) => Vector3.Distance(marks[a].position, marks[b].position);

describe('les places', () => {
  test('elles existent toutes, au sol', () => {
    expect(Object.keys(marks).sort()).toEqual([...MARKS].sort());
    for (const id of MARKS) expect(marks[id].position.y).toBe(0);
  });
  test.each(MARKS)('%s : ni dans un mur, ni dans un meuble', id => {
    const { x, z } = marks[id].position, ruins = /^(night|dawn|grave|stick|road)/.test(id), radius = id === 'nightWatcher' ? 0.8 : SEATED.includes(id) ? 0.05 : 0.3;
    for (const f of FOOTPRINTS) {
      if (f.when !== 'always' && (f.when === 'after') !== ruins) continue;
      const gap = Math.hypot(Math.max(0, Math.abs(x - f.x) - f.halfX), Math.max(0, Math.abs(z - f.z) - f.halfZ));
      expect(gap, `${id} et ${f.name}`).toBeGreaterThanOrEqual(radius);
    }
  });
  test('à table, le frère fait face à la petite, leur mère entre eux', () => {
    expect(marks.tableBrother.position.x).toBeLessThan(TABLE.x - TABLE.halfX);
    expect(marks.tableSister.position.x).toBeGreaterThan(TABLE.x + TABLE.halfX);
    expect(Math.abs(marks.tableMother.position.x)).toBeLessThan(0.3);
    for (const [a, b] of [['tableBrother', 'tableSister'], ['tableSister', 'tableBrother']] as const) {
      const to = marks[b].position.subtract(marks[a].position).normalize(), { facing } = marks[a];
      expect(Math.sin(facing) * to.x + Math.cos(facing) * to.z).toBeGreaterThan(0.95);
    }
  });
  test('la leçon se fait à trois unités, face à face', () => {
    expect(apart('lessonBrother', 'lessonSister')).toBeCloseTo(3, 1);
    expect(Math.cos(marks.lessonBrother.facing)).toBeLessThan(-0.9);
    expect(Math.cos(marks.lessonSister.facing)).toBeGreaterThan(0.9);
  });
  test('la nuit : la place de se battre, et cinq unités entre la mère et la petite', () => {
    expect(apart('nightBrother', 'nightWatcher')).toBeGreaterThanOrEqual(6);
    expect(apart('nightSister', 'nightMother')).toBeCloseTo(5, 1);
    expect(marks.nightWatcher.position.z).toBeLessThan(-ROOM.z);
    for (const id of ['nightSister', 'nightMother'] as const) expect(marks[id].position.z).toBeGreaterThan(marks.nightBrother.position.z);
  });
  test('au lit : debout à côté, tourné vers lui', () => {
    expect(marks.bed.position.x - BED.x).toBeGreaterThan(BED.halfX);
    expect(Math.sin(marks.bed.facing)).toBeCloseTo(-1);
  });
});

describe('les limites', () => {
  /** La maison et sa cour d'un côté ; de l'autre, les maisons voisines, bâties avec les modules de la ville. */
  const own = (name: string) => name.startsWith('house-');
  test.each(MOODS)('%s : 45 000 triangles et 34 dessins pour la maison, 13 000 et 12 pour les voisines, 4 lumières', mood => {
    enter(mood);
    house.setGrave(mood === 'dawn');
    for (const [mine, triangles, draws] of [[true, 45_000, 34], [false, 13_000, 12]] as const) {
      const seen = house.meshes.filter(m => m.isEnabled() && own(m.name) === mine);
      expect(seen.reduce((sum, m) => sum + m.getTotalIndices() / 3, 0)).toBeLessThanOrEqual(triangles);
      expect(seen.length).toBeLessThanOrEqual(draws);
    }
    expect(scene.lights.filter(l => l.isEnabled()).length).toBeLessThanOrEqual(4);
  });
  test('douze matières pour la maison, cinq de plus pour les voisines', () => {
    const mine = new Set(house.meshes.filter(m => own(m.name)).map(m => m.material));
    expect(mine.size).toBeLessThanOrEqual(12);
    expect(new Set(house.meshes.map(m => m.material)).size).toBeLessThanOrEqual(mine.size + 5);
  });
});

describe('les heures', () => {
  const fresh = new Map(MOODS.map(mood => [mood, (enter(mood), state())]));
  test('changer d’heure dans n’importe quel ordre remet tout en place', () => {
    for (const before of MOODS) for (const after of MOODS) {
      enter(before);
      house.setCandle(1);
      house.setShutters(0.5);
      house.tearRoof(0.6);
      house.setGrave(true);
      house.setCut(['north', 'roof']);
      house.update(900, 2000);
      enter(after);
      expect(state() === fresh.get(after), `${before} puis ${after}`).toBe(true);
    }
  });
  test('le jour rend le toit et le mur', () => {
    house.setMood('night');
    const whole = PIECES.map(name => [...house.wreckage.matrix(name).asArray()]);
    house.tearRoof(1);
    const moved = PIECES.filter((name, i) => /^(roof|north)/.test(name) && house.wreckage.matrix(name).asArray().some((v, k) => Math.abs(v - whole[i]![k]!) > 0.1));
    expect(moved).toHaveLength(PIECES.filter(name => /^(roof|north)/.test(name)).length);
    house.setMood('day');
    for (const name of PIECES.filter(n => /^(roof|north|tie|gable)/.test(n))) expect(house.wreckage.matrix(name).isIdentity(), name).toBe(true);
  });
  test('un pan caché ne cache que lui', () => {
    enter('evening');
    house.setCut(['south']);
    const hidden = house.meshes.filter(m => m.layerMask === 0).map(m => m.name);
    expect(hidden.length).toBeGreaterThan(0);
    expect(hidden.every(name => name.endsWith('south'))).toBe(true);
    house.setCut([]);
    expect(house.meshes.every(m => m.layerMask !== 0)).toBe(true);
  });
});

test('un personnage projette son ombre, une seule fois', () => {
  const list = house.shadows.getShadowMap()!.renderList!, before = list.length, someone = house.meshes.find(m => m.name === 'house-floor')!;
  house.cast([someone]);
  house.cast([someone]);
  expect(list).toHaveLength(before + 1);
});
