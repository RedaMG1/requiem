import { expect, test } from 'vitest';
import { runFight, type Profile } from '../src/dev/bot';

const FIGHTS = 500;

function summary(profile: Profile) {
  const runs = Array.from({ length: FIGHTS }, (_, seed) => runFight(seed + 1, profile));
  const wins = runs.filter(r => r.won);
  const minutes = wins.map(r => r.ms / 60000).sort((a, b) => a - b);
  return { rate: wins.length / FIGHTS, median: minutes[Math.floor(minutes.length / 2)] ?? 0 };
}

test.each([
  ['débutant', { parry: 0.2, perfect: 0.1, dodge: 0.45, jump: 0.5, strike: 0.2 }, 0.1, 0.4],
  ['moyen', { parry: 0.45, perfect: 0.3, dodge: 0.6, jump: 0.75, strike: 0.5 }, 0.6, 0.93],
  ['bon', { parry: 0.7, perfect: 0.5, dodge: 0.75, jump: 0.9, strike: 0.75 }, 0.93, 1],
] as const)('équilibre : %s', (name, profile, low, high) => {
  const { rate, median } = summary(profile);
  console.log(`${name.padEnd(9)} ${(rate * 100).toFixed(0).padStart(3)} % de victoires, ${median.toFixed(1)} min de jeu (médiane)`);
  expect(rate).toBeGreaterThanOrEqual(low);
  expect(rate).toBeLessThanOrEqual(high);
  expect(median).toBeGreaterThan(2);
  expect(median).toBeLessThan(4.5);
}, 60000);
