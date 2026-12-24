import { describe, expect, test } from 'vitest';
import { bossTurn } from './helpers';
import { DIFFICULTIES } from '../src/data/difficulty';
import { timingOf, TIMELINE } from '../src/ui/timing';

const at = (kind: 'parry' | 'dodge' | 'jump', result: 'armed' | 'early' | 'late' | 'wrong', offsetMs: number) => timingOf({ kind, result, offsetMs }, DIFFICULTIES.normal);

describe('ce que dit le dernier appui', () => {
  test.each([
    [at('parry', 'armed', -30), 'Parfait', 'perfect'],
    [at('parry', 'armed', 40), 'Parfait', 'perfect'],
    [at('parry', 'armed', -120), 'Bon, 120 ms avant l’impact', 'good'],
    [at('dodge', 'armed', -30), 'Bon, 30 ms avant l’impact', 'good'],
    [at('jump', 'armed', 40), 'Bon, 40 ms après l’impact', 'good'],
    [at('parry', 'early', -260), 'Trop tôt de 90 ms', 'bad'],
    [at('dodge', 'early', -400), 'Trop tôt de 110 ms', 'bad'],
    [at('parry', 'late', 130), 'Trop tard de 70 ms', 'bad'],
    [at('jump', 'wrong', -100), 'Ce coup demande une autre défense', 'bad'],
  ])('%o → %s', (timing, text, tone) => expect(timing).toMatchObject({ text, tone }));
  test('un écart minuscule ne se dit pas « de 0 ms »', () => {
    expect(at('parry', 'early', -172).text).toBe('Un peu trop tôt');
    expect(at('parry', 'late', 63).text).toBe('Un peu trop tard');
  });
});

describe('sa place sur la ligne', () => {
  test('l’impact est toujours au même endroit, et la marque ne sort jamais', () => {
    const zero = (-TIMELINE.from / (TIMELINE.to - TIMELINE.from)) * 100;
    expect(at('parry', 'armed', 0).mark).toBeCloseTo(zero);
    expect(at('parry', 'early', -5000).mark).toBe(0);
    expect(at('parry', 'late', 5000).mark).toBe(100);
  });
  test('la zone verte est celle de la défense choisie', () => {
    const parry = at('parry', 'armed', 0), jump = at('jump', 'armed', 0);
    expect(jump.zone.left).toBeLessThan(parry.zone.left);
    expect(parry.perfect).not.toBeNull();
    expect(jump.perfect).toBeNull();
  });
});

describe('le combat donne l’écart de chaque appui', () => {
  const press = (when: number, kind: 'parry' | 'dodge' | 'jump' = 'parry', attack: 'slash' | 'chain' = 'slash') => {
    const { combat, events, event } = bossTurn({ attack });
    const impact = event.attack === 'slash' ? combat.cue!.impactAt : combat.cue!.impactAt;
    combat.advance(impact + when - combat.now);
    combat.press(kind, combat.now);
    return events.filter(e => e.type === 'press');
  };
  test.each([[-400, 'early'], [-100, 'armed'], [30, 'armed'], [90, 'late']] as const)('%i ms : %s', (when, result) => {
    expect(press(when)).toMatchObject([{ result, offsetMs: when }]);
  });
  test('en retard dans un enchaînement : l’écart est celui du coup manqué, pas du suivant', () => {
    expect(press(100, 'parry', 'chain')).toMatchObject([{ result: 'late', offsetMs: 100 }]);
  });
});
