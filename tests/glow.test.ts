import { describe, expect, it } from 'vitest';
import { createGlowSheet, type Pane, type Region } from '../src/map/glow';

const REGION: Region = { x: -16, z: -16, metres: 32, pixels: 64 };
/** Une fenêtre au milieu, tournée vers le sud. */
const PANE: Pane = { x: 0, y: 3, z: 0, nx: 0, nz: 1, area: 1 };
const at = (x: number, z: number) => Math.floor((z - REGION.z) / 0.5) * REGION.pixels + Math.floor((x - REGION.x) / 0.5);

describe('la chaleur des fenêtres', () => {
  it('éclaire la rue, jamais la pièce derrière le mur', () => {
    const { light, add } = createGlowSheet(REGION);
    add(PANE);
    expect(light[at(0, 2)]).toBeGreaterThan(0.1);
    expect(light[at(0, 2)]).toBeGreaterThan(light[at(0, 5)]!);
    expect(light[at(0, -2)]).toBe(0);
    expect(light[at(0, 12)]).toBe(0);
  });
  it('dit de quel côté est la fenêtre', () => {
    const { pixels, add } = createGlowSheet(REGION);
    add(PANE);
    const [, east, south] = [0, 1, 2].map(c => pixels[at(4, 4) * 4 + c]! - 128);
    // Vue du sud-est, elle est à l'ouest et au nord.
    expect(east).toBeLessThan(-40);
    expect(south).toBeLessThan(-40);
  });
  it("s'éteint sans laisser de trace", () => {
    const { light, pixels, add } = createGlowSheet(REGION);
    add(PANE);
    add(PANE, false);
    expect(Math.max(...light)).toBeLessThan(1e-4);
    expect(pixels[at(0, 2) * 4]).toBe(0);
  });
  it('ne déborde pas quand la fenêtre est au bord du lieu', () => {
    const { add } = createGlowSheet(REGION);
    expect(() => add({ ...PANE, x: 15.9, z: 15.9 })).not.toThrow();
  });
});
