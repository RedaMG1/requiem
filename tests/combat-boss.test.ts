import { describe, expect, test } from 'vitest';
import { chooseAttack } from '../src/core/bossAi';
import { createRng } from '../src/core/rng';
import type { BossAttackId } from '../src/data/boss';
import { DIFFICULTIES } from '../src/data/difficulty';
import { bossTurn, defend, play, setup } from './helpers';

const types = (events: { type: string }[]) => events.map(e => e.type);

describe('taillade', () => {
  test('sans défense : 50 dégâts à la cible seulement', () => {
    const { combat } = bossTurn({ attack: 'slash', target: 'colossus' });
    defend(combat);
    expect(combat.state.heroes.colossus.hp).toBe(110);
    expect(combat.state.heroes.duelist.hp).toBe(100);
    expect(combat.state.stats).toMatchObject({ hit: 1, parried: 0 });
  });
  test('parée : 0 dégât, 1 PA, et 1 Élan pour la duelliste', () => {
    const { combat } = bossTurn({ attack: 'slash', target: 'duelist' });
    defend(combat, [[820, 'parry']]);
    expect(combat.state.heroes.duelist).toMatchObject({ hp: 100, ap: 1 });
    expect(combat.state.elan).toBe(1);
    expect(combat.state.stats.parried).toBe(1);
  });
  test('parée par la mage : 1 PA, pas d’Élan, pas de contre-attaque', () => {
    const { combat, events } = bossTurn({ attack: 'slash', target: 'mage' });
    defend(combat, [[820, 'parry']]);
    expect(combat.state.heroes.mage.ap).toBe(1);
    expect(combat.state.elan).toBe(0);
    expect(types(events)).not.toContain('counter');
  });
  test('esquivée : 0 dégât, rien gagné', () => {
    const { combat } = bossTurn({ attack: 'slash', target: 'duelist' });
    defend(combat, [[700, 'dodge']]);
    expect(combat.state.heroes.duelist).toMatchObject({ hp: 100, ap: 0 });
    expect(combat.state.stats.dodged).toBe(1);
  });
  test('l’Élan plafonne à 4', () => {
    const { combat } = bossTurn({ attack: 'slash', target: 'duelist' }, { elan: 4 });
    defend(combat, [[820, 'parry']]);
    expect(combat.state.elan).toBe(4);
  });
  test('chaque appui est annoncé avec son résultat', () => {
    const { combat, events } = bossTurn({ attack: 'slash', target: 'mage' });
    defend(combat, [[300, 'parry'], [820, 'parry']]);
    expect(events).toContainEqual({ type: 'press', heroes: ['mage'], kind: 'parry', result: 'early', offsetMs: -600 });
    expect(events).toContainEqual({ type: 'press', heroes: ['mage'], kind: 'parry', result: 'armed', offsetMs: -80 });
  });
});

test('la parade est annoncée à l’impact, à la milliseconde près', () => {
  const { combat } = bossTurn({ attack: 'slash' });
  let at = -1;
  combat.on(e => { if (e.type === 'hitResolved') at = combat.now; });
  combat.advance(850);
  combat.press('parry', 850);
  combat.advance(500);
  expect(at).toBe(900);
});

describe('enchaînement', () => {
  const PARRY_ALL: [number, 'parry'][] = [[720, 'parry'], [1220, 'parry'], [2120, 'parry']];

  test('tout paré : contre-attaque de 80', () => {
    const { combat, events } = bossTurn({ attack: 'chain', target: 'colossus' });
    defend(combat, PARRY_ALL);
    expect(combat.state.heroes.colossus).toMatchObject({ hp: 160, ap: 3 });
    expect(combat.state.boss.hp).toBe(1920);
    expect(events).toContainEqual({ type: 'bossDamaged', amount: 80, by: 'colossus', counter: true, timed: false });
  });
  test('deux parades sur trois : pas de contre-attaque', () => {
    const { combat, events } = bossTurn({ attack: 'chain', target: 'colossus' });
    defend(combat, PARRY_ALL.slice(0, 2));
    expect(combat.state.heroes.colossus.hp).toBe(130);
    expect(types(events)).not.toContain('counter');
  });
  test('deux parades et une esquive : pas de contre-attaque', () => {
    const { combat, events } = bossTurn({ attack: 'chain', target: 'colossus' });
    defend(combat, [[720, 'parry'], [1220, 'parry'], [2120, 'dodge']]);
    expect(types(events)).not.toContain('counter');
  });
  test('cible à terre au 2e coup : le 3e est annulé et le tour se termine', () => {
    const { combat, events } = bossTurn({ attack: 'chain', target: 'mage' }, { hp: { mage: 45 } });
    defend(combat);
    expect(combat.state.heroes.mage.hp).toBe(0);
    expect(events.filter(e => e.type === 'hitResolved')).toHaveLength(2);
    expect(events).toContainEqual({ type: 'down', hero: 'mage' });
    expect(combat.now).toBeLessThan(2200);
    expect(combat.state.order).not.toContain('mage');
  });
});

describe('onde', () => {
  test('sautée : personne n’est touché, un seul appui', () => {
    const { combat, event } = bossTurn({ attack: 'wave' });
    expect(event.targets).toHaveLength(3);
    defend(combat, [[1100, 'jump']]);
    expect(Object.values(combat.state.heroes).map(h => h.hp)).toEqual([100, 160, 80]);
    expect(combat.state.stats.jumped).toBe(1);
  });
  test('ratée : 45 dégâts à chacun', () => {
    const { combat } = bossTurn({ attack: 'wave' });
    defend(combat);
    expect(Object.values(combat.state.heroes).map(h => h.hp)).toEqual([55, 115, 35]);
    expect(combat.state.stats.hit).toBe(1);
  });
  test('ne vise pas un héros à terre', () => {
    const { event } = bossTurn({ attack: 'wave' }, { hp: { mage: 0 } });
    expect(event.targets).toEqual(['duelist', 'colossus']);
  });
});

describe('rempart', () => {
  test('le colosse prend le coup d’un allié, une seule fois', () => {
    const { combat, event } = bossTurn({ attack: 'slash', redirected: true }, { guarding: true });
    expect(event.targets).toEqual(['colossus']);
    defend(combat);
    expect(combat.state.heroes).toMatchObject({ colossus: { hp: 110 }, duelist: { hp: 100 }, mage: { hp: 80 } });
    expect(combat.state.guarding).toBe(false);
  });
  test('conservé si le colosse était déjà visé', () => {
    const { combat } = bossTurn({ attack: 'slash', target: 'colossus', redirected: false }, { guarding: true });
    defend(combat);
    expect(combat.state.guarding).toBe(true);
  });
  test('perdu si le colosse tombe', () => {
    const { combat } = bossTurn({ attack: 'wave' }, { guarding: true, hp: { colossus: 20 } });
    defend(combat);
    expect(combat.state.guarding).toBe(false);
  });
});

describe('seconde moitié', () => {
  test('la colère arrive à 1000 PV, une fois, après l’action en cours', () => {
    const { combat, events } = setup({ bossHp: 1020 });
    play(combat, { type: 'attack' });
    expect(combat.state.boss).toMatchObject({ hp: 980, enraged: true });
    expect(combat.state.status).toBe('enrage');
    expect(events.at(-1)).toEqual({ type: 'enrage', endMs: 3000 });
    combat.advance(3000);
    expect(combat.state.status).toBe('boss');
    expect(events.filter(e => e.type === 'enrage')).toHaveLength(1);
  });
  test('fureur : cinq coups parés, une onde sautée, puis la contre-attaque', () => {
    const { combat, events } = bossTurn({ attack: 'fury', target: 'colossus' }, { bossHp: 600, enraged: true });
    defend(combat, [[620, 'parry'], [1070, 'parry'], [1920, 'parry'], [2370, 'parry'], [3170, 'parry'], [4200, 'jump']]);
    expect(combat.state.heroes.colossus).toMatchObject({ hp: 160, ap: 5 });
    expect(combat.state.boss.hp).toBe(520);
    expect(types(events).lastIndexOf('counter')).toBeGreaterThan(types(events).lastIndexOf('hitResolved'));
  });
  test('fureur : cible à terre, l’onde part quand même sur les autres', () => {
    const { combat } = bossTurn({ attack: 'fury', target: 'mage' }, { bossHp: 600, enraged: true, hp: { mage: 20 } });
    defend(combat);
    expect(combat.state.heroes.duelist.hp).toBe(65);
    expect(combat.state.heroes.colossus.hp).toBe(125);
  });
});

describe('fin du combat', () => {
  test('boss tué par une contre-attaque : victoire, plus aucun tour', () => {
    const { combat, events } = bossTurn({ attack: 'chain', target: 'duelist' }, { bossHp: 50 });
    defend(combat, [[720, 'parry'], [1220, 'parry'], [2120, 'parry']]);
    expect(combat.state.status).toBe('victory');
    const count = events.length;
    combat.advance(10000);
    expect(events).toHaveLength(count);
    expect(events.at(-1)).toEqual({ type: 'victory' });
  });
  test('boss tué par un héros : pas de colère, victoire directe', () => {
    const { combat, events } = setup({ bossHp: 30 });
    play(combat, { type: 'attack' });
    expect(combat.state.status).toBe('victory');
    expect(types(events)).not.toContain('enrage');
  });
  test('trois héros à terre : défaite, ordres refusés', () => {
    const { combat, events } = bossTurn({ attack: 'wave' }, { hp: { duelist: 10, colossus: 10, mage: 10 } });
    defend(combat);
    expect(combat.state.status).toBe('defeat');
    expect(events.filter(e => e.type === 'defeat')).toHaveLength(1);
    expect(combat.command({ type: 'attack' })).toBe(false);
  });
  test('le chronomètre s’arrête à la fin', () => {
    const { combat } = setup({ bossHp: 30 });
    play(combat, { type: 'attack' });
    const { elapsedMs } = combat.state.stats;
    combat.advance(5000);
    expect(combat.state.stats.elapsedMs).toBe(elapsedMs);
  });
});

describe('choix des attaques', () => {
  const draw = (enraged: boolean) => {
    const rng = createRng(11);
    const history: BossAttackId[] = [];
    for (let i = 0; i < 1000; i++) history.push(chooseAttack(rng, history, enraged));
    return history;
  };
  test.each([false, true])('jamais trois fois de suite (colère : %s)', enraged => {
    const h = draw(enraged);
    expect(h.some((a, i) => a === h[i + 1] && a === h[i + 2])).toBe(false);
  });
  test('l’enchaînement laisse place à la fureur', () => {
    expect(new Set(draw(false))).toEqual(new Set(['slash', 'chain', 'wave', 'sweep', 'pierce']));
    expect(new Set(draw(true))).toEqual(new Set(['slash', 'fury', 'wave', 'sweep', 'pierce']));
  });
});

test('changer la tolérance pendant une attaque ne bloque pas le combat', () => {
  const { normal } = DIFFICULTIES;
  const before = normal.lateGrace;
  const { combat } = bossTurn({ attack: 'slash' });
  combat.advance(500);
  normal.lateGrace = 150;
  defend(combat);
  normal.lateGrace = before;
  expect(combat.state.status).toBe('hero');
  expect(combat.state.stats.hit).toBe(1);
});
