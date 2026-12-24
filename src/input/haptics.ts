import type { Device } from './input';

export interface Haptics {
  /** `strength` de 0 à 1. Un téléphone ne connaît que la durée. */
  pulse(strength: number, ms: number): void;
}

/** Fait vibrer l'appareil que le joueur tient en ce moment, s'il sait le faire. */
export function createHaptics(device: () => Device): Haptics {
  return {
    pulse(strength, ms) {
      if (device() === 'touch') return void navigator.vibrate?.(ms);
      if (device() !== 'gamepad') return;
      for (const pad of navigator.getGamepads?.() ?? []) {
        if (!pad?.connected) continue;
        // Certaines manettes refusent : ce n'est qu'un plus.
        pad.vibrationActuator?.playEffect('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength })?.catch(() => {});
      }
    },
  };
}
