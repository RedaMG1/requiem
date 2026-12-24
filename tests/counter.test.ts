import { describe, expect, test } from 'vitest';
import type { CombatEvent } from '../src/core/combat';
import { HERO_IDS, type DefenseKind, type HeroId } from '../src/core/types';
import { actionTiming, counterTiming } from '../src/data/actions';
import { bossTurn, defend, play, setup } from './helpers';

const damage = (events: CombatEvent[]) => events.filter(e => e.type === 'bossDamaged');
const counters = (events: CombatEvent[]) => events.filter(e => e.type === 'counter');
const total = (events: CombatEvent[]) => damage(events).reduce((sum, e) => sum + e.amount, 0);
type Presses = [number, DefenseKind][];
const GOOD_CHAIN: Presses = [[680, 'parry'], [1180, 'parry'], [2080, 'parry']];
const PERFECT_CHAIN: Presses = [[770, 'parry'], [1270, 'parry'], [2170, 'parry']];

describe('contre-attaque : parer tous les coups d’une attaque', () => {
  test.each(HERO_IDS)('une seule parade sur une Taillade suffit (%s)', hero => {
    const { combat, events } = bossTurn({ attack: 'slash', target: hero });
    defend(combat, [[780, 'parry']]);
    expect(counters(events)).toMatchObject([{ heroes: [hero], perfect: false }]);
    expect(total(events)).toBe(60);
    expect(damage(events).every(e => e.counter && e.by === hero)).toBe(true);
  });
  test('elle part à l’instant même de la parade', () => {
    const { combat } = bossTurn({ attack: 'slash' });
    let at = -1;
    combat.on(e => { if (e.type === 'counter') at = combat.now; });
    defend(combat, [[780, 'parry']]);
    expect(at).toBe(900);
  });
  test('plus il y avait de coups à parer, plus elle fait mal', () => {
    const chain = bossTurn({ attack: 'chain', target: 'colossus' });
    defend(chain.combat, GOOD_CHAIN);
    expect(total(chain.events)).toBe(90);
    const fury = bossTurn({ attack: 'fury', target: 'colossus' }, { bossHp: 600, enraged: true });
    defend(fury.combat, [[580, 'parry'], [1030, 'parry'], [1880, 'parry'], [2330, 'parry'], [3130, 'parry'], [4200, 'jump']]);
    expect(total(fury.events)).toBe(120);
  });
  test('toutes les parades parfaites : contre parfait, dégâts × 1,5', () => {
    const { combat, events } = bossTurn({ attack: 'chain', target: 'duelist' });
    defend(combat, PERFECT_CHAIN);
    expect(counters(events)).toMatchObject([{ perfect: true }]);
    expect(total(events)).toBe(135);
  });
  test('une seule parade ordinaire dans la série : contre simple', () => {
    const { combat, events } = bossTurn({ attack: 'chain', target: 'duelist' });
    defend(combat, [PERFECT_CHAIN[0]!, GOOD_CHAIN[1]!, PERFECT_CHAIN[2]!]);
    expect(counters(events)).toMatchObject([{ perfect: false }]);
  });
  const none: [string, Parameters<typeof bossTurn>[0], Presses][] = [
    ['une esquive', { attack: 'slash' }, [[700, 'dodge']]],
    ['un coup reçu', { attack: 'slash' }, []],
    ['un coup manqué dans la série', { attack: 'chain', target: 'colossus' }, GOOD_CHAIN.slice(0, 2)],
    ['une esquive dans la série', { attack: 'chain', target: 'colossus' }, [GOOD_CHAIN[0]!, GOOD_CHAIN[1]!, [2080, 'dodge']]],
    ['un saut', { attack: 'wave' }, [[1100, 'jump']]],
    ['une Saignée esquivée', { attack: 'pierce' }, [[1200, 'dodge']]],
    ['une Fauche esquivée', { attack: 'sweep' }, [[1250, 'dodge']]],
  ];
  test.each(none)('%s : pas de contre-attaque', (_, wanted, presses) => {
    const { combat, events } = bossTurn(wanted);
    defend(combat, presses);
    expect(counters(events)).toEqual([]);
    expect(damage(events)).toEqual([]);
  });
});

describe('Fauche parée : contre à trois', () => {
  test('chaque héros debout frappe à son tour, pour 40', () => {
    const { combat, events } = bossTurn({ attack: 'sweep' });
    defend(combat, [[1290, 'parry']]);
    expect(counters(events)).toHaveLength(1);
    expect(counters(events)[0]!.heroes).toHaveLength(3);
    expect(damage(events).map(e => e.amount)).toEqual([40, 40, 40]);
    expect(new Set(damage(events).map(e => e.by)).size).toBe(3);
  });
  test('un héros à terre n’y participe pas', () => {
    const { combat, events } = bossTurn({ attack: 'sweep' }, { hp: { mage: 0 } });
    defend(combat, [[1290, 'parry']]);
    expect(damage(events).map(e => e.by).sort()).toEqual(['colossus', 'duelist']);
  });
  test('parfaite : 60 chacun', () => {
    const { combat, events } = bossTurn({ attack: 'sweep' });
    defend(combat, [[1380, 'parry']]);
    expect(damage(events).map(e => e.amount)).toEqual([60, 60, 60]);
  });
});

test('un contre peut achever le boss, une seule fois', () => {
  const { combat, events } = bossTurn({ attack: 'sweep' }, { bossHp: 50 });
  defend(combat, [[1290, 'parry']]);
  combat.advance(5000);
  expect(events.filter(e => e.type === 'victory')).toHaveLength(1);
  expect(total(events)).toBe(50);
});

describe('durées des attaques', () => {
  const actions = HERO_IDS.flatMap(id => (['attack', 'skill', 'ultimate'] as const).map(type => [id, type] as const));
  test.each(actions)('%s, %s : les parts font un tout, les coups se suivent, le retour a sa place', (id, type) => {
    for (const marks of [1, 2, 4]) {
      const { impacts, shares, rings, end } = actionTiming(id, type, marks);
      expect(shares.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
      expect(shares).toHaveLength(impacts.length);
      for (let i = 1; i < impacts.length; i++) expect(impacts[i]! - impacts[i - 1]!).toBeGreaterThanOrEqual(120);
      expect(rings.length).toBeGreaterThan(0);
      for (const ring of rings) expect(impacts[ring]).toBeDefined();
      expect(end - impacts.at(-1)!).toBeGreaterThanOrEqual(500);
    }
  });
  test.each(HERO_IDS)('contre de %s : il part vite et finit de même', id => {
    const { impacts, shares, end } = counterTiming([id]);
    expect(impacts[0]).toBeLessThanOrEqual(600);
    expect(shares.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    expect(end).toBeLessThanOrEqual(1700);
  });
});

describe('dégâts partagés entre les coups', () => {
  const amounts = (id: HeroId, type: 'attack' | 'skill', marks = 0) => {
    const { combat, events } = setup({ actor: id, ap: { [id]: 9 }, marks });
    play(combat, { type });
    return damage(events).map(e => e.amount);
  };
  test('Taille : 10, 10, puis 20', () => expect(amounts('duelist', 'attack')).toEqual([10, 10, 20]));
  test('Estocade : 84, puis 36', () => expect(amounts('duelist', 'skill')).toEqual([84, 36]));
  test('Hache : 20, puis 30', () => expect(amounts('colossus', 'attack')).toEqual([20, 30]));
  test('Coup de bélier : 66, puis 44', () => expect(amounts('colossus', 'skill')).toEqual([66, 44]));
  test.each([1, 2, 3, 4])('Élan %i : le partage n’ajoute ni ne perd un point de dégât', elan => {
    for (const [type, whole] of [['attack', 40], ['skill', 120]] as const) {
      for (const broken of [false, true]) {
        const { combat, events } = setup({ elan, broken, ap: { duelist: 9 } });
        play(combat, { type });
        expect(total(events)).toBe(Math.round(whole * (1 + elan * 0.25) * (broken ? 1.5 : 1)));
      }
    }
  });
  test('Éclat : 60 par marque, l’une après l’autre', () => {
    expect(amounts('mage', 'skill', 3)).toEqual([60, 60, 60]);
    const { combat } = setup({ actor: 'mage', ap: { mage: 9 }, marks: 3 });
    const seen: number[] = [];
    combat.on(e => { if (e.type === 'bossDamaged') seen.push(combat.state.boss.marks); });
    play(combat, { type: 'skill' });
    expect(seen).toEqual([2, 1, 0]);
  });
  test('seul le dernier dégât d’une attaque est annoncé comme tel', () => {
    const { combat, events } = setup();
    play(combat, { type: 'attack' });
    expect(damage(events).map(e => e.last)).toEqual([false, false, true]);
  });
  test('une attaque ne compte qu’une fois pour les PA et la Rupture', () => {
    const { combat } = setup();
    play(combat, { type: 'attack' });
    expect(combat.state.heroes.duelist.ap).toBe(1);
    expect(combat.state.boss.rupture).toBe(3);
  });
});

describe('frappe juste sur une attaque à plusieurs coups', () => {
  test('le cercle vise dès le départ le coup le plus fort', () => {
    const { combat } = setup();
    combat.command({ type: 'attack' });
    const { impacts, rings } = actionTiming('duelist', 'attack');
    expect(combat.cue).toMatchObject({ side: 'strike', impactAt: impacts[rings[0]!] });
  });
  test('elle ajoute 30 % de toute l’attaque', () => {
    const { combat, events } = setup();
    combat.command({ type: 'attack' });
    const { impacts, rings } = actionTiming('duelist', 'attack');
    combat.advance(impacts[rings[0]!]! - 60);
    combat.strike(combat.now);
    combat.advance(2000);
    expect(damage(events).map(e => e.amount)).toEqual([10, 10, 32]);
    expect(damage(events).map(e => e.timed)).toEqual([false, false, true]);
  });
  test.each([1, 2, 3, 4])('Éclat à %i marques : toute la fenêtre allumée compte', marks => {
    const { impacts, rings } = actionTiming('mage', 'skill', marks);
    for (let lead = 0; lead <= 170; lead += 10) {
      const { combat, events } = setup({ actor: 'mage', ap: { mage: 9 }, marks });
      combat.command({ type: 'skill' });
      combat.advance(impacts[rings[0]!]! - lead - 1);
      combat.strike(combat.now + 1);
      expect(events.filter(e => e.type === 'strike'), `${lead} ms avant`).toMatchObject([{ result: 'armed' }]);
    }
  });
  test('appuyer sur les premiers coups ne gâche pas le dernier', () => {
    const { combat, events } = setup();
    combat.command({ type: 'attack' });
    const { impacts } = actionTiming('duelist', 'attack');
    for (const impact of impacts) {
      combat.advance(impact - 20 - combat.now);
      combat.strike(combat.now);
    }
    combat.advance(2000);
    expect(events.filter(e => e.type === 'strike')).toMatchObject([{ result: 'armed' }]);
  });
});
