// @vitest-environment jsdom
import { beforeEach, expect, test } from 'vitest';
import { currentStep, MISSION, type Progress } from '../src/data/mission';
import { createMission } from '../src/map/mission';
import { ALTARS } from '../src/map/plan';

const none = ALTARS.map(() => false), all = ALTARS.map(() => true);
const at = (change: Partial<Progress> = {}): Progress => ({ told: false, flames: none, gate: false, ...change });
const some = ALTARS.map((_, i) => i === 1);

test('l’étape suit la partie : la route, les flammes, puis la cathédrale', () => {
  expect(currentStep(at())).toBe(0);
  expect(currentStep(at({ told: true }))).toBe(1);
  expect(currentStep(at({ flames: some }))).toBe(1);
  expect(currentStep(at({ flames: all, gate: true }))).toBe(2);
});

test('la dernière étape reste, même si sa condition est remplie', () => {
  expect(currentStep(at({ gate: true }), { goal: '', steps: [{ text: '', done: () => true }] })).toBe(0);
});

test('au départ, il ne parle ni de la grille ni des flammes : le joueur ne les a pas encore vues', () => {
  expect(MISSION.steps[0]!.text).not.toMatch(/grille|flamme/);
});

test('chaque texte tient dans le panneau et se lit d’un coup d’œil', () => {
  expect(MISSION.goal.length).toBeLessThanOrEqual(40);
  for (const { text } of MISSION.steps) expect(text.length, text).toBeLessThanOrEqual(125);
});

let panel: HTMLElement, button: HTMLElement;
const open = () => createMission(panel, button, ALTARS.map(a => a.where));
beforeEach(() => {
  document.body.innerHTML = '<section id="mission" hidden><h2></h2><p></p><ul></ul></section><button aria-pressed="false"></button>';
  panel = document.querySelector('section')!;
  button = document.querySelector('button')!;
});

test('le bouton ouvre et ferme le panneau, et s’allume tant qu’il est ouvert', () => {
  const mission = open();
  mission.toggle();
  expect([panel.hidden, button.getAttribute('aria-pressed'), button.className]).toEqual([false, 'true', 'lit']);
  mission.toggle();
  expect([panel.hidden, button.getAttribute('aria-pressed'), button.className]).toEqual([true, 'false', '']);
});

test('la liste des flammes ne se montre qu’à son étape, et chaque flamme s’y allume', () => {
  const mission = open(), list = panel.querySelector('ul')!, lines = () => [...list.children].map(line => [line.textContent, line.className]);
  mission.follow(at());
  expect(list.hidden).toBe(true);
  mission.follow(at({ flames: some }));
  expect(list.hidden).toBe(false);
  expect(lines()).toEqual([['Au cloître, éteinte', ''], ['Au cimetière, allumée', 'on'], ['Au verger, éteinte', ''], ['À la chapelle, éteinte', '']]);
  mission.follow(at({ flames: all, gate: true }));
  expect([list.hidden, panel.querySelector('p')!.textContent]).toEqual([true, MISSION.steps[2]!.text]);
  // Nouvelle partie : tout s'éteint.
  mission.follow(at());
  expect([list.hidden, lines().every(([, on]) => on === '')]).toEqual([true, true]);
});

test('tant que rien ne change, il ne touche pas à la page', async () => {
  const mission = open(), flames = [...none];
  mission.follow(at({ flames }));
  let writes = 0;
  const watch = new MutationObserver(list => { writes += list.length; });
  watch.observe(panel, { subtree: true, childList: true, characterData: true, attributes: true });
  for (let i = 0; i < 100; i++) mission.follow(at({ flames }));
  await Promise.resolve();
  expect(writes).toBe(0);
  flames[0] = true;
  mission.follow(at({ flames }));
  await Promise.resolve();
  expect(writes).toBeGreaterThan(0);
});
