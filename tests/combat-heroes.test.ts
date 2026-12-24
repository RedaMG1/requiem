import { describe, expect, test } from 'vitest';
import { play, setup } from './helpers';

test('le combat s’ouvre sur la duelliste, six tours affichés', () => {
  const { combat, events } = setup();
  expect(combat.state).toMatchObject({ status: 'hero', actor: 'duelist', potions: 3, elan: 0 });
  expect(combat.state.order).toEqual(['duelist', 'boss', 'mage', 'colossus', 'boss', 'duelist']);
  expect(events).toEqual([{ type: 'turn', actor: 'duelist' }]);
});

describe('duelliste', () => {
  test('attaque : 40 dégâts et 1 PA', () => {
    const { combat } = setup();
    play(combat, { type: 'attack' });
    expect(combat.state.boss.hp).toBe(1960);
    expect(combat.state.heroes.duelist.ap).toBe(1);
  });
  test('les dégâts tombent à l’impact, pas à l’appui', () => {
    const { combat } = setup();
    combat.command({ type: 'attack' });
    combat.advance(599);
    expect(combat.state.boss.hp).toBe(2000);
    combat.advance(1);
    expect(combat.state.boss.hp).toBe(1960);
  });
  test('Élan 2 : 60 dégâts, puis l’Élan est dépensé', () => {
    const { combat } = setup({ elan: 2 });
    play(combat, { type: 'attack' });
    expect(combat.state.boss.hp).toBe(1940);
    expect(combat.state.elan).toBe(0);
  });
  test('Estocade à Élan 4 : 240 dégâts et 3 PA dépensés', () => {
    const { combat } = setup({ elan: 4, ap: { duelist: 5 } });
    play(combat, { type: 'skill' });
    expect(combat.state.boss.hp).toBe(1760);
    expect(combat.state.heroes.duelist.ap).toBe(2);
  });
  test('compétence refusée à 2 PA', () => {
    const { combat } = setup({ ap: { duelist: 2 } });
    expect(combat.can({ type: 'skill' })).toBe(false);
    expect(combat.command({ type: 'skill' })).toBe(false);
    expect(combat.state.status).toBe('hero');
  });
  test('les PA plafonnent à 9', () => {
    const { combat } = setup({ ap: { duelist: 9 } });
    play(combat, { type: 'attack' });
    expect(combat.state.heroes.duelist.ap).toBe(9);
  });
});

describe('mage', () => {
  test('attaque : 25 dégâts et une marque', () => {
    const { combat } = setup({ actor: 'mage' });
    play(combat, { type: 'attack' });
    expect(combat.state.boss).toMatchObject({ hp: 1975, marks: 1 });
  });
  test('quatre marques au plus', () => {
    const { combat } = setup({ actor: 'mage', marks: 4 });
    play(combat, { type: 'attack' });
    expect(combat.state.boss.marks).toBe(4);
  });
  test('Éclat à 3 marques : 180 dégâts, marques effacées', () => {
    const { combat } = setup({ actor: 'mage', marks: 3, ap: { mage: 3 } });
    play(combat, { type: 'skill' });
    expect(combat.state.boss).toMatchObject({ hp: 1820, marks: 0 });
  });
  test('Éclat sans marque : refusé', () => {
    const { combat } = setup({ actor: 'mage', ap: { mage: 5 } });
    expect(combat.can({ type: 'skill' })).toBe(false);
  });
});

describe('colosse', () => {
  test('bélier : 110 dégâts et prochain tour du boss repoussé', () => {
    const attack = setup({ actor: 'colossus', ap: { colossus: 3 } }).combat;
    const ram = setup({ actor: 'colossus', ap: { colossus: 3 } }).combat;
    attack.command({ type: 'attack' });
    ram.command({ type: 'skill' });
    attack.advance(1000);
    ram.advance(1000);
    expect(ram.state.boss.hp).toBe(1890);
    expect(attack.state.order.slice(1, 4)).toEqual(['duelist', 'boss', 'mage']);
    expect(ram.state.order.slice(1, 4)).toEqual(['duelist', 'mage', 'boss']);
  });
  test('rempart : coûte 1 PA et prend le tour', () => {
    const { combat } = setup({ actor: 'colossus', ap: { colossus: 1 } });
    expect(play(combat, { type: 'guard' })).toBe(true);
    expect(combat.state.guarding).toBe(true);
    expect(combat.state.heroes.colossus.ap).toBe(0);
  });
  test('rempart refusé sans PA, déjà levé, ou pour un autre héros', () => {
    expect(setup({ actor: 'colossus' }).combat.can({ type: 'guard' })).toBe(false);
    expect(setup({ actor: 'colossus', ap: { colossus: 5 }, guarding: true }).combat.can({ type: 'guard' })).toBe(false);
    expect(setup({ actor: 'mage', ap: { mage: 5 } }).combat.can({ type: 'guard' })).toBe(false);
  });
});

describe('soin et relèvement', () => {
  test('le soin plafonne et consomme une fiole', () => {
    const { combat, events } = setup({ hp: { duelist: 80 } });
    play(combat, { type: 'heal', target: 'duelist' });
    expect(combat.state.heroes.duelist.hp).toBe(100);
    expect(combat.state.potions).toBe(2);
    expect(events).toContainEqual({ type: 'healed', hero: 'duelist', amount: 20 });
  });
  test('soin refusé : à terre, vie pleine, ou plus de fiole', () => {
    expect(setup({ hp: { mage: 0 } }).combat.can({ type: 'heal', target: 'mage' })).toBe(false);
    expect(setup().combat.can({ type: 'heal', target: 'mage' })).toBe(false);
    expect(setup({ hp: { mage: 10 }, potions: 0 }).combat.can({ type: 'heal', target: 'mage' })).toBe(false);
  });
  test.each([['mage', 32], ['colossus', 64]] as const)('relever %s : %i PV', (hero, hp) => {
    const { combat } = setup({ hp: { [hero]: 0 } });
    play(combat, { type: 'revive', target: hero });
    expect(combat.state.heroes[hero].hp).toBe(hp);
  });
  test('un héros relevé rejoue', () => {
    const { combat } = setup({ hp: { mage: 0 } });
    expect(combat.state.order).not.toContain('mage');
    combat.command({ type: 'revive', target: 'mage' });
    combat.advance(1000);
    expect(combat.state.order).toContain('mage');
  });
  test('relever un héros debout : refusé', () => {
    expect(setup().combat.can({ type: 'revive', target: 'mage' })).toBe(false);
  });
});

test('double appui sur Attaque : un seul ordre accepté', () => {
  const { combat, events } = setup();
  expect(combat.command({ type: 'attack' })).toBe(true);
  expect(combat.command({ type: 'attack' })).toBe(false);
  combat.advance(1200);
  expect(combat.state.boss.hp).toBe(1960);
  expect(events.filter(e => e.type === 'heroAction')).toHaveLength(1);
});

test('se désabonner arrête les événements', () => {
  const { combat } = setup();
  let count = 0;
  const off = combat.on(() => count++);
  off();
  combat.command({ type: 'attack' });
  expect(count).toBe(0);
});
