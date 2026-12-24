import { beforeAll, describe, expect, test } from 'vitest';
import { ACROSS, BACK_ACROSS, CHOP, clipSecond, CUT_DOWN, DIAGONAL, STAB, SWEEP, type Move } from '../src/scene/choreography';
import { SLAM, SPIN, THRUST } from '../src/scene/director';
import { bladePath, type Tip } from './blade';

type Paths = Awaited<ReturnType<typeof bladePath>>;
let paths: Record<'duelist' | 'colossus' | 'boss', Paths>;
beforeAll(async () => {
  paths = { duelist: await bladePath('duelist', 1.6), colossus: await bladePath('colossus', 1.5), boss: await bladePath('boss', 1.8) };
});
const near = (path: Tip[], t: number) => path[Math.min(path.length - 1, Math.max(0, Math.round(t * 60)))]!;

describe('au moment des dégâts, la lame est sur la cible', () => {
  test.each<[string, keyof typeof paths, Move]>([
    ['entaille diagonale', 'duelist', DIAGONAL], ['entaille horizontale', 'duelist', ACROSS], ['entaille en retour', 'duelist', BACK_ACROSS],
    ['coup plongeant', 'duelist', CUT_DOWN], ['estoc', 'duelist', STAB],
    ['hache qui s’abat', 'colossus', CHOP], ['fauchée', 'colossus', SWEEP],
    ['diagonale du boss', 'boss', DIAGONAL], ['horizontale du boss', 'boss', ACROSS], ['retour du boss', 'boss', BACK_ACROSS], ['hache du boss', 'boss', CHOP],
    ['taillade du boss', 'boss', SWEEP], ['fauche', 'boss', SPIN], ['saignée', 'boss', THRUST], ['coup au sol', 'boss', SLAM],
  ])('%s', (_, model, move) => {
    const path = paths[model](move.clip);
    const tip = near(path, move.contact);
    const furthest = Math.max(...path.map(p => p.z));
    // Devant, à au moins huit dixièmes de sa plus grande portée, et déjà redescendue.
    expect(tip.z).toBeGreaterThan(furthest * 0.8);
    expect(tip.y).toBeLessThan(1.6);
  });
});

test('deux entailles qui se suivent partent chacune de leur côté', () => {
  const across = (move: Move) => {
    const path = paths.duelist(move.clip);
    const [before, after] = [-0.05, 0.05].map(d => near(path, clipSecond(move, 500 + d * 1000, 500)));
    return Math.sign(after!.x - before!.x);
  };
  expect(across(DIAGONAL)).toBe(across(ACROSS));
  expect(across(BACK_ACROSS)).toBe(-across(DIAGONAL));
});
test('le retour part d’où la première entaille a fini', () => {
  const end = near(paths.duelist(DIAGONAL.clip), clipSecond(DIAGONAL, 900, 500));
  const start = near(paths.duelist(BACK_ACROSS.clip), clipSecond(BACK_ACROSS, 0, 500));
  expect(Math.hypot(end.x - start.x, end.z - start.z)).toBeLessThan(0.9);
});
