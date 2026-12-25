// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { createLayout } from '../src/input/layout';

const speak = (language: string, map?: Record<string, string>) => {
  vi.stubGlobal('navigator', { language, ...(map && { keyboard: { getLayoutMap: () => Promise.resolve(new Map(Object.entries(map))) } }) });
};
afterEach(() => vi.unstubAllGlobals());

test('en France, on suppose un clavier AZERTY', () => {
  speak('fr-FR');
  const layout = createLayout(window, () => {});
  expect(['KeyF', 'KeyE', 'KeyQ', 'KeyW'].map(layout.letter)).toEqual(['F', 'E', 'A', 'Z']);
});
test('ailleurs, un clavier QWERTY', () => {
  speak('en-US');
  expect(createLayout(window, () => {}).letter('KeyQ')).toBe('Q');
});
test('le navigateur connaît le vrai clavier : il a raison', async () => {
  speak('fr-FR', { KeyQ: 'q', KeyW: 'w' });
  const changed = vi.fn();
  const layout = createLayout(window, changed);
  await vi.waitFor(() => expect(changed).toHaveBeenCalled());
  expect(layout.letter('KeyW')).toBe('W');
});
test('sinon, le premier appui l’apprend', () => {
  speak('en-US');
  const changed = vi.fn();
  const layout = createLayout(window, changed);
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ', key: 'a' }));
  expect(layout.letter('KeyQ')).toBe('A');
  expect(changed).toHaveBeenCalledTimes(1);
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ', key: 'a' }));
  expect(changed).toHaveBeenCalledTimes(1);
});
test('une seule touche suffit à reconnaître tout le clavier', () => {
  speak('en-US');
  const layout = createLayout(window, () => {});
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA', key: 'q' }));
  expect(['KeyQ', 'KeyW'].map(layout.letter)).toEqual(['A', 'Z']);
});
test('un raccourci du navigateur n’apprend rien', () => {
  speak('fr-FR');
  const layout = createLayout(window, () => {});
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ', key: '@', altKey: true }));
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF', key: 'Dead' }));
  expect([layout.letter('KeyQ'), layout.letter('KeyF')]).toEqual(['A', 'F']);
});
test('arrêté, il n’écoute plus', () => {
  speak('fr-FR');
  const layout = createLayout(window, () => {});
  layout.dispose();
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ', key: 'q' }));
  expect(layout.letter('KeyQ')).toBe('A');
});
