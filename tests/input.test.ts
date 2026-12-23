// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createInput, type Input } from '../src/input/input';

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
  ['KeyF', 'parry'], ['KeyD', 'dodge'], ['Space', 'jump'], ['ArrowUp', 'up'], ['ArrowDown', 'down'],
  ['Enter', 'confirm'], ['Escape', 'pause'], ['Backspace', 'back'],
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
