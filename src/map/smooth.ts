/** Valeur qui rejoint sa cible en douceur, avec sa propre vitesse. */
export interface Spring { value: number; speed: number }

/** Amorti critique : il part et arrive sans à-coup, ne dépasse jamais, et ne dépend pas du nombre d'images par seconde. */
export function smoothDamp(s: Spring, target: number, time: number, dt: number): number {
  const w = 2 / Math.max(1e-4, time), x = w * dt, decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const gap = s.value - target, pull = (s.speed + w * gap) * dt;
  s.speed = (s.speed - w * pull) * decay;
  s.value = target + (gap + pull) * decay;
  return s.value;
}

export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Le même amorti sur un angle : toujours par le plus court chemin. */
export const turnDamp = (s: Spring, target: number, time: number, dt: number) => smoothDamp(s, s.value + wrap(target - s.value), time, dt);
export const smoothstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Un ressort qui dépasse un peu sa cible avant de s'y poser : un bras qui retombe, une lanterne qui se calme.
 * `beat` : sa rapidité, en radians par seconde. `calm` : de 0, il ne s'arrête jamais, à presque 1, il ne dépasse plus. Calcul exact : le même mouvement à 30 et à 144 images par seconde.
 */
export function swingTo(s: Spring, target: number, beat: number, calm: number, dt: number): number {
  const gap = s.value - target, slow = calm * beat, turn = beat * Math.sqrt(1 - calm * calm), left = Math.exp(-slow * dt), c = Math.cos(turn * dt), k = Math.sin(turn * dt) / turn;
  const { speed } = s;
  s.value = target + left * (gap * c + (speed + slow * gap) * k);
  s.speed = left * (speed * c - (slow * speed + beat * beat * gap) * k);
  return s.value;
}
