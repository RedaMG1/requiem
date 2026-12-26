import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { describe, expect, test } from 'vitest';
import { Pendulum } from '../src/map/pendulum';
import { swingTo } from '../src/map/smooth';

/** La main part, file à 6 m/s, s'arrête net, puis attend. Rend l'angle de la lanterne, en degrés, à chaque dixième de seconde. */
function carry(fps: number, seconds = 5): number[] {
  const p = new Pendulum(0.42, 3.4, 0.6), hand = new Vector3(0, 1.2, 0), seen: number[] = [], gone = (t: number) => (t > 0 ? 6 * (t - (1 - Math.exp(-12 * t)) / 12) : 0);
  for (let i = 0; i <= seconds * fps; i++) {
    hand.z = gone(i / fps - 0.5) - gone(i / fps - 2.5);
    const way = p.update(1 / fps, hand);
    if (i % (fps / 10) === 0) seen.push((Math.atan2(way.z, -way.y) * 180) / Math.PI);
  }
  return seen;
}

describe('la lanterne pend comme un vrai poids', () => {
  const at = carry(60);
  test('elle traîne au départ, file devant à l’arrêt, et ne s’envole pas', () => {
    expect(Math.min(...at.slice(5, 9))).toBeLessThan(-12);
    expect(Math.max(...at.slice(25, 30))).toBeGreaterThan(12);
    expect(Math.max(...at.map(Math.abs))).toBeLessThan(35);
  });
  test('à allure égale elle pend droit, et après l’arrêt elle se calme', () => {
    expect(Math.abs(at[24]!)).toBeLessThan(4);
    expect(Math.abs(at[45]!)).toBeLessThan(2);
  });
  test('le même balancement à 30 et à 120 images par seconde', () => {
    const slow = carry(30), fast = carry(120);
    slow.forEach((angle, i) => expect(Math.abs(angle - fast[i]!)).toBeLessThan(5));
  });
  test('déplacée d’un coup, elle ne vole pas derrière', () => {
    const p = new Pendulum(0.42, 3.4, 0.6);
    p.update(1 / 60, new Vector3(0, 1, 0));
    expect(p.update(1 / 60, new Vector3(0, 1, 40)).y).toBeCloseTo(-1);
  });
});

test('un ressort souple : le même mouvement à 30 et à 144 images par seconde, et il finit par se poser', () => {
  const run = (fps: number, seconds: number) => { const s = { value: 0, speed: 0 }; for (let i = 0; i < seconds * fps; i++) swingTo(s, 1, 14, 0.4, 1 / fps); return s.value; };
  expect(run(30, 0.3)).toBeCloseTo(run(150, 0.3), 5);
  expect(run(60, 3)).toBeCloseTo(1, 3);
});
