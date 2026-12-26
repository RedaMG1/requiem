import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { describe, expect, test } from 'vitest';
import { Gesture, stoopFor } from '../src/map/gesture';
import { type Beat, Kindling } from '../src/map/kindling';
import { FALLEN, fallen, NIGHTLIGHTS, type Nightlight, REACH } from '../src/map/nightlights';
import { groundAt, room, slide, treadAt } from '../src/map/plan';
import { Walker } from '../src/map/walker';
import { createBody } from './body';

const body = await createBody(), at = ({ x, y, z }: { x: number; y: number; z: number }) => new Vector3(x, y, z);
/** Du creux de la main au bas de la lanterne. */
const LANTERN = 0.74;

/** Il se tient là, appuie, et on regarde. `push` : à cet instant, le joueur avance. */
function kindle(niche: Nightlight, x: number, z: number, face: number, push = Infinity) {
  body.reset();
  const walker = new Walker(body.root, { ground: groundAt, tread: treadAt, slide: b => slide(b, 0.62, true) });
  walker.place(x, z, face);
  const y = groundAt(niche.x, niche.z), gesture = new Gesture(walker), kindling = new Kindling(walker, gesture, body.find('handslot.r'), new Vector3(niche.x, y + 1, niche.z)), spots = fallen(niche, y);
  const beats: Record<Beat, number> = { kneel: 0, knee: 0, lift: 0, light: 0, rest: 0, rise: 0, drop: 0 }, order: Beat[] = [], seen = { reach: 0, lantern: Infinity, jump: 0, free: 0, base: new Vector3() };
  kindling.start(niche, { home: at(spots.home), lies: at(spots.lies), along: at(spots.along), tall: FALLEN.tall });
  let before: Vector3 | null = null, held: Vector3 | null = null;
  for (let i = 1; i <= 60 * 5; i++) {
    const t = i / 60, wish = { course: niche.a, want: t > push ? 4 : 0, run: false, yaw: 0, turn: undefined };
    if (!kindling.steer(1 / 60, t > push, wish) && !seen.free) seen.free = t;
    walker.move(1 / 60, wish);
    const beat = kindling.update(1 / 60);
    if (beat) { beats[beat] = t; order.push(beat); }
    body.reset();
    gesture.lead(1 / 60);
    walker.stride(1 / 60);
    gesture.apply(1 / 60);
    body.pose();
    kindling.follow();
    const hand = body.at('handslot.r');
    if (beat === 'lift') seen.reach = Vector3.Distance(hand, at(spots.along).scaleInPlace(FALLEN.tall * 0.42).addInPlace(at(spots.lies)));
    if (beat === 'light') held = kindling.base.clone();
    seen.lantern = Math.min(seen.lantern, body.at('handslot.l').y - LANTERN - y);
    if (before) seen.jump = Math.max(seen.jump, Vector3.Distance(hand, before) * 60);
    before = hand;
    // Une demi-seconde après la fin, tout est dit.
    if (seen.free && kindling.state === 'idle' && t > seen.free + 0.5 && push === Infinity) break;
  }
  return { beats, order, seen, held, kindling, gesture, walker, spots };
}

describe('allumer une veilleuse', () => {
  test('partout dans la ville, d’où qu’il vienne, il va jusqu’au bout', () => {
    let tried = 0;
    for (const niche of NIGHTLIGHTS) for (const far of [1.2, 1.7, 2]) for (const aside of [-0.9, 0, 0.9]) for (const turn of [0, 2.4]) {
      const x = niche.x + Math.sin(niche.a + aside) * far, z = niche.z + Math.cos(niche.a + aside) * far;
      if (room(x, z, true) < 0.62 || far >= REACH) continue;
      tried++;
      const { beats, order, seen, kindling } = kindle(niche, x, z, niche.a + turn), where = `${niche.group}, à ${far} m, ${aside}`;
      expect(beats.rest, where).toBeGreaterThan(0);
      expect(order, `${where} : chaque instant s'annonce, une fois, dans l'ordre`).toEqual(['kneel', 'knee', 'lift', 'light', 'rest', 'rise']);
      expect(seen.free, where).toBeLessThan(3.4);
      expect(seen.reach, `${where} : la main va jusqu'à la bougie`).toBeLessThan(0.04);
      expect(seen.lantern, `${where} : la lanterne ne touche pas le sol`).toBeGreaterThan(0);
      expect(seen.jump, `${where} : la main ne saute pas`).toBeLessThan(9);
      expect(kindling.state).toBe('idle');
    }
    expect(tried).toBeGreaterThan(80);
  }, 30_000);
  test('s’il repart, la bougie retombe où elle était, et il court aussitôt', () => {
    const niche = NIGHTLIGHTS[3]!, z = niche.z + 1.4;
    for (const push of [0.3, 0.9, 1.4, 1.9]) {
      const { beats, seen, kindling, walker, spots } = kindle(niche, niche.x, z, Math.PI, push);
      expect(beats.rest).toBe(0);
      expect(seen.free - push).toBeLessThan(0.05);
      expect(Math.hypot(walker.pos.x - niche.x, walker.pos.z - niche.z)).toBeGreaterThan(3);
      if (beats.lift) expect(Vector3.Distance(kindling.base, at(spots.lies))).toBeLessThan(0.001);
      expect(beats.drop > 0, 'elle ne retombe que s’il la tenait').toBe(beats.lift > 0);
      expect(kindling.state).toBe('idle');
    }
  });
  test('la touche qu’il tenait déjà ne l’interrompt pas', () => expect(kindle(NIGHTLIGHTS[3]!, NIGHTLIGHTS[3]!.x, NIGHTLIGHTS[3]!.z + 1.4, Math.PI, 0).beats.rest).toBeGreaterThan(0));
});

test('il se baisse juste ce qu’il faut', () => {
  expect(stoopFor('stand', 0.4, 1.5)).toBe(0);
  const table = stoopFor('stand', 0.6, 1.3), ground = stoopFor('kneel', 0.4, 0.05);
  expect(table).toBeGreaterThan(0);
  expect(table).toBeLessThan(1);
  expect(ground).toBeGreaterThan(0.7);
});
