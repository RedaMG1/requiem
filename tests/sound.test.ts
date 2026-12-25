import { existsSync, readFileSync, statSync } from 'node:fs';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { SOUND_FILES } from '../src/audio/audio';
import { createDeck } from '../src/audio/deck';
import { THEMES, type ThemeId } from '../src/audio/themes';
import { createShuffle, STEPS } from '../src/audio/versions';
import { ACCENTS, LOOPS, PLACES, surfaceAt } from '../src/map/ambience';
import { areaAt } from '../src/map/areas';
import { FOES, GROUNDS } from '../src/map/plan';
import { MAP_SOUNDS } from '../src/map/sound';

const path = (name: string) => `public/audio/${name}.ogg`;
/** Durée d'un fichier Ogg : la position de sa dernière page, divisée par sa fréquence. */
const seconds = (name: string) => {
  const file = readFileSync(path(name)), last = file.lastIndexOf('OggS');
  return Number(file.readBigInt64LE(last + 6)) / file.readUInt32LE(40);
};

test('chaque son demandé existe', () => {
  const wanted = [...SOUND_FILES, ...MAP_SOUNDS, ...Object.values(THEMES).flatMap(t => t.layers)];
  expect(wanted.filter(name => !existsSync(path(name)))).toEqual([]);
});
test('les couches d’un morceau durent exactement pareil, pour rester calées', () => {
  for (const { layers } of Object.values(THEMES)) for (const name of layers) expect(seconds(name), name).toBeCloseTo(seconds(layers[0]), 4);
});
test('chaque morceau donne un volume à chacune de ses couches', () => {
  for (const { layers, mix } of Object.values(THEMES)) for (const levels of mix) expect(levels).toHaveLength(layers.length);
});
test('la musique d’un lieu et celle de son combat tiennent en mémoire', () => {
  // Une boucle décodée : 44 100 mesures par seconde, deux côtés, quatre octets.
  const weight = (id: ThemeId) => THEMES[id].layers.reduce((sum, name) => sum + (seconds(name) * 44_100 * 8) / 1048576, 0);
  for (const { theme, battle } of Object.values(PLACES)) expect(weight(theme) + (battle === theme ? 0 : weight(battle))).toBeLessThan(60);
});
test('tous les sons ensemble restent légers à télécharger', () => {
  const names = new Set([...SOUND_FILES, ...MAP_SOUNDS, ...Object.values(THEMES).flatMap(t => t.layers)]);
  expect([...names].reduce((sum, name) => sum + statSync(path(name)).size, 0) / 1048576).toBeLessThan(9);
});

test('chaque ronde a sa musique de combat, différente de celle de la promenade', () => {
  for (const { ground } of FOES) expect(PLACES[ground].battle).not.toBe(PLACES[ground].theme);
  for (const { path: [first] } of FOES) expect(PLACES[areaAt(...first!)].battle).not.toBe('watcher');
});
test('chaque lieu a un air, et de quoi rompre le silence', () => {
  for (const { loops, accents, every } of Object.values(PLACES)) {
    expect(Object.keys(loops).every(id => id in LOOPS)).toBe(true);
    expect(accents.every(id => id in ACCENTS)).toBe(true);
    expect(every[0]).toBeLessThan(every[1]);
  }
});
test('le sol change le bruit des pas', () => {
  expect(surfaceAt(0, 40)).toBe('wet'); // la jetée
  expect(surfaceAt(0, -44)).toBe('stone'); // la place
  expect(surfaceAt(29, -24.2)).toBe('wood'); // la passerelle
  expect(surfaceAt(29, -8)).toBe('stone'); // le pont de pierre
  expect(surfaceAt(-65, -50)).toBe('grass'); // le verger
  expect(surfaceAt(-65, -44)).toBe('stone'); // son allée
  expect(surfaceAt(GROUNDS.graves.x, GROUNDS.graves.z)).toBe('grass');
});
test('jamais deux fois de suite la même version', () => {
  const pick = createShuffle();
  for (const files of Object.values(STEPS)) {
    let before = -1;
    const seen = new Set<number>();
    for (let i = 0; i < 200; i++) {
      const next = pick(files[0], files.length);
      expect(next).not.toBe(before);
      seen.add((before = next));
    }
    expect(seen.size).toBe(files.length);
  }
});

// --- La platine : charger, croiser, rendre la mémoire ---
class FakeParam { value = 0; setTargetAtTime = vi.fn((v: number) => { this.value = v; }); cancelScheduledValues = vi.fn(); }
const sources: { start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }[] = [];
const context = {
  currentTime: 0,
  createGain: () => ({ gain: new FakeParam(), connect: vi.fn() }),
  createBufferSource: () => {
    const source = { buffer: null, loop: false, connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
    sources.push(source);
    return source;
  },
} as unknown as AudioContext;
const flush = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
  sources.length = 0;
  vi.stubGlobal('fetch', vi.fn(async () => new Response(new Uint8Array(64))));
  vi.stubGlobal('OfflineAudioContext', class { decodeAudioData = async () => ({}); });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const deckOf = () => {
  const deck = createDeck<'a' | 'b'>(id => [`${id}1`, `${id}2`]);
  deck.connect(context, {} as AudioNode);
  return deck;
};

test('un morceau part toutes couches ensemble, une seule fois', async () => {
  const deck = deckOf();
  deck.mix('a', [1, 0], 1);
  deck.mix('a', [1, 1], 1);
  await flush();
  expect(sources).toHaveLength(2);
  expect(new Set(sources.map(s => s.start.mock.calls[0]![0])).size).toBe(1);
});
test('éteint pendant qu’il se chargeait, il ne part pas', async () => {
  const deck = deckOf();
  deck.mix('a', [1], 1);
  deck.mix('a', [0], 1);
  await flush();
  expect(sources).toHaveLength(0);
});
test('un morceau quitté rend sa mémoire, sauf si l’on y revient à temps', async () => {
  const deck = deckOf();
  deck.mix('a', [1], 1);
  await flush();
  deck.mix('a', [0], 1);
  await vi.advanceTimersByTimeAsync(5000);
  deck.mix('a', [1], 1);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(sources[0]!.stop).not.toHaveBeenCalled();
  deck.mix('a', [0], 1);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(sources[0]!.stop).toHaveBeenCalled();
  expect(deck.held).toEqual([]);
});
test('un morceau gardé prêt reste en mémoire et repart de sa première note', async () => {
  const deck = deckOf();
  await deck.keep(['b']);
  deck.mix('b', [1, 1], 0.1);
  await flush();
  deck.rewind('b', 0.1);
  deck.mix('b', [1, 1], 0.1);
  await flush();
  expect(sources).toHaveLength(4);
  expect(sources[0]!.stop).toHaveBeenCalled();
  deck.mix('b', [], 0.1);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(deck.held).toEqual(['b']);
  await deck.keep([]);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(deck.held).toEqual([]);
});
test('demandé avant le premier clic, il part dès que le son est permis', async () => {
  const deck = createDeck<'a'>(() => ['a1']);
  deck.mix('a', [1], 1);
  await flush();
  expect(sources).toHaveLength(0);
  deck.connect(context, {} as AudioNode);
  await flush();
  expect(sources).toHaveLength(1);
});
