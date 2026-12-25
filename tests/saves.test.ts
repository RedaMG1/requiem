import { beforeEach, describe, expect, test } from 'vitest';
import { createSaves } from '../src/saves';

let kept: Map<string, string>;
const store = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) };
const refused = {
  getItem(): string | null { throw new Error('interdit'); },
  setItem(): void { throw new Error('plein'); },
};
beforeEach(() => { kept = new Map(); });

describe('réglages', () => {
  test('première visite : les réglages de départ', () => {
    expect(createSaves(store).options(false)).toEqual({ sound: true, reduced: false, difficulty: 'normal', brightness: 1 });
    expect(createSaves(store).options(true).reduced).toBe(true);
  });
  test('ce qui est gardé revient', () => {
    const options = { sound: false, reduced: true, difficulty: 'master', brightness: 1.3 } as const;
    createSaves(store).keepOptions(options);
    expect(createSaves(store).options(false)).toEqual(options);
  });
  test('une sauvegarde d’avant la luminosité reste valable', () => {
    kept.set('requiem.options', '{"sound":false,"difficulty":"story","reduced":true}');
    expect(createSaves(store).options(false)).toEqual({ sound: false, reduced: true, difficulty: 'story', brightness: 1 });
  });
  test.each([['pas du JSON'], ['null'], ['[]'], ['{"difficulty":"dieu","brightness":"fort","sound":3}'], ['{"brightness":99}'], ['{"brightness":null}']])('%s : les réglages de départ', text => {
    kept.set('requiem.options', text);
    expect(createSaves(store).options(false)).toEqual({ sound: true, reduced: false, difficulty: 'normal', brightness: 1 });
  });
});

describe('records', () => {
  test('le premier combat gagné est un record, un moins bon ne le remplace pas', () => {
    const saves = createSaves(store);
    expect(saves.best('normal')).toBeUndefined();
    expect(saves.keepBest('normal', { rank: 'B', ms: 200_000 })).toBe(true);
    expect(saves.keepBest('normal', { rank: 'C', ms: 100_000 })).toBe(false);
    expect(createSaves(store).best('normal')).toEqual({ rank: 'B', ms: 200_000 });
    expect(saves.keepBest('normal', { rank: 'A', ms: 300_000 })).toBe(true);
    expect(saves.best('normal')).toEqual({ rank: 'A', ms: 300_000 });
  });
  test('chaque niveau a le sien', () => {
    const saves = createSaves(store);
    saves.keepBest('story', { rank: 'S', ms: 1000 });
    expect(saves.best('normal')).toBeUndefined();
    expect(saves.best('master')).toBeUndefined();
  });
  test.each([['pas du JSON'], ['null'], ['{"normal":{"rank":"Z","ms":1}}'], ['{"normal":{"rank":"A","ms":"vite"}}'], ['{"normal":7}']])('%s : pas de record', text => {
    kept.set('requiem.records', text);
    expect(createSaves(store).best('normal')).toBeUndefined();
  });
});

test('stockage interdit : tout marche pour cette partie', () => {
  const saves = createSaves(refused);
  expect(saves.options(false).difficulty).toBe('normal');
  saves.keepOptions({ sound: true, reduced: false, difficulty: 'story', brightness: 1 });
  expect(saves.keepBest('normal', { rank: 'A', ms: 5 })).toBe(true);
  expect(saves.best('normal')).toEqual({ rank: 'A', ms: 5 });
});

describe('histoire', () => {
  test('les deux réponses du prologue reviennent', () => {
    expect(createSaves(store).story()).toBeNull();
    createSaves(store).keepStory({ meal: 'both', night: 'mother' });
    expect(createSaves(store).story()).toEqual({ meal: 'both', night: 'mother' });
  });
  test('une réponse inconnue ne compte pas', () => {
    kept.set('requiem.story', '{"meal":"both","night":"personne"}');
    expect(createSaves(store).story()).toBeNull();
  });
  test('sans stockage permis, le jeu continue', () => {
    createSaves(refused).keepStory({ meal: 'both', night: 'mother' });
    expect(createSaves(refused).story()).toBeNull();
  });
});
