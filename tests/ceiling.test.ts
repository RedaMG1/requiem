import { describe, expect, it } from 'vitest';
import { rounded } from '../src/audio/ceiling';

describe('le plafond du son', () => {
  it('ne touche pas aux sons ordinaires', () => {
    for (const level of [-0.8, -0.3, 0, 0.5, 0.8]) expect(rounded(level)).toBe(level);
  });
  it('ne laisse jamais une pointe dépasser, et garde leur ordre', () => {
    let before = -Infinity;
    for (let level = -2; level <= 2; level += 0.01) {
      const now = rounded(level);
      expect(Math.abs(now)).toBeLessThanOrEqual(1);
      expect(now).toBeGreaterThanOrEqual(before);
      before = now;
    }
  });
});
