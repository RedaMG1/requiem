import { describe, expect, test } from 'vitest';
import { createDefense as create } from '../src/core/defense';
import { DIFFICULTIES } from '../src/data/difficulty';
import type { DefenseKind } from '../src/core/types';

/** Les cas limites sont écrits pour le niveau le plus strict. */
const createDefense = () => create(() => DIFFICULTIES.master);

const WEAPON: DefenseKind[] = ['parry', 'dodge'];
const WAVE: DefenseKind[] = ['jump'];

/** Un ou plusieurs coups d'arme, un par instant donné. */
function withHits(...impacts: number[]) {
  const d = createDefense();
  impacts.forEach((impactAt, id) => d.queue({ id, impactAt, accepts: WEAPON }));
  return d;
}
const withHit = () => withHits(1000);
function withWave() {
  const d = createDefense();
  d.queue({ id: 0, impactAt: 1000, accepts: WAVE });
  return d;
}

describe('fenêtres', () => {
  test.each([[869, 'early'], [870, 'armed'], [1000, 'armed'], [1040, 'armed']])('parade à %i → %s', (at, expected) => {
    expect(withHit().press('parry', at)).toBe(expected);
  });
  test.each([[739, 'early'], [740, 'armed']])('esquive à %i → %s', (at, expected) => {
    expect(withHit().press('dodge', at)).toBe(expected);
  });
  test.each([[699, 'early'], [700, 'armed']])('saut contre une onde à %i → %s', (at, expected) => {
    expect(withWave().press('jump', at)).toBe(expected);
  });
});

describe('mauvaise réponse', () => {
  test('saut contre une lame', () => {
    const d = withHit();
    expect(d.press('jump', 900)).toBe('wrong');
    expect(d.resolve(1041)[0]).toMatchObject({ outcome: 'hit', miss: 'wrong' });
  });
  test('parade contre une onde', () => {
    expect(withWave().press('parry', 950)).toBe('wrong');
  });
});

describe('martelage', () => {
  test('un appui raté bloque la défense, le coup passe', () => {
    const d = withHit();
    expect(d.press('parry', 700)).toBe('early');
    expect(d.press('parry', 900)).toBe('locked');
    expect(d.resolve(1041)[0]).toMatchObject({ outcome: 'hit', miss: 'early' });
  });
  test('trois touches ensemble : une seule défense compte', () => {
    const d = withHit();
    const kinds: DefenseKind[] = ['parry', 'dodge', 'jump'];
    expect(kinds.map(k => d.press(k, 950))).toEqual(['armed', 'locked', 'locked']);
    expect(d.resolve(1041)).toHaveLength(1);
  });
  test('le verrou se termine', () => {
    const d = withHit();
    d.press('parry', 580);
    expect(d.press('parry', 880)).toBe('armed');
  });
});

describe('résolution', () => {
  test('rien ne se résout avant la fin de la tolérance', () => {
    expect(withHit().resolve(1040)).toEqual([]);
  });
  test('une défense armée se résout à l’impact même, sans attendre la tolérance', () => {
    const d = withHit();
    d.press('parry', 940);
    expect(d.resolve(999)).toEqual([]);
    expect(d.resolve(1000)[0]).toMatchObject({ outcome: 'parried' });
  });
  test('une parade juste après l’impact se résout aussitôt', () => {
    const d = withHit();
    expect(d.resolve(1020)).toEqual([]);
    expect(d.press('parry', 1025)).toBe('armed');
    expect(d.resolve(1026)[0]).toMatchObject({ outcome: 'parried', offsetMs: 25 });
  });
  test('parade réussie, avec son écart', () => {
    const d = withHit();
    d.press('parry', 940);
    expect(d.resolve(1041)).toEqual([{ id: 0, outcome: 'parried', offsetMs: -60, perfect: true, parryable: false, miss: null }]);
  });
  test('aucun appui', () => {
    expect(withHit().resolve(1041)[0]).toMatchObject({ outcome: 'hit', miss: 'none', offsetMs: null });
  });
  test('esquive qui aurait été une parade', () => {
    const d = withHit();
    d.press('dodge', 900);
    expect(d.resolve(1041)[0]).toMatchObject({ outcome: 'dodged', parryable: true, offsetMs: -100 });
  });
  test('esquive trop en avance pour une parade', () => {
    const d = withHit();
    d.press('dodge', 800);
    expect(d.resolve(1041)[0]).toMatchObject({ outcome: 'dodged', parryable: false });
  });
  test('une parade réussie libère la suivante', () => {
    const d = withHits(1000, 1450);
    d.press('parry', 950);
    d.resolve(1041);
    expect(d.press('parry', 1400)).toBe('armed');
  });
  test('un appui juste après un coup reçu est signalé trop tard', () => {
    const d = withHit();
    d.resolve(1041);
    expect(d.press('parry', 1100)).toBe('late');
  });
  test('trop tard dans un enchaînement : signalé, sans bloquer la parade du coup suivant', () => {
    const d = withHits(1000, 1450);
    d.resolve(1041);
    expect(d.press('parry', 1080)).toBe('late');
    expect(d.press('parry', 1360)).toBe('armed');
    expect(d.resolve(1450)[0]).toMatchObject({ outcome: 'parried' });
  });
  test('marteler après un coup reçu finit quand même par bloquer', () => {
    const d = withHits(1000, 1500);
    d.resolve(1041);
    expect([1100, 1200, 1300, 1400].map(at => d.press('parry', at))).toEqual(['late', 'late', 'early', 'locked']);
    expect(d.resolve(1541)[0]).toMatchObject({ outcome: 'hit', miss: 'early' });
  });
  test('un appui bien après ne dit rien', () => {
    const d = withHit();
    d.resolve(1041);
    expect(d.press('parry', 1400)).toBe('idle');
  });
  test('un appui après une parade réussie n’est pas « trop tard »', () => {
    const d = withHit();
    d.press('parry', 950);
    d.resolve(1041);
    expect(d.press('parry', 1100)).toBe('idle');
  });
  test('clear annule les coups restants et la défense armée', () => {
    const d = withHits(1000, 1500);
    d.press('parry', 950);
    d.clear();
    expect(d.resolve(2000)).toEqual([]);
    expect(d.press('parry', 1450)).toBe('idle');
  });
});

describe('niveaux de difficulté', () => {
  test.each([
    ['story', 779, 'early'], ['story', 780, 'armed'], ['story', 1080, 'armed'],
    ['normal', 829, 'early'], ['normal', 830, 'armed'], ['normal', 1060, 'armed'],
  ] as const)('%s : parade à %i → %s', (level, at, expected) => {
    const d = create(() => DIFFICULTIES[level]);
    d.queue({ id: 0, impactAt: 1000, accepts: WEAPON });
    expect(d.press('parry', at)).toBe(expected);
  });
  test('une parade qui passe en Histoire échoue en Maître', () => {
    const outcome = (level: 'story' | 'master') => {
      const d = create(() => DIFFICULTIES[level]);
      d.queue({ id: 0, impactAt: 1000, accepts: WEAPON });
      d.press('parry', 800);
      return d.resolve(1100)[0]!.outcome;
    };
    expect([outcome('story'), outcome('master')]).toEqual(['parried', 'hit']);
  });
});

describe('parade parfaite', () => {
  const parryAt = (at: number) => {
    const d = create(() => DIFFICULTIES.normal);
    d.queue({ id: 0, impactAt: 1000, accepts: WEAPON });
    d.press('parry', at);
    return d.resolve(1100)[0]!;
  };
  test.each([[939, false], [940, true], [1000, true], [1050, true]])('appui à %i → %s', (at, perfect) => {
    expect(parryAt(at)).toMatchObject({ outcome: 'parried', perfect });
  });
  test('une esquive n’est jamais parfaite', () => {
    const d = create(() => DIFFICULTIES.normal);
    d.queue({ id: 0, impactAt: 1000, accepts: WEAPON });
    d.press('dodge', 980);
    expect(d.resolve(1100)[0]).toMatchObject({ outcome: 'dodged', perfect: false });
  });
});

describe('prochain impact', () => {
  test('donne le coup attendu, puis dit qu’une défense est prête', () => {
    const d = withHits(1000, 1500);
    expect(d.next).toMatchObject({ id: 0, impactAt: 1000, accepts: WEAPON, armed: false });
    d.press('parry', 950);
    expect(d.next).toMatchObject({ id: 0, armed: true });
    d.resolve(1000);
    expect(d.next).toMatchObject({ id: 1, impactAt: 1500, armed: false });
    d.clear();
    expect(d.next).toBeNull();
  });
});

describe('image lente : le coup est passé mais pas encore compté', () => {
  test('un appui au-delà de la tolérance est en retard, même si rien n’a été résolu', () => {
    const d = create(() => DIFFICULTIES.normal);
    d.queue({ id: 0, impactAt: 1000, accepts: WEAPON });
    expect(d.press('parry', 1061)).toBe('late');
    expect(d.resolve(1100)[0]).toMatchObject({ outcome: 'hit' });
  });
  test('dans la tolérance, il compte', () => {
    const d = create(() => DIFFICULTIES.normal);
    d.queue({ id: 0, impactAt: 1000, accepts: WEAPON });
    expect(d.press('parry', 1060)).toBe('armed');
  });
});
test('le prochain coup dit jusqu’à quand la défense est bloquée', () => {
  const d = withHit();
  expect(d.next!.lockedUntil).toBe(-Infinity);
  d.press('parry', 700);
  expect(d.next!.lockedUntil).toBe(1000);
});
