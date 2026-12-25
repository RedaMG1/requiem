import { beforeAll, describe, expect, test } from 'vitest';
import { actionTiming, counterTiming } from '../src/data/actions';
import { BOSS_ATTACKS, type BossAttackId } from '../src/data/boss';
import { BOSS_CLIPS, BOSS_MOVES, COUPERET, LUNGE, wholeSecond } from '../src/scene/bossMoves';
import { CHOP, SWEEP, WHOLE, type Move } from '../src/scene/choreography';
import { WAVE_TRAVEL_MS } from '../src/scene/clipSync';
import { ACTORS } from '../src/scene/engine';
import { CHOP as HIGH, CUT, LOW, POKE } from '../src/prologue/scenes/day';
import { bladePath, fitOf, rigPath, type Tip } from './blade';

type Paths = Awaited<ReturnType<typeof bladePath>>;
let paths: Record<'duelist' | 'colossus', Paths>;
beforeAll(async () => {
  paths = { duelist: await bladePath('duelist', 1.4), colossus: await bladePath('colossus', 1.5) };
});
const near = (path: Tip[], t: number) => path[Math.min(path.length - 1, Math.max(0, Math.round(t * 60)))]!;

describe('au moment des dégâts, la lame est sur la cible', () => {
  test.each<[string, keyof typeof paths, Move]>([
    ['hache qui s’abat', 'colossus', CHOP], ['fauchée', 'colossus', SWEEP],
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

describe('les attaques du frère, à la lame brisée', () => {
  /** De son poing au bout de ce qu'il reste de lame, puis de l'épée entière, la nuit du prologue. */
  const BROKEN = 0.75, FULL = 1.47;
  /** Où commence la robe du Veilleur, vue de lui, au moment du coup. */
  const ROBE = 1.6;
  test.each([
    ['Taille', WHOLE.attack.sides, actionTiming('duelist', 'attack'), BROKEN], ['Estocade', WHOLE.skill.sides, actionTiming('duelist', 'skill'), BROKEN],
    ['Danse', WHOLE.ultimate.sides, actionTiming('duelist', 'ultimate'), BROKEN], ['Contre', WHOLE.counter.sides, counterTiming(['duelist']), BROKEN],
    ['Assaut', [1, -1], { impacts: [560, 800], end: 1650 }, FULL],
  ] as const)('%s : mêmes instants que la Duelliste, lame devant et du bon côté', async (clip, sides, { impacts, end }, reach) => {
    const path = (await bladePath('brother', reach))(clip);
    expect(path.at(-1)!.t).toBeCloseTo(end / 1000, 1);
    impacts.forEach((ms, i) => {
      const tip = near(path, ms / 1000);
      expect(tip.z).toBeGreaterThan(ROBE);
      expect(Math.abs(tip.x)).toBeLessThan(0.45);
      expect(tip.y).toBeLessThan(1.9);
      const across = near(path, ms / 1000 + 0.034).x - near(path, ms / 1000 - 0.034).x;
      expect(Math.abs(across) > 0.6 ? Math.sign(across) : 0).toBe(sides[i]);
    });
  });
  test.each(['Garde', 'Parade', 'Taille', 'Estocade', 'Danse', 'Contre', 'Assaut'])('%s : les pieds touchent le sol sans s’y enfoncer, et ceux qui sont posés ne glissent pas', async clip => {
    const at = await rigPath('brother');
    for (const side of ['l', 'r']) {
      const toes = at(clip, `toes.${side}`);
      for (const [i, { t, x, y, z }] of toes.entries()) {
        expect(y).toBeGreaterThan(-0.08);
        const next = toes[i + 1];
        // Posé à plat deux images de suite : il ne bouge plus. Pendant la course de l'assaut, c'est le corps qui avance au-dessus de lui.
        if (next && !(clip === 'Assaut' && t < 0.4) && y < toes[0]!.y + 0.004 && next.y < toes[0]!.y + 0.004) expect(Math.hypot(next.x - x, next.z - z)).toBeLessThan(0.055);
      }
    }
  });
});

test.each([['haut', HIGH, 0], ['travers', CUT, 1], ['pointe', POKE, 0], ['balayage', LOW, 1]] as const)('la petite, coup %s : le bâton rencontre celui de son frère', async (kind, { clip, contact }, side) => {
  const path = (await bladePath('sister', 0.91))(clip);
  const tip = near(path, contact);
  // Il se tient à deux unités : les bâtons se croisent un peu avant lui.
  expect(tip.z).toBeGreaterThan(1.35);
  expect(Math.abs(tip.x)).toBeLessThan(0.3);
  expect(tip.y).toBeLessThan(kind === 'balayage' ? 0.5 : 1.45);
  const across = near(path, contact + 0.034).x - near(path, contact - 0.034).x;
  expect(Math.abs(across) > 0.5 ? Math.sign(across) : 0).toBe(side);
});

describe('les attaques du Veilleur, à ses mesures en scène', () => {
  const { scale } = ACTORS.boss;
  /** Sa lame, de la garde à la pointe, dans les unités de son modèle. */
  const BLADE = { from: 0.62, tip: 3.42 };
  /** Un héros debout : hauteur de ses genoux et de sa tête. */
  const HERO = { low: 0.7, high: 2.6 };
  let at: Awaited<ReturnType<typeof rigPath>>;
  beforeAll(async () => { at = await rigPath('boss', fitOf(ACTORS.boss)); });
  const second = (path: Tip[], t: number) => path[Math.min(path.length - 1, Math.round(t * 60))]!;
  /** Du tranchant au corps du héros, au plus près, en unités du jeu. */
  const gap = (base: Tip, tip: Tip, far: number) => {
    let best = Infinity;
    for (let s = 0; s <= 1; s += 0.01) {
      const [x, y, z] = [base.x + (tip.x - base.x) * s, base.y + (tip.y - base.y) * s, base.z + (tip.z - base.z) * s].map(v => v * scale) as [number, number, number];
      best = Math.min(best, Math.hypot(x, z - far, Math.max(0, y - HERO.high, HERO.low - y)));
    }
    return best;
  };
  const moves = Object.entries(BOSS_MOVES) as [BossAttackId, (typeof BOSS_MOVES)[BossAttackId]][];

  test.each(moves)('%s : la lame est sur la cible à chaque coup, et part du bon côté', (id, { clip, contacts, sides, reach }) => {
    const { hits } = BOSS_ATTACKS[id];
    expect(contacts).toEqual(hits.map(h => (h.kind === 'wave' ? h.at - WAVE_TRAVEL_MS : h.at) / 1000));
    const [base, tip] = [at(clip, 'handslot.r', BLADE.from), at(clip, 'handslot.r', BLADE.tip)];
    // Il finit son geste au moment où il a regagné sa place.
    expect(tip.at(-1)!.t).toBeCloseTo(contacts.at(-1)! + 0.9, 1);
    contacts.forEach((t, i) => {
      const [a, b] = [second(base, t), second(tip, t)];
      if (hits[i]!.kind === 'wave') {
        // La pointe est dans la pierre, pas la garde.
        expect(b.y).toBeLessThan(0);
        expect(a.y).toBeGreaterThan(0.2);
      } else expect(gap(a, b, reach - LUNGE)).toBeLessThan(0.35);
      const across = second(tip, t + 0.034).x - second(tip, t - 0.034).x;
      expect(Math.abs(across) > 0.8 ? Math.sign(across) : 0).toBe(sides[i]);
    });
  });
  test.each(moves)('%s : la lame est tenue, puis part toujours au même moment', (_, { clip, contacts }) => {
    const tip = at(clip, 'handslot.r', BLADE.tip);
    contacts.forEach((t, i) => {
      const fastest = Math.max(...tip.filter(p => p.t > t - 0.2 && p.t < t + 0.03).map(p => p.speed));
      // Tenue : le deuxième coup d'une paire, lui, enchaîne sans attendre.
      if (i === 0 || t - contacts[i - 1]! > 0.6) expect(second(tip, t - 0.23).speed).toBeLessThan(fastest * 0.2);
      expect(second(tip, t - 0.1).speed).toBeGreaterThan(fastest * 0.35);
    });
  });
  test('le dernier coup du prologue tombe sur le frère', () => {
    const [t] = COUPERET.contacts;
    expect(gap(second(at(COUPERET.clip, 'handslot.r', BLADE.from), t!), second(at(COUPERET.clip, 'handslot.r', BLADE.tip), t!), COUPERET.reach - 0.3)).toBeLessThan(0.35);
  });
  test('chaque attaque part de la garde et y revient, sans saut', () => {
    const rest = at(BOSS_CLIPS.idle, 'handslot.r', BLADE.tip)[0]!;
    for (const [, { clip }] of moves) {
      const tip = at(clip, 'handslot.r', BLADE.tip);
      for (const end of [tip[0]!, tip.at(-1)!]) expect(Math.hypot(end.x - rest.x, end.y - rest.y, end.z - rest.z)).toBeLessThan(0.06);
    }
  });
  test.each(Object.values(BOSS_CLIPS))('%s : aucun à-coup dans la course de la lame', clip => {
    const tip = at(clip, 'handslot.r', BLADE.tip);
    // Un choc commence d'un coup : on ne juge que la suite.
    for (let i = 3; i < tip.length; i++) expect(Math.abs(tip[i]!.speed - tip[i - 1]!.speed)).toBeLessThan(40);
  });
});

test('un geste plus long que le sien : l’élan s’étire, le coup garde sa vitesse', () => {
  const move = { contacts: [0.9] };
  let last = 0;
  for (let t = 0; t <= 1100; t += 10) {
    const now = wholeSecond(t, [1100], move);
    expect(now).toBeGreaterThanOrEqual(last);
    if (t > 620) expect(now - last).toBeCloseTo(0.01, 4);
    last = now;
  }
  expect(last).toBeCloseTo(0.9, 4);
  expect(wholeSecond(450, [900], move)).toBeCloseTo(0.45, 4);
});
