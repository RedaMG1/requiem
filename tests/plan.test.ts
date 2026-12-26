import { describe, expect, test } from 'vitest';
import { SPEED } from '../src/map/stride';
import { ALTARS, FOES, room, slide, TREE, type Body } from '../src/map/plan';
import { WANDERERS } from '../src/data/foes';

const RADIUS = 0.62;
/** Marche tout droit vers un point pendant `seconds`, et rend le corps. */
const walk = (from: [number, number], to: [number, number], seconds: number, gate = true, speed = SPEED.sprint): Body => {
  const body: Body = { x: from[0], z: from[1], vx: 0, vz: 0 };
  for (let t = 0; t < seconds; t += 1 / 60) {
    const d = Math.hypot(to[0] - body.x, to[1] - body.z) || 1;
    if (d < 0.3) break;
    body.vx = ((to[0] - body.x) / d) * speed; body.vz = ((to[1] - body.z) / d) * speed;
    body.x += body.vx / 60; body.z += body.vz / 60;
    slide(body, RADIUS, gate);
    expect(room(body.x, body.z, gate)).toBeGreaterThan(RADIUS - 0.03);
  }
  return body;
};
const near = (b: Body, x: number, z: number) => Math.hypot(b.x - x, b.z - z);

test('chaque ronde a son adversaire, et chaque flamme un nom', () => {
  expect(FOES.length).toBe(WANDERERS.length);
  expect(new Set(ALTARS.map(a => a.where)).size).toBe(ALTARS.length);
});

describe('les murs', () => {
  test('en courant droit dans l’arbre, elle le contourne', () => {
    expect(near(walk([0, -36], [0, -54], 6), 0, -54)).toBeLessThan(0.4);
    expect(near(walk([0.05, -36], [0, -54], 6), 0, -54)).toBeLessThan(0.4);
  });
  test('de biais contre un mur, elle glisse', () => { const b = walk([-4, 0], [4, -11], 1.2); expect(b.z).toBeLessThan(-5); });
  test('même en sprintant sur un appareil lent, on ne traverse pas un mur', () => {
    for (const a of Array.from({ length: 24 }, (_, i) => (i / 24) * Math.PI * 2)) {
      const body: Body = { x: -33, z: -18, vx: 0, vz: 0 };
      for (let i = 0; i < 80; i++) { body.vx = Math.sin(a) * SPEED.sprint; body.vz = Math.cos(a) * SPEED.sprint; body.x += body.vx * 0.05; body.z += body.vz * 0.05; slide(body, RADIUS, false); }
      expect(room(body.x, body.z, false)).toBeGreaterThan(RADIUS - 0.2);
    }
  });
  test('on ne tombe pas dans le canal', () => { expect(walk([22, -16], [38, -16], 3).x).toBeLessThan(25); });
  test('elle ne traverse ni la grille fermée, ni le jardin', () => {
    expect(walk([0, -57.6], [0, -66], 3, false).z).toBeGreaterThan(-61);
    expect(walk([-25, -44], [-43, -44.3], 0.8).x).toBeGreaterThan(-29);
  });
  test('tout le parcours passe, sans se coincer aux raccords', () => {
    const way: [number, number][] = [[0, 44], [0, 12], [-4, 6], [-4, -13.6], [0, -14.6], [0, -31], [-8, -41], [-23, -44], [-26, -53], [-41, -53], [-25.5, -35.5], [-23, -44], [0, -34], [23, -44], [40, -38], [23, -44], [5, -53], [0, -60], [0, -70], [0, -92]];
    for (let i = 1; i < way.length; i++) expect(near(walk(way[i - 1]!, way[i]!, 12), ...way[i]!)).toBeLessThan(TREE.r);
  });
  test('à l’ouest : le port, les halles, le cloître, le verger', () => {
    const way: [number, number][] = [[0, 8], [-20, 8], [-33, 7], [-33, -8], [-33, -18], [-40, -25], [-33, -27], [-33, -34.5], [-42, -36.8], [-47.5, -36.8], [-54.8, -37.8], [-64, -44], [-54.8, -50.2], [-54.8, -37.8]];
    for (let i = 1; i < way.length; i++) expect(near(walk(way[i - 1]!, way[i]!, 12), ...way[i]!)).toBeLessThan(TREE.r);
  });
  test('à l’est : le canal et ses deux ponts, le cimetière, la chapelle', () => {
    const way: [number, number][] = [[0, 8], [14, 5], [21.5, 4], [21.5, -7.8], [35.5, -7.8], [40, -24.2], [21.5, -24.2], [36, -24.2], [39, -25], [39, -32], [36, -44], [47, -44], [53, -44], [60, -43.6], [66.5, -45]];
    for (let i = 1; i < way.length; i++) expect(near(walk(way[i - 1]!, way[i]!, 12), ...way[i]!)).toBeLessThan(TREE.r);
  });
});
