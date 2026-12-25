import { describe, expect, it } from 'vitest';
import { DIFFICULTIES } from '../src/data/difficulty';
import { createExchange, type Blow } from '../src/prologue/exchange';

const move = { clip: 'x', contact: 0.4 };
const blows: Blow[] = [{ move, at: 900, accepts: ['parry', 'dodge'] }, { move, at: 1700, accepts: ['jump'] }];
const rules = () => DIFFICULTIES.normal;

describe('un échange de coups', () => {
  it('pare, saute, et sait quand tout est fini', () => {
    const fight = createExchange(blows, 1000, rules);
    expect(fight.press('parry', 1850)).toBe('armed');
    expect(fight.armed).toBe(true);
    expect(fight.resolve(1899)).toEqual([]);
    expect(fight.resolve(1900)[0]).toMatchObject({ id: 0, outcome: 'parried', perfect: true });
    expect(fight.over).toBe(false);
    expect(fight.press('jump', 2600)).toBe('armed');
    expect(fight.resolve(2700)[0]).toMatchObject({ id: 1, outcome: 'jumped' });
    expect(fight.over).toBe(true);
    expect(fight.results).toHaveLength(2);
  });

  it('refuse la mauvaise défense, et compte le coup reçu', () => {
    const fight = createExchange(blows.slice(1), 0, rules);
    expect(fight.press('parry', 1600)).toBe('wrong');
    expect(fight.resolve(1700 + rules().lateGrace + 1)[0]).toMatchObject({ outcome: 'hit', miss: 'wrong' });
  });

  it('montre le cercle et ralentit le temps juste avant le choc', () => {
    const fight = createExchange(blows, 0, rules);
    expect(fight.ring(100)).toBeNull();
    expect(fight.focus(100)).toBe(1);
    expect(fight.ring(800)).toMatchObject({ open: true, either: true, tone: 'parry' });
    expect(fight.focus(800)).toBe(DIFFICULTIES.normal.focus);
    fight.press('dodge', 800);
    expect(fight.focus(800)).toBe(1);
  });

  it('sans cercle au niveau Maître', () => {
    const fight = createExchange(blows, 0, () => DIFFICULTIES.master);
    expect(fight.ring(800)).toBeNull();
  });
});
