import { describe, expect, test } from 'vitest';
import { createMenu } from '../src/ui/menu';
import type { CombatStart } from '../src/core/combat';
import { setup } from './helpers';

test('dans l’aventure, c’est le frère qu’on soigne, pas la Duelliste', () => {
  const { combat } = setup({ hp: { duelist: 20, mage: 20 } });
  const menu = createMenu(combat, 'brother');
  menu.quick('heal');
  expect(menu.view()!.items.map(i => i.label)).toEqual(['Le frère', 'Mage']);
});

function open(start: CombatStart = {}) {
  const { combat, events } = setup(start);
  const menu = createMenu(combat);
  return { combat, events, menu, labels: () => menu.view()!.items.map(i => i.label) };
}

test('duelliste : attaque, compétence, ultime, soin, relever', () => {
  expect(open().labels()).toEqual(['Taille', 'Estocade', 'Danse des lames', 'Soin', 'Relever']);
});
test('le colosse a aussi le rempart', () => {
  expect(open({ actor: 'colossus' }).labels()).toEqual(['Hache', 'Coup de bélier', 'Séisme', 'Rempart', 'Soin', 'Relever']);
});
test('pas de menu pendant le tour du boss', () => {
  expect(open({ actor: 'boss' }).menu.view()).toBeNull();
});

describe('raisons d’un ordre impossible', () => {
  const reason = (start: CombatStart, label: string) => open(start).menu.view()!.items.find(i => i.label === label)?.reason;
  test.each([
    [{}, 'Estocade', '3 PA requis'],
    [{ ap: { duelist: 5 } }, 'Danse des lames', '6 PA requis'],
    [{ actor: 'mage', ap: { mage: 5 } }, 'Éclat', 'Aucune marque posée'],
    [{ actor: 'colossus' }, 'Rempart', '1 PA requis'],
    [{ actor: 'colossus', ap: { colossus: 2 }, guarding: true }, 'Rempart', 'Déjà levé'],
    [{ potions: 0, hp: { mage: 10 } }, 'Soin', 'Plus de fiole'],
    [{}, 'Soin', 'Personne n’est blessé'],
    [{}, 'Relever', 'Personne n’est à terre'],
  ] as [CombatStart, string, string][])('%j %s → %s', (start, label, expected) => {
    expect(reason(start, label)).toBe(expected);
  });
  test('un ordre possible n’a pas de raison', () => {
    expect(reason({}, 'Taille')).toBeNull();
  });
});

describe('navigation', () => {
  test('confirmer lance l’attaque', () => {
    const { menu, combat } = open();
    menu.handle('confirm');
    expect(combat.state.status).toBe('acting');
  });
  test('bas puis confirmer lance la compétence', () => {
    const { menu, events } = open({ ap: { duelist: 3 } });
    menu.handle('down');
    menu.handle('confirm');
    expect(events.at(-1)).toMatchObject({ type: 'heroAction', command: { type: 'skill' } });
  });
  test('la sélection boucle', () => {
    const { menu } = open();
    menu.handle('up');
    expect(menu.view()!.index).toBe(4);
    menu.handle('down');
    expect(menu.view()!.index).toBe(0);
  });
  test('confirmer un ordre grisé ne fait rien', () => {
    const { menu, combat } = open();
    menu.handle('down');
    menu.handle('confirm');
    expect(combat.state.status).toBe('hero');
  });
  test('soigner demande qui, propose les blessés, et revient avec Retour', () => {
    const { menu, combat } = open({ hp: { mage: 20, colossus: 100 } });
    menu.choose(3);
    expect(menu.view()!.items.map(i => i.label)).toEqual(['Colosse', 'Mage']);
    menu.handle('back');
    expect(menu.view()!.items[0]!.label).toBe('Taille');
    menu.choose(3);
    menu.handle('down');
    menu.handle('confirm');
    combat.advance(700);
    expect(combat.state.heroes.mage.hp).toBe(80);
  });
  test('un seul blessé : pas de question inutile', () => {
    const { menu, combat } = open({ hp: { mage: 20 } });
    menu.choose(3);
    expect(combat.state.status).toBe('acting');
  });
  test('la sélection repart en haut au tour suivant', () => {
    const { menu, combat } = open({ actor: 'colossus', ap: { colossus: 3 } });
    menu.handle('down');
    menu.handle('confirm');
    combat.advance(2300);
    expect(combat.state.actor).toBe('duelist');
    expect(menu.view()!.index).toBe(0);
  });
});

describe('ultimes', () => {
  const detail = (start: CombatStart, label: string) => open(start).menu.view()!.items.find(i => i.label === label)?.detail;
  test('le détail compte ce qui le renforce', () => {
    expect(detail({ elan: 2 }, 'Danse des lames')).toBe('4 coups de 83, dépense l’Élan');
    expect(detail({ actor: 'colossus' }, 'Séisme')).toBe('220 dégâts, retarde beaucoup le boss');
    expect(detail({ actor: 'mage', marks: 2 }, 'Requiem')).toBe('220 dégâts, rend 30 PV à l’équipe');
  });
  test('choisir l’ultime le lance', () => {
    const { menu, events } = open({ ap: { duelist: 6 } });
    menu.choose(2);
    expect(events.at(-1)).toMatchObject({ type: 'heroAction', command: { type: 'ultimate' } });
  });
});

describe('touches directes', () => {
  const full: CombatStart = { ap: { duelist: 9, colossus: 9, mage: 9 } };
  test('chaque action a la sienne', () => {
    expect(open({ actor: 'colossus' }).menu.view()!.items.map(i => i.shortcut)).toEqual(['attack', 'skill', 'ultimate', 'guard', 'heal', 'revive']);
  });
  test.each(['attack', 'skill', 'ultimate'] as const)('%s part d’un seul appui', shortcut => {
    const { menu, events } = open(full);
    menu.quick(shortcut);
    expect(events.at(-1)).toMatchObject({ type: 'heroAction', hero: 'duelist', command: { type: shortcut } });
  });
  test('un ordre impossible est montré, avec sa raison, et rien ne part', () => {
    const { menu, combat } = open();
    menu.quick('ultimate');
    expect(combat.state.status).toBe('hero');
    expect(menu.view()!.items[menu.view()!.index]!.reason).toBe('6 PA requis');
  });
  test('une action que ce héros n’a pas : rien ne bouge', () => {
    const { menu } = open();
    menu.quick('guard');
    expect(menu.view()!.index).toBe(0);
  });
  test('soin : les mêmes trois touches choisissent l’allié', () => {
    const { menu, events } = open({ hp: { duelist: 50, colossus: 50, mage: 50 } });
    menu.quick('heal');
    expect(menu.view()!.question).toBe('Soigner qui ?');
    expect(menu.view()!.items.map(i => i.shortcut)).toEqual(['ultimate', 'heal', 'skill']);
    menu.quick('skill');
    expect(events.at(-1)).toMatchObject({ type: 'heroAction', command: { type: 'heal', target: 'mage' } });
  });
  test('soin : la touche d’attaque valide l’allié choisi', () => {
    const { menu, events } = open({ hp: { duelist: 50, colossus: 50 } });
    menu.quick('heal');
    menu.handle('down');
    menu.quick('attack');
    expect(events.at(-1)).toMatchObject({ command: { type: 'heal', target: 'colossus' } });
  });
});
