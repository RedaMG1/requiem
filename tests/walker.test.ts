import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { describe, expect, test } from 'vitest';
import { groundAt, STAIRS, treadAt } from '../src/map/plan';
import { SPEED } from '../src/map/stride';
import { type Terrain, Walker, type Wish } from '../src/map/walker';
import { createBody } from './body';

const body = await createBody(), FLAT: Terrain = { ground: () => 0, slide: () => {} };
/** L'os de l'avant du pied est un peu sous sa semelle, sur ce modèle. */
const SOLE = 0.028;
type Way = (t: number) => Partial<Wish>;
/** Joue ce trajet et rend, image par image, où sont les pieds, la tête et les mains. */
function play(way: Way, seconds: number, { fps = 60, terrain = FLAT, from = [0, 0, 0] as [number, number, number] } = {}) {
  body.reset();
  const walker = new Walker(body.root, terrain), film: Record<'left' | 'right' | 'head' | 'hand' | 'hips', Vector3>[] = [];
  walker.place(...from);
  for (let i = 0; i < seconds * fps; i++) {
    body.reset();
    walker.move(1 / fps, { course: from[2], want: 0, run: false, yaw: Math.PI, ...way(i / fps) });
    walker.stride(1 / fps);
    body.pose();
    film.push({ left: body.at('toes.l'), right: body.at('toes.r'), head: body.at('head'), hand: body.at('handslot.r'), hips: body.at('hips') });
  }
  return { film, walker };
}
/** Chemin parcouru par les pieds pendant qu'ils touchent le sol, en mètres. */
function slip(film: ReturnType<typeof play>['film'], fps = 60): number {
  let total = 0;
  for (const side of ['left', 'right'] as const) for (let i = 1; i < film.length; i++) {
    const a = film[i - 1]![side], b = film[i]![side];
    if (a.y + SOLE < 0.018 && b.y + SOLE < 0.018 && Math.abs(b.y - a.y) * fps < 0.3) total += Math.hypot(b.x - a.x, b.z - a.z);
  }
  return total;
}
const during = (a: number, b: number, want: number): Way => t => ({ want: t > a && t < b ? want : 0, run: want > 6 });

describe('des pieds qui ne glissent pas', () => {
  // Avant : de 60 à 180 cm sur ces mêmes trajets.
  test.each<[string, Way, number, number?]>([
    ['départ et arrêt, au trot', during(0.4, 1.8, SPEED.jog), 3],
    ['départ et arrêt, au sprint', during(0.4, 2.6, SPEED.sprint), 4],
    ['en marchant', during(0.4, 3, SPEED.stroll), 4],
    ['un virage à 90°', t => ({ want: SPEED.jog, course: t < 1.5 ? 0 : Math.PI / 2 }), 3],
    ['un demi-tour', t => ({ want: SPEED.jog, course: t < 1.5 ? 0 : Math.PI }), 3],
    ['un petit pas derrière lui', t => ({ want: t > 0.4 && t < 0.62 ? SPEED.jog : 0, course: Math.PI }), 2.5, 0.22],
  ])('%s', (_, way, seconds, most = 0.13) => expect(slip(play(way, seconds).film)).toBeLessThan(most));

  test('arrêté, il ne bouge plus les pieds, et les deux sont au sol', () => {
    const { film } = play(during(0.2, 1.6, SPEED.sprint), 4), late = film.slice(-60);
    for (const side of ['left', 'right'] as const) {
      expect(Math.max(...late.map(f => Math.hypot(f[side].x - late[0]![side].x, f[side].z - late[0]![side].z)))).toBeLessThan(0.002);
      expect(late.at(-1)![side].y).toBeLessThan(0.02);
    }
  });
});

test.each([30, 60, 144])('à %i images par seconde, ni la tête ni la main ne sautent', fps => {
  const { film } = play(t => ({ want: t > 0.3 && t < 3 ? (t > 1.6 ? SPEED.sprint : SPEED.jog) : 0, run: t > 1.6, course: t > 2.2 ? 2 : 0 }), 4, { fps });
  for (const [part, most] of [['head', 14], ['hand', 19]] as const) for (let i = 1; i < film.length; i++) expect(film[i]![part].subtract(film[i - 1]![part]).length() * fps, `${part}, image ${i}`).toBeLessThan(most);
});

test('en courant, le corps s’enfonce sur l’appui et s’envole entre deux', () => {
  const { film } = play(() => ({ want: SPEED.jog }), 4), late = film.slice(120);
  const low = (f: (typeof film)[number]) => Math.min(f.left.y, f.right.y), mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
  const support = late.filter(f => low(f) < -0.02).map(f => f.hips.y), flight = late.filter(f => low(f) > 0).map(f => f.hips.y);
  expect(flight.length).toBeGreaterThan(8);
  expect(mean(flight)).toBeGreaterThan(mean(support));
});

test('un pas court dans son dos : les genoux ne claquent pas', () => {
  const { film } = play(t => ({ want: t > 0.4 && t < 0.62 ? SPEED.jog : 0, course: Math.PI }), 2.5);
  // Un demi-tour très vif emmène le pied en l’air à 14 m/s. Avant, il sautait de 31 cm en une image.
  for (const side of ['left', 'right'] as const) for (let i = 1; i < film.length; i++) expect(film[i]![side].subtract(film[i - 1]![side]).length() * 60, `${side}, image ${i}`).toBeLessThan(16);
});

test('posé en hauteur, il est debout tout de suite', () => {
  const low = play(() => ({}), 0.3).film, high = play(() => ({}), 0.3, { terrain: { ground: () => 9, slide: () => {} } }).film;
  high.forEach((f, i) => expect(f.hips.y - 9).toBeCloseTo(low[i]!.hips.y, 3));
});

test('chaque appui s’annonce une fois, un pied après l’autre, jusqu’aux petits pas de l’arrêt', () => {
  body.reset();
  const walker = new Walker(body.root, FLAT), said: string[] = [];
  walker.place(0, 0, 0);
  for (let i = 0; i < 60 * 4; i++) {
    const want = i > 18 && i < 130 ? SPEED.jog : 0;
    body.reset();
    walker.move(1 / 60, { course: 0, want, run: false, yaw: Math.PI });
    walker.stride(1 / 60);
    const { fell, rose, landed, feet } = walker.gait.steps;
    if (rose !== -1) { said.push(`lève ${rose}`); expect(feet[rose].down).toBe(false); }
    if (fell !== -1) { said.push(`pose ${fell}${landed ? '' : ' doucement'}`); expect(feet[fell].down).toBe(true); }
  }
  // Autant de pieds levés que de pieds posés, et jamais deux fois le même de suite.
  const down = said.filter(s => s.startsWith('pose')).map(s => s[5]), up = said.filter(s => s.startsWith('lève'));
  expect(down.length).toBe(up.length);
  expect(down.length).toBeGreaterThan(5);
  down.slice(1).forEach((side, i) => expect(side).not.toBe(down[i]));
  expect(said.at(-1)).toMatch(/doucement/);
});

describe('l’escalier de la cathédrale', () => {
  test('un pied se pose sur le dessus d’une marche ; le corps, lui, suit la pente', () => {
    const deep = (STAIRS.z0 - STAIRS.z1) / STAIRS.steps, tall = STAIRS.top / STAIRS.steps;
    for (let i = 0; i < STAIRS.steps; i++) {
      const z = STAIRS.z0 - (i + 0.5) * deep;
      expect(treadAt(0, z)).toBeCloseTo((i + 1) * tall, 5);
      expect(Math.abs(treadAt(0, z) - groundAt(0, z))).toBeLessThan(tall);
    }
    expect(treadAt(0, STAIRS.z0 + 0.01)).toBe(0);
    expect(treadAt(0, STAIRS.z1 - 0.01)).toBe(STAIRS.top);
  });
  test.each([[SPEED.stroll, 'montant', -64, Math.PI], [SPEED.jog, 'montant', -64, Math.PI], [SPEED.sprint, 'montant', -64, Math.PI], [SPEED.stroll, 'descendant', -80, 0], [SPEED.jog, 'descendant', -83, 0]] as const)('à %s m/s, en %s, aucun pied ne s’enfonce dans une marche', (want, _, z, course) => {
    const { film } = play(() => ({ want, course, run: want > 6 }), want > 6 ? 2 : 4, { terrain: { ground: groundAt, tread: treadAt, slide: () => {} }, from: [0, z, course] });
    // Au sprint, un pied peut frôler le coin de la toute première marche, le temps d'une image.
    const deep = film.flatMap(f => [f.left, f.right]).filter(foot => treadAt(foot.x, foot.z) - foot.y - SOLE > 0.07);
    expect(deep.length).toBeLessThan(2);
  });
});
