import { describe, expect, test } from 'vitest';
import { cycleOf, footAt, reachOf } from '../src/map/stride';
import { smoothDamp } from '../src/map/smooth';

describe('la foulée', () => {
  const foot = { z: 0, y: 0, pitch: 0, planted: false };
  test.each([0.6, 1.4, 2.2, 3.4, 4, 4.8, 6.2, 7.3, 8.4])('à %s m/s, le pied posé ne glisse pas', speed => {
    const { seconds } = cycleOf(speed);
    let moved = 0, planted = 0;
    let before: number | null = null;
    for (let t = 0; t < seconds; t += 1 / 240) {
      footAt(t / seconds, speed, foot);
      if (foot.planted && before !== null) { moved = Math.max(moved, Math.abs(foot.z - before + speed / 240)); planted++; }
      before = foot.planted ? foot.z : null;
      expect(foot.y).toBeGreaterThanOrEqual(0);
    }
    expect(planted).toBeGreaterThan(10);
    expect(moved).toBeLessThan(0.002);
  });
  test('rien ne saute, ni pendant un cycle, ni quand on accélère', () => {
    const near = { ...foot };
    for (let v = 0.3; v < 8.5; v += 0.1) for (let p = 0; p < 1; p += 1 / 90) {
      footAt(p, v, foot); footAt((p + 1 / 90) % 1, v, near);
      expect(Math.abs(foot.z - near.z)).toBeLessThan(0.34);
      expect(Math.abs(foot.pitch - near.pitch)).toBeLessThan(0.22);
      footAt(p, v + 0.02, near);
      expect(Math.hypot(foot.z - near.z, foot.y - near.y)).toBeLessThan(0.05);
    }
  });
  test('à l’arrêt, les pieds sont au sol', () => { footAt(0.8, 0, foot); expect(foot.y).toBeCloseTo(0); });
});

test('un amorti arrive sans dépasser, et pareil à 30 ou à 144 images par seconde', () => {
  const run = (fps: number) => { const s = { value: 0, speed: 0 }; let top = 0; for (let t = 0; t < 0.5; t += 1 / fps) { smoothDamp(s, 1, 0.12, 1 / fps); top = Math.max(top, s.value); } return [s.value, top]; };
  const [slow, topSlow] = run(30), [fast] = run(144);
  expect(topSlow!).toBeLessThanOrEqual(1.0001);
  expect(Math.abs(slow! - fast!)).toBeLessThan(0.02);
});

test('la jambe approche de l’extension sans jamais claquer', () => {
  const knee = (wanted: number) => Math.acos(Math.max(-1, Math.min(1, reachOf(wanted, 1.26) / 1.26))) * 2;
  let worst = 0;
  for (let d = 0.6; d < 1.6; d += 0.01) worst = Math.max(worst, Math.abs(knee(d) - knee(d + 0.01)));
  // Un centimètre de plus ne déplie jamais le genou de plus de 3 degrés.
  expect((worst * 180) / Math.PI).toBeLessThan(3);
  expect(reachOf(5, 1.26)).toBeLessThan(1.26);
  expect(reachOf(0.8, 1.26)).toBe(0.8);
});
