import { describe, expect, test } from 'vitest';
import { NIGHTLIGHTS, nearest, REACH, tally } from '../src/map/nightlights';
import { ALTARS, room } from '../src/map/plan';

describe('les veilleuses', () => {
  test('on peut toutes les atteindre, et aucune ne gêne la marche', () => {
    for (const { x, z, group } of NIGHTLIGHTS) {
      expect([group, room(x, z, true) <= 0]).toEqual([group, true]);
      let near = Infinity;
      for (let dx = -REACH; dx <= REACH; dx += 0.1) for (let dz = -REACH; dz <= REACH; dz += 0.1) if (room(x + dx, z + dz, true) >= 0.62) near = Math.min(near, Math.hypot(dx, dz));
      expect([group, near < REACH - 0.3]).toEqual([group, true]);
    }
  });
  test('elles s’ouvrent du côté où l’on marche', () => {
    for (const { x, z, a, group } of NIGHTLIGHTS) expect([group, room(x + Math.sin(a) * 1.3, z + Math.cos(a) * 1.3, true) > 0.5]).toEqual([group, true]);
  });
  test('une par lieu, loin des grandes flammes', () => {
    expect(new Set(NIGHTLIGHTS.map(n => n.group)).size).toBe(NIGHTLIGHTS.length);
    for (const { x, z } of NIGHTLIGHTS) for (const altar of ALTARS) expect(Math.hypot(x - altar.x, z - altar.z)).toBeGreaterThan(4);
  });
  test('chaque fenêtre suit la plus proche, et le compte se lit', () => {
    NIGHTLIGHTS.forEach(({ x, z }, i) => expect(nearest(x + 0.5, z)).toBe(i));
    expect(tally(1)).toContain('10');
    expect(tally(4)).toBe('4 veilleuses sur 10.');
    expect(tally(10)).toContain('entière');
  });
});
