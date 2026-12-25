import { describe, expect, it } from 'vitest';
import { pressed } from '../src/prologue/footing';

describe("l'ombre sous les pieds", () => {
  it('est pleine quand le pied est posé, même un peu enfoncé dans la dalle', () => {
    expect(pressed(0.05, 0.05)).toBe(1);
    expect(pressed(-0.01, 0.05)).toBe(1);
  });
  it('pâlit quand le pied se lève, et disparaît pour quelqu\'un de couché ou de porté', () => {
    expect(pressed(0.15, 0.05)).toBeLessThan(0.7);
    expect(pressed(0.1, 0.05)).toBeGreaterThan(pressed(0.2, 0.05));
    expect(pressed(0.6, 0.05)).toBe(0);
    expect(pressed(1.4, 0.2)).toBe(0);
  });
});
