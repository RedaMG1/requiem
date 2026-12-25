import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { describe, expect, test } from 'vitest';
import { FOES, HOMES } from '../src/map/plan';
import { PIECES } from '../src/prologue/house/pieces';
import { Shape } from '../src/prologue/house/shape';
import { Wreckage } from '../src/prologue/house/tear';
import { focus, open, room, slide } from '../src/world/field';
import type { Body } from '../src/world/ground';
import { buildHorizon } from '../src/world/horizon';
import { pack, slice, SWAY_SCALE, TINT_SCALE } from '../src/world/kit';
import { BRIDGE, brookY, deckAt, GATE, landAt, LOOKOUT, onBridge, progressAt, STRAND, TOMBS, WAY_LENGTH, wayX } from '../src/world/land';
import { JOURNEY, MOOD_KEYS, NIGHT, Weather } from '../src/world/moods';
import { makeNow } from '../src/world/recipes';
import { RUIN } from '../src/world/ruin.data';
import { LINGER_MS, Streamer, type Host, type Step } from '../src/world/streamer';
import { ZONE_IDS, type ZoneData, type ZoneId } from '../src/world/types';
import { footingAt, groundAt, ZONES, zoneAt } from '../src/world/zones';

const built = new Map<ZoneId, ZoneData>();
const zone = (id: ZoneId) => built.get(id) ?? built.set(id, makeNow(id)).get(id)!;

/** Marche jusqu'à chaque point, l'un après l'autre. Rend le temps passé, en secondes. */
function walk(way: readonly (readonly [number, number])[], speed: number, gate = true): number {
  const body: Body = { x: way[0]![0], z: way[0]![1], vx: 0, vz: 0 };
  let here = zoneAt(body.x, body.z), seconds = 0;
  focus(here);
  for (const [x, z] of way.slice(1)) {
    let left = 20 * 60;
    for (; Math.hypot(x - body.x, z - body.z) > 1.2; seconds += 1 / 60) {
      if (left-- === 0) throw new Error(`coincé en ${body.x.toFixed(1)}, ${body.z.toFixed(1)} avant ${x.toFixed(1)}, ${z}`);
      const d = Math.hypot(x - body.x, z - body.z);
      body.vx = ((x - body.x) / d) * speed; body.vz = ((z - body.z) / d) * speed;
      body.x += body.vx / 60; body.z += body.vz / 60;
      slide(body, 0.62, gate);
      const next = zoneAt(body.x, body.z, here);
      if (next !== here) focus((here = next));
    }
  }
  focus(null);
  return seconds;
}
const valley = Array.from({ length: 53 }, (_, i) => [wayX(309 - i * 5), 309 - i * 5] as const);

describe('la vallée', () => {
  test('du portillon à la jetée, deux à trois minutes de marche', () => {
    expect(WAY_LENGTH).toBeGreaterThan(280);
    const seconds = walk([...valley, [0, 44], [0, 16]], 2.3);
    expect(seconds).toBeGreaterThan(120);
    expect(seconds).toBeLessThan(180);
  });
  test('le promontoire et les tertres se rejoignent à pied, et l’on en revient', () => {
    walk([[wayX(276), 276], [LOOKOUT.x, LOOKOUT.z], [wayX(262), 262], [wayX(222), 222], [-3, 226], [8, 230], [19, 229], [TOMBS.x - 2.5, TOMBS.z], [19, 229], [8, 230], [-3, 226], [wayX(212), 212]], 6);
  });
  test('on ne rentre pas dans le jardin, ni dans le ruisseau', () => {
    expect(room(GATE.x, GATE.z + 1.5, true)).toBeLessThan(0);
    for (const side of [-1, 1]) expect(room(BRIDGE.x + side * 4, BRIDGE.z, true)).toBeLessThan(0.2);
  });
  test('le sol ne fait jamais de marche sous le pied', () => {
    for (let z = 310; z > -100; z -= 0.1) {
      const x = z > 47 ? wayX(z) : 0, step = Math.abs(groundAt(x, z) - groundAt(z - 0.1 > 47 ? wayX(z - 0.1) : 0, z - 0.1));
      expect(step, `z = ${z.toFixed(1)}`).toBeLessThan(0.09);
    }
  });
  test('le pont passe au-dessus de l’eau, et l’on marche dessus', () => {
    expect(deckAt(0)).toBeGreaterThan(brookY(BRIDGE.x) + 1.5);
    expect(groundAt(BRIDGE.x, BRIDGE.z)).toBeCloseTo(deckAt(0), 1);
    expect(onBridge(BRIDGE.x, BRIDGE.z)).toEqual({ along: 0, side: 0 });
    expect(footingAt(BRIDGE.x, BRIDGE.z)).toBe('stone');
    expect(footingAt(wayX(240), 240)).toBe('earth');
  });
  test('la grève où l’on se bat est plate', () => {
    for (let a = 0; a < 6.28; a += 0.4) for (const r of [2, 5, 7]) expect(Math.abs(landAt(STRAND.x + Math.cos(a) * r, STRAND.z + Math.sin(a) * r) - landAt(STRAND.x, STRAND.z))).toBeLessThan(0.35);
  });
  test('les maisons sont les mêmes que celle du prologue, une fois le toit arraché', () => {
    const wreck = new Wreckage(new Scene(new NullEngine()));
    wreck.pose(1);
    wreck.shut(0);
    wreck.swing(0.35);
    PIECES.forEach((name, i) => {
      const m = wreck.matrix(name).m, now = [0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14].map(k => m[k]!), kept = RUIN[i];
      if (kept === null) expect(Math.hypot(now[0]!, now[1]!, now[2]!), name).toBeLessThan(0.01);
      else (kept ?? [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]).forEach((v, k) => expect(now[k]!, name).toBeCloseTo(v, 3));
    });
  });
});

describe('les zones', () => {
  test('les voisines se connaissent, et tout ce qu’on montre est chargé', () => {
    for (const spec of Object.values(ZONES)) {
      for (const id of spec.neighbours) expect(ZONES[id].neighbours, `${id} ↔ ${spec.id}`).toContain(spec.id);
      const loaded = [spec.id, ...spec.neighbours, ...spec.sees];
      for (const id of [...spec.shows, ...spec.casts]) expect(loaded, `${spec.id} montre ${id}`).toContain(id);
    }
  });
  test('chaque point du chemin est dans une zone, et chaque ronde dans la sienne', () => {
    for (const [x, z] of valley) expect(['orchard', 'hollow', 'shore']).toContain(zoneAt(x, z));
    FOES.forEach(({ zone: id, path }, i) => { for (const [x, z] of path) { expect(zoneAt(x, z)).toBe(id === 'alley' ? 'alley' : id); expect(room(x, z, true)).toBeGreaterThan(0.75); expect(x > HOMES[i]!.x0 && x < HOMES[i]!.x1 && z > HOMES[i]!.z0 && z < HOMES[i]!.z1).toBe(true); } });
  });
  test('sur une frontière, on ne change pas de zone à chaque pas', () => {
    expect(zoneAt(0, 46.5, 'shore')).toBe('shore');
    expect(zoneAt(0, 45, 'shore')).toBe('jetty');
    expect(zoneAt(0, 47.5, 'jetty')).toBe('jetty');
  });
  test('la caméra passe au-dessus des champs et de l’eau, pas dans les maisons', () => {
    expect(open(40, 180)).toBe(true);
    expect(open(20, 30)).toBe(true);
    expect(open(6.2, 160.5)).toBe(false);
    expect(open(10, -20)).toBe(false);
  });

  /** Ce qu'une zone a le droit de peser. Le tableau est dans `docs/ZONES.md`. */
  const BUDGET = { triangles: 72_000, parts: 26, megabytes: 3, wicks: 180 };
  test.each(ZONE_IDS)('%s tient dans son budget', id => {
    const { parts, wicks } = zone(id);
    const triangles = parts.reduce((s, p) => s + p.indices.length / 3, 0), bytes = parts.reduce((s, p) => s + p.positions.byteLength + p.normals.byteLength + p.uvs.byteLength + p.colors.byteLength + p.indices.byteLength, 0);
    expect(triangles).toBeLessThan(BUDGET.triangles);
    expect(parts.length).toBeLessThanOrEqual(BUDGET.parts);
    expect(bytes / 1048576).toBeLessThan(BUDGET.megabytes);
    expect(wicks.length).toBeLessThanOrEqual(BUDGET.wicks);
    for (const p of parts) {
      expect(p.positions.every(Number.isFinite), p.name).toBe(true);
      expect(Math.max(...p.low.map((v, k) => v - p.high[k]!)), p.name).toBeLessThanOrEqual(0);
    }
  });
  test('ensemble, les zones chargées en même temps ne débordent pas de bougies', () => {
    for (const spec of Object.values(ZONES)) {
      // Celles qu'on vient de quitter restent encore un peu.
      const near = new Set([spec.id, ...spec.neighbours, ...spec.sees].flatMap(id => [id, ...ZONES[id].neighbours, ...ZONES[id].sees]));
      expect([...near].reduce((s, id) => s + zone(id).wicks.length, 0), spec.id).toBeLessThanOrEqual(460);
    }
  });
  test('la même recette donne toujours le même lieu', () => {
    const again = makeNow('jetty'), { parts } = zone('jetty');
    expect(again.parts.map(p => p.name)).toEqual(parts.map(p => p.name));
    expect(again.parts[0]!.positions).toEqual(parts[0]!.positions);
  });
  test('la silhouette de chaque zone est légère', () => {
    expect(buildHorizon().triangles).toBeLessThan(11_000);
  });
});

describe('ranger une forme', () => {
  const shape = new Shape(3);
  shape.patch(40, 40, (u, v) => [u * 4, 0, 100 - v * 100], (u, v) => [u, v], { tint: [1.5, 0.5, 0.1], sway: 0.2 });
  test('teinte et prise au vent survivent au voyage', () => {
    const p = pack(shape, 'essai', 'ground');
    expect((p.colors[0]! / 255) * TINT_SCALE).toBeCloseTo(1.5, 1);
    expect((p.colors[3]! / 255) * SWAY_SCALE).toBeCloseTo(0.2, 1);
    expect(p.low[2]).toBe(0);
    expect(p.high[2]).toBe(100);
  });
  test('en tranches, aucun triangle ne se perd', () => {
    const parts = slice(shape, 32);
    expect(parts.length).toBe(3);
    expect(parts.reduce((s, p) => s + p.triangles, 0)).toBe(shape.triangles);
  });
});

describe('la lumière du voyage', () => {
  test('elle part de l’aube, finit la nuit, et n’a pas d’à-coup', () => {
    const w = new Weather();
    let last: number[] | null = null;
    for (let t = 0; t <= 1; t += 0.002) {
      w.set(t);
      const now = MOOD_KEYS.flatMap(k => [...w.now[k]]);
      for (const v of now) expect(Number.isFinite(v)).toBe(true);
      if (last) now.forEach((v, i) => expect(Math.abs(v - last![i]!)).toBeLessThan(0.15));
      last = now;
    }
    expect(w.now.fog[3]).toBeCloseTo(NIGHT.fog[3]!, 4);
    expect(progressAt(GATE.z)).toBe(0);
    expect(progressAt(47)).toBe(1);
    expect(JOURNEY.every(([t], i) => i === 0 || t > JOURNEY[i - 1]![0])).toBe(true);
  });
});

describe('charger et libérer', () => {
  type Id = 'a' | 'b' | 'c' | 'd';
  const links = { a: { neighbours: ['b'], sees: [] }, b: { neighbours: ['a', 'c'], sees: [] }, c: { neighbours: ['b', 'd'], sees: [] }, d: { neighbours: ['c'], sees: ['a'] } } as const;
  const setup = (cost = 1) => {
    let time = 0;
    const log: string[] = [], alive = new Set<Id>();
    const steps = (id: Id, what: string): Step[] => Array.from({ length: 4 }, (_, i) => () => { time += cost; log.push(`${what} ${id}${i}`); });
    const host: Host<Id> = { request: id => { log.push(`demande ${id}`); }, clear: id => [...steps(id, 'défait'), () => alive.delete(id)], ready: id => { alive.add(id); }, leaving: id => { log.push(`silhouette ${id}`); } };
    const s = new Streamer<Id>(links, host, () => time);
    return { s, log, alive, steps: (id: Id) => steps(id, 'pose'), get time() { return time; } };
  };
  test('la zone où l’on est passe d’abord, par petites tranches', () => {
    const t = setup();
    t.s.enter('b', 0);
    for (const id of ['c', 'b', 'a'] as const) t.s.deliver(id, t.steps(id));
    t.log.length = 0;
    t.s.update(0, 2);
    expect(t.log).toEqual(['pose b0', 'pose b1']);
    expect(t.s.spent).toBeLessThanOrEqual(2);
    for (let i = 0; i < 6; i++) t.s.update(0, 2);
    expect([...t.alive]).toEqual(['b', 'a', 'c']);
    expect(t.s.settled).toBe(true);
  });
  test('une étape trop chère est faite seule, jamais empilée', () => {
    const t = setup(5);
    t.s.enter('a', 0);
    t.s.deliver('a', t.steps('a'));
    t.log.length = 0;
    t.s.update(0, 2);
    expect(t.log).toHaveLength(1);
  });
  test('faire demi-tour ne recharge rien ; partir pour de bon libère tout', () => {
    const t = setup(), fill = () => { for (const id of ['a', 'b', 'c', 'd'] as const) t.s.deliver(id, t.steps(id)); for (let i = 0; i < 20; i++) t.s.update(0, 10); };
    t.s.enter('b', 0);
    fill();
    t.s.enter('c', 100);
    fill();
    t.s.enter('b', 200);
    t.log.length = 0;
    t.s.update(300, 10);
    expect(t.log).toEqual([]);
    for (let i = 0; i < 10; i++) t.s.update(200 + LINGER_MS + i, 10);
    expect(t.log[0]).toBe('silhouette d');
    expect([...t.alive].sort()).toEqual(['a', 'b', 'c']);
  });
  test('revenir pendant qu’on défait redemande la zone', () => {
    const t = setup();
    t.s.enter('a', 0);
    for (const id of ['a', 'b'] as const) t.s.deliver(id, t.steps(id));
    for (let i = 0; i < 9; i++) t.s.update(0, 1);
    t.s.enter('c', 10);
    t.s.update(10 + LINGER_MS, 1);
    expect(t.s.phase('a')).toBe('clearing');
    t.s.enter('b', 20 + LINGER_MS);
    t.log.length = 0;
    for (let i = 0; i < 8; i++) t.s.update(30 + LINGER_MS, 1);
    expect(t.log).toContain('demande a');
  });
});
