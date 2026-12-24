import { describe, expect, test } from 'vitest';
import type { Cue } from '../src/core/combat';
import { focusAt, ringAt, RING_LEAD_MS } from '../src/scene/focus';

const cue = (patch: Partial<Cue> = {}): Cue => ({ side: 'defend', id: 0, on: ['mage'], impactAt: 1000, windowMs: 170, accepts: ['parry', 'dodge'], armed: false, lockedUntil: -Infinity, ...patch });

describe('ralenti avant un impact', () => {
  test.each([[679, 1], [680, 0.5], [999, 0.5], [1040, 0.5]])('à %i ms : vitesse %d', (now, expected) => {
    expect(focusAt(cue(), now, 0.5)).toBe(expected);
  });
  test('commence avant l’ouverture de la fenêtre, même quand elle est large', () => {
    expect(focusAt(cue({ windowMs: 360, accepts: ['jump'] }), 610, 0.35)).toBe(0.35);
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
  test('s’allume quand la fenêtre est ouverte', () => {
    expect(ringAt(cue(), 820)!.open).toBe(false);
    expect(ringAt(cue(), 830)!.open).toBe(true);
    expect(ringAt(cue(), 1030)!.open).toBe(true);
  });
  test('reste éteint tant qu’un appui raté bloque la défense', () => {
    expect(ringAt(cue({ lockedUntil: 900 }), 880)).toMatchObject({ open: false, blocked: true });
    expect(ringAt(cue({ lockedUntil: 900 }), 900)).toMatchObject({ open: true, blocked: false });
  });
  test('la couleur dit quoi faire', () => {
    const tone = (patch: Partial<Cue>) => ringAt(cue(patch), 900)!.tone;
    expect(tone({})).toBe('parry');
    expect(tone({ accepts: ['dodge'] })).toBe('dodge');
    expect(tone({ accepts: ['jump'] })).toBe('jump');
    expect(tone({ side: 'strike', accepts: [] })).toBe('strike');
  });
});
