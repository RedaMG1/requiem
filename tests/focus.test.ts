import { describe, expect, test } from 'vitest';
import type { Cue } from '../src/core/combat';
import { focusAt, ringAt, RING_LEAD_MS } from '../src/scene/focus';

const cue = (patch: Partial<Cue> = {}): Cue => ({ side: 'defend', id: 0, on: ['mage'], impactAt: 1000, windowMs: 170, windows: { parry: 170, dodge: 290 }, accepts: ['parry', 'dodge'], armed: false, lockedUntil: -Infinity, ...patch });

describe('ralenti avant un impact', () => {
  test.each([[669, 1], [670, 0.5], [999, 0.5], [1040, 0.5]])('à %i ms : vitesse %d', (now, expected) => {
    expect(focusAt(cue(), now, 0.5)).toBe(expected);
  });
  test('commence avant l’ouverture de la fenêtre, même quand elle est large', () => {
    expect(focusAt(cue({ windowMs: 360, accepts: ['jump'] }), 610, 0.35)).toBe(0.35);
  });
  test('quand on a le choix, il précède l’esquive, qui s’ouvre la première', () => {
    const story = cue({ windowMs: 220, windows: { parry: 220, dodge: 320 } });
    expect(focusAt(story, 639, 0.35)).toBe(1);
    expect(focusAt(story, 640, 0.35)).toBe(0.35);
  });
  test('s’arrête dès que la défense est lancée', () => {
    expect(focusAt(cue({ armed: true }), 950, 0.5)).toBe(1);
  });
  test('rien sans coup à venir, ni pendant l’attaque d’un héros', () => {
    expect(focusAt(null, 950, 0.5)).toBe(1);
    expect(focusAt(cue({ side: 'strike' }), 950, 0.5)).toBe(1);
  });
});

describe('cercle', () => {
  test('caché tant que le coup est loin', () => {
    expect(ringAt(cue(), 1000 - RING_LEAD_MS - 1)).toBeNull();
  });
  test('grand au départ, exactement sur la cible à l’impact, sans à-coup', () => {
    const sizes = [1000 - RING_LEAD_MS, 600, 800, 1000].map(now => ringAt(cue(), now)!.size);
    expect(sizes[0]).toBeGreaterThan(2.5);
    expect(sizes.at(-1)).toBe(1);
    expect([...sizes].sort((a, b) => b - a)).toEqual(sizes);
  });
  test('on a le choix : bleu dès qu’on peut esquiver, or dès qu’on peut parer', () => {
    const at = (now: number) => ringAt(cue(), now)!;
    expect(at(700)).toMatchObject({ open: false, tone: 'parry', either: true });
    expect(at(710)).toMatchObject({ open: true, tone: 'dodge', either: true });
    expect(at(829)).toMatchObject({ open: true, tone: 'dodge' });
    expect(at(830)).toMatchObject({ open: true, tone: 'parry' });
    expect(at(1030)).toMatchObject({ open: true, tone: 'parry' });
  });
  test('un coup qui conseille l’esquive se pare quand même', () => {
    const pierce = cue({ accepts: ['dodge', 'parry'], windowMs: 290 });
    expect(ringAt(pierce, 600)).toMatchObject({ open: false, tone: 'dodge', either: true });
    expect(ringAt(pierce, 900)).toMatchObject({ open: true, tone: 'parry' });
  });
  test('une seule réponse : une seule touche, et sa couleur', () => {
    const wave = cue({ accepts: ['jump'], windowMs: 330, windows: { jump: 330 } });
    expect(ringAt(wave, 660)).toMatchObject({ open: false, tone: 'jump', either: false });
    expect(ringAt(wave, 670)).toMatchObject({ open: true, tone: 'jump' });
    const strike = cue({ side: 'strike', accepts: [], windows: {} });
    expect(ringAt(strike, 820)).toMatchObject({ open: false, tone: 'strike', either: false });
    expect(ringAt(strike, 840)).toMatchObject({ open: true, tone: 'strike' });
  });
  test('reste éteint tant qu’un appui raté bloque la défense', () => {
    expect(ringAt(cue({ lockedUntil: 900 }), 880)).toMatchObject({ open: false, blocked: true });
    expect(ringAt(cue({ lockedUntil: 900 }), 900)).toMatchObject({ open: true, blocked: false });
  });
});
