import { describe, expect, test } from 'vitest';
import { avoidedShare, betterRecord, rankOf, type Best } from '../src/core/rank';

const stats = (parried: number, perfect: number, hit: number, dodged = 0) => ({ parried, perfect, dodged, jumped: 0, hit });

describe('part des coups évités', () => {
  test('parades, esquives et sauts comptent autant', () => {
    expect(avoidedShare({ parried: 1, perfect: 0, dodged: 1, jumped: 1, hit: 1 })).toBe(0.75);
  });
  test('aucun coup reçu ni évité : zéro', () => {
    expect(avoidedShare(stats(0, 0, 0))).toBe(0);
  });
});

describe('rang d’une victoire', () => {
  test.each([
    [stats(19, 7, 1), 'S'],
    [stats(18, 7, 2), 'A'],
    [stats(17, 0, 3), 'A'],
    [stats(16, 9, 4), 'B'],
    [stats(13, 0, 7), 'B'],
    [stats(12, 12, 8), 'C'],
    [stats(0, 0, 0), 'C'],
  ])('%o → %s', (s, rank) => expect(rankOf(s)).toBe(rank));
  test('S demande des parades parfaites, pas seulement des esquives', () => {
    expect(rankOf(stats(21, 6, 0))).toBe('A');
    expect(rankOf(stats(21, 7, 0))).toBe('S');
    expect(rankOf(stats(0, 0, 0, 20))).toBe('A');
  });
});

describe('meilleur combat', () => {
  const best = (rank: Best['rank'], ms: number): Best => ({ rank, ms });
  test.each([
    [undefined, best('C', 1), true],
    [best('B', 100), best('A', 900), true],
    [best('A', 100), best('B', 1), false],
    [best('A', 100), best('A', 99), true],
    [best('A', 100), best('A', 100), false],
  ])('%o puis %o → %s', (old, next, beats) => expect(betterRecord(old, next)).toBe(beats));
});
