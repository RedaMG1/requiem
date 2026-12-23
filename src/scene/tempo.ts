import type { Clock } from '../input/clock';

export interface Tempo {
  /** Fige presque l'image, pour donner du poids à un choc. */
  hitStop(ms: number): void;
  slowMo(scale: number, ms: number): void;
  /** À appeler à chaque image, avec l'heure réelle. */
  update(realNow: number): void;
  reset(): void;
}

const FROZEN = 0.03;
const RECOVERY_MS = 250;

/** Arrêts et ralentis. Ils changent la vitesse de l'horloge, jamais les règles : le timing des parades suit. */
export function createTempo(clock: Clock, base = 1): Tempo {
  let now = 0;
  let stopUntil = -Infinity;
  let slow = { scale: 1, until: -Infinity };
  return {
    hitStop(ms) {
      stopUntil = Math.max(stopUntil, now + ms);
    },
    slowMo(scale, ms) {
      slow = { scale, until: now + ms };
    },
    update(realNow) {
      now = realNow;
      const back = Math.min(1, Math.max(0, (now - slow.until) / RECOVERY_MS));
      const scale = slow.scale + (1 - slow.scale) * back;
      clock.setScale(base * (now < stopUntil ? FROZEN : scale));
    },
    reset() {
      stopUntil = -Infinity;
      slow = { scale: 1, until: -Infinity };
    },
  };
}
