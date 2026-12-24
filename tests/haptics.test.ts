// @vitest-environment jsdom
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createHaptics } from '../src/input/haptics';

const playEffect = vi.fn(async () => 'complete');
const vibrate = vi.fn(() => true);
let pads: unknown[];
beforeEach(() => {
  playEffect.mockClear();
  vibrate.mockClear();
  pads = [null, { connected: true, vibrationActuator: { playEffect } }];
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => pads });
  Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrate });
});

describe('vibrations', () => {
  test('à la manette : la manette seulement', () => {
    createHaptics(() => 'gamepad').pulse(0.8, 90);
    expect(playEffect).toHaveBeenCalledWith('dual-rumble', { duration: 90, strongMagnitude: 0.8, weakMagnitude: 0.8 });
    expect(vibrate).not.toHaveBeenCalled();
  });
  test('au doigt : le téléphone', () => {
    createHaptics(() => 'touch').pulse(0.5, 30);
    expect(vibrate).toHaveBeenCalledWith(30);
    expect(playEffect).not.toHaveBeenCalled();
  });
  test('au clavier : rien ne vibre, même avec une manette posée à côté', () => {
    createHaptics(() => 'keyboard').pulse(1, 100);
    expect(playEffect).not.toHaveBeenCalled();
    expect(vibrate).not.toHaveBeenCalled();
  });
  test('un appareil qui ne sait pas vibrer, ou qui refuse, ne casse rien', async () => {
    pads = [{ connected: true }];
    createHaptics(() => 'gamepad').pulse(1, 100);
    pads = [{ connected: true, vibrationActuator: { playEffect: vi.fn(async () => { throw new Error('non'); }) } }];
    createHaptics(() => 'gamepad').pulse(1, 100);
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: undefined });
    createHaptics(() => 'touch').pulse(1, 100);
    await Promise.resolve();
  });
});
