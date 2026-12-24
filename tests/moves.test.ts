import { beforeAll, describe, expect, test } from 'vitest';
import { actionTiming, counterTiming } from '../src/data/actions';
import { BACK_ACROSS, CHOP, clipSecond, DIAGONAL, SWEEP, WHOLE, type Move } from '../src/scene/choreography';
import { SLAM, SPIN, THRUST } from '../src/scene/director';
import { bladePath, type Tip } from './blade';

type Paths = Awaited<ReturnType<typeof bladePath>>;
let paths: Record<'duelist' | 'colossus' | 'boss', Paths>;
beforeAll(async () => {
  paths = { duelist: await bladePath('duelist', 1.4), colossus: await bladePath('colossus', 1.5), boss: await bladePath('boss', 1.8) };
});
const near = (path: Tip[], t: number) => path[Math.min(path.length - 1, Math.max(0, Math.round(t * 60)))]!;

describe('au moment des dégâts, la lame est sur la cible', () => {
  test.each<[string, keyof typeof paths, Move]>([
    ['hache qui s’abat', 'colossus', CHOP], ['fauchée', 'colossus', SWEEP],
    ['diagonale du boss', 'boss', DIAGONAL], ['retour du boss', 'boss', BACK_ACROSS], ['hache du boss', 'boss', CHOP],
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

describe('les attaques d’un seul tenant de la Duelliste', () => {
  test.each([
    ['Taille', WHOLE.attack, actionTiming('duelist', 'attack')], ['Estocade', WHOLE.skill, actionTiming('duelist', 'skill')],
    ['Danse', WHOLE.ultimate, actionTiming('duelist', 'ultimate')], ['Contre', WHOLE.counter, counterTiming(['duelist'])],
  ] as const)('%s : aussi longue que le tour, et la lame passe devant à chaque coup, du bon côté', (name, { clip, sides }, { impacts, end }) => {
    expect(clip).toBe(name);
    expect(sides).toHaveLength(impacts.length);
    const path = paths.duelist(clip);
    expect(path.at(-1)!.t).toBeCloseTo(end / 1000, 1);
    const furthest = Math.max(...path.map(p => p.z));
    impacts.forEach((ms, i) => {
      const tip = near(path, ms / 1000);
      expect(tip.z).toBeGreaterThan(furthest * 0.85);
      const across = near(path, ms / 1000 + 0.034).x - near(path, ms / 1000 - 0.034).x;
      // Une lame qui traverse a un côté ; un estoc ou un coup d'en haut n'en a pas.
      expect(Math.abs(across) > 0.6 ? Math.sign(across) : 0).toBe(sides[i]);
    });
  });
});

test('deux entailles du boss qui se suivent partent chacune de leur côté', () => {
  const across = (move: Move) => {
    const path = paths.boss(move.clip);
    const [before, after] = [-0.05, 0.05].map(d => near(path, clipSecond(move, 500 + d * 1000, 500)));
    return Math.sign(after!.x - before!.x);
  };
  expect(across(BACK_ACROSS)).toBe(-across(DIAGONAL));
});
test('le retour part d’où la première entaille a fini', () => {
  const end = near(paths.boss(DIAGONAL.clip), clipSecond(DIAGONAL, 900, 500));
  const start = near(paths.boss(BACK_ACROSS.clip), clipSecond(BACK_ACROSS, 0, 500));
  expect(Math.hypot(end.x - start.x, end.z - start.z)).toBeLessThan(1);
});
