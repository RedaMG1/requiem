// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createInput, SHORTCUTS, type Input } from '../src/input/input';

let input: Input;
let pads: (Gamepad | null)[];

const key = (type: 'keydown' | 'keyup', code: string, init: KeyboardEventInit = {}) =>
  window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true, ...init }));
const actions = () => input.drain().map(a => a.action);
const pad = (...pressed: number[]) =>
  ({ connected: true, mapping: 'standard', buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i) })), axes: [0, 0] }) as unknown as Gamepad;

beforeEach(() => {
  pads = [];
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => pads });
  input = createInput(window);
});
afterEach(() => input.dispose());

test.each([
  ['KeyF', 'parry'], ['KeyD', 'dodge'], ['Space', 'jump'], ['ArrowUp', 'up'], ['ArrowDown', 'down'], ['ArrowLeft', 'left'], ['ArrowRight', 'right'],
  ['Enter', 'confirm'], ['Escape', 'pause'], ['Backspace', 'back'],
  ['KeyE', 'skill'], ['KeyQ', 'ultimate'], ['KeyW', 'heal'], ['KeyR', 'guard'], ['KeyC', 'revive'],
])('%s → %s', (code, action) => {
  key('keydown', code);
  expect(actions()).toEqual([action]);
});
test('touche maintenue : une seule action', () => {
  key('keydown', 'KeyF');
  key('keydown', 'KeyF', { repeat: true });
  key('keydown', 'KeyF', { repeat: true });
  expect(actions()).toEqual(['parry']);
});
test('l’appui garde l’heure de l’événement, pas celle de la lecture', () => {
  const event = new KeyboardEvent('keydown', { code: 'KeyF', bubbles: true });
  Object.defineProperty(event, 'timeStamp', { value: 1234.5 });
  window.dispatchEvent(event);
  expect(input.drain()).toEqual([{ action: 'parry', realMs: 1234.5 }]);
});
test('drain vide la file', () => {
  key('keydown', 'KeyF');
  input.drain();
  expect(actions()).toEqual([]);
});
test('Espace ne fait pas défiler la page', () => {
  const event = new KeyboardEvent('keydown', { code: 'Space', cancelable: true });
  window.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);
});
test('les raccourcis du navigateur ne sont pas pris pour des défenses', () => {
  key('keydown', 'KeyF', { ctrlKey: true });
  expect(actions()).toEqual([]);
});
test('écrire dans un champ ne déclenche rien', () => {
  const field = document.body.appendChild(document.createElement('input'));
  field.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF', bubbles: true }));
  expect(actions()).toEqual([]);
  field.remove();
});
test('bouton de manette maintenu : une seule action', () => {
  pads = [pad(5)];
  expect(actions()).toEqual(['parry']);
  expect(actions()).toEqual([]);
  pads = [pad()];
  input.drain();
  pads = [pad(5)];
  expect(actions()).toEqual(['parry']);
});
test('A vaut saut et validation, B esquive et retour', () => {
  pads = [pad(0)];
  expect(actions()).toEqual(['jump', 'confirm']);
  pads = [pad(1)];
  expect(actions()).toEqual(['dodge', 'back']);
});
test.each([[2, 'skill'], [3, 'heal'], [4, 'guard'], [6, 'revive'], [7, 'ultimate']])('bouton %i de la manette → %s', (button, action) => {
  pads = [pad(button)];
  expect(actions()).toEqual([action]);
});
test('chaque touche écrite dans le menu est celle qui lance l’action', () => {
  for (const [shortcut, { code }] of Object.entries(SHORTCUTS)) {
    key('keydown', code);
    expect(actions()).toEqual([shortcut === 'attack' ? 'parry' : shortcut]);
  }
});
test('manette débranchée : aucune erreur, le bouton se relâche', () => {
  pads = [pad(5)];
  input.drain();
  pads = [null];
  expect(actions()).toEqual([]);
  pads = [pad(5)];
  expect(actions()).toEqual(['parry']);
});
test('perdre le focus ou changer d’onglet met en pause', () => {
  window.dispatchEvent(new Event('blur'));
  expect(actions()).toEqual(['suspend']);
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  document.dispatchEvent(new Event('visibilitychange'));
  expect(actions()).toEqual(['suspend']);
  vi.restoreAllMocks();
});
test('dispose arrête l’écoute', () => {
  input.dispose();
  key('keydown', 'KeyF');
  expect(actions()).toEqual([]);
});

test('la manette donne l’heure de l’appui, pas celle de l’image', () => {
  const pressedAt = performance.now() - 9;
  pads = [{ ...pad(5), timestamp: pressedAt } as Gamepad];
  expect(input.drain()).toEqual([{ action: 'parry', realMs: pressedAt }]);
});
test('une heure de manette absente ou trop vieille est ignorée', () => {
  for (const timestamp of [0, performance.now() - 5000, performance.now() + 5000]) {
    pads = [pad()];
    input.drain();
    pads = [{ ...pad(5), timestamp } as Gamepad];
    const [press] = input.drain();
    expect(Math.abs(press!.realMs - performance.now())).toBeLessThan(50);
  }
});
test('prévient dès l’appui, sans attendre la prochaine image', () => {
  const wake = vi.fn();
  const eager = createInput(window, { wake });
  key('keydown', 'KeyF');
  expect(wake).toHaveBeenCalledTimes(1);
  key('keydown', 'KeyG');
  expect(wake).toHaveBeenCalledTimes(1);
  eager.dispose();
});
test('toucher ou cliquer la scène donne une action, un bouton de l’interface non', () => {
  const surface = document.body.appendChild(document.createElement('canvas'));
  const button = document.body.appendChild(document.createElement('button'));
  const tapped = createInput(window, { surface });
  surface.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
  button.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
  expect(tapped.drain().map(a => a.action)).toEqual(['tap']);
  tapped.dispose();
});
test('sait quel appareil sert, pour afficher les bonnes touches', () => {
  expect(input.device).toBe('keyboard');
  pads = [pad(5)];
  input.drain();
  expect(input.device).toBe('gamepad');
  key('keydown', 'KeyF');
  expect(input.device).toBe('keyboard');
  const touch = new MouseEvent('pointerdown', { bubbles: true });
  Object.defineProperty(touch, 'pointerType', { value: 'touch' });
  window.dispatchEvent(touch);
  expect(input.device).toBe('touch');
});

test.each(['radio', 'checkbox', 'range'])('un réglage « %s » sélectionné ne vole pas les touches du jeu', type => {
  const field = Object.assign(document.createElement('input'), { type });
  document.body.appendChild(field);
  for (const code of ['Enter', 'Escape', 'KeyF']) field.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
  expect(actions()).toEqual(['confirm', 'pause', 'parry']);
  field.remove();
});
test('un curseur choisi garde les flèches pour lui, et rien d’autre', () => {
  const slider = document.body.appendChild(Object.assign(document.createElement('input'), { type: 'range' }));
  const press = (code: string) => {
    const event = new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true });
    slider.dispatchEvent(event);
    return event.defaultPrevented;
  };
  expect(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].map(press)).toEqual([false, false, false, false]);
  expect(actions()).toEqual([]);
  expect(press('KeyF')).toBe(true);
  expect(press('Escape')).toBe(true);
  expect(actions()).toEqual(['parry', 'pause']);
  slider.remove();
});

describe('un bouton choisi au clavier, dans un menu', () => {
  let menus = true;
  const press = (element: HTMLElement, code: string) => {
    const event = new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true });
    document.body.appendChild(element).dispatchEvent(event);
    element.remove();
    return event.defaultPrevented;
  };
  const button = () => document.createElement('button');
  const box = (type: string) => Object.assign(document.createElement('input'), { type });
  beforeEach(() => {
    menus = true;
    input.dispose();
    input = createInput(window, { menus: () => menus });
  });
  test('Entrée et Espace lui reviennent : c’est lui qu’on veut activer', () => {
    expect([press(button(), 'Enter'), press(button(), 'Space')]).toEqual([false, false]);
    expect(actions()).toEqual([]);
  });
  test('Espace coche une case, mais Entrée lance le jeu : une case n’en fait rien', () => {
    expect([press(box('checkbox'), 'Space'), press(box('radio'), 'Space')]).toEqual([false, false]);
    expect([press(box('checkbox'), 'Enter'), press(box('radio'), 'Enter')]).toEqual([true, true]);
    expect(actions()).toEqual(['confirm', 'confirm']);
  });
  test('Échap reste au jeu', () => {
    expect(press(button(), 'Escape')).toBe(true);
    expect(actions()).toEqual(['pause']);
  });
  test('en plein combat, toutes les touches sont au jeu', () => {
    menus = false;
    expect([press(button(), 'Space'), press(button(), 'Enter')]).toEqual([true, true]);
    expect(actions()).toEqual(['jump', 'confirm']);
  });
});
