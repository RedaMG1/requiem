import { route, slide, type Body, type Zone } from './plan';
import { turnDamp, wrap, type Spring } from './smooth';

/**
 * Un veilleur errant : il fait sa ronde, remarque l'héroïne, hésite, la poursuit, puis renonce.
 * Rien que des nombres : la scène ne fait que le dessiner.
 */
export type Mood = 'calm' | 'alert' | 'chase' | 'search';
export interface Watcher {
  readonly path: readonly (readonly [number, number])[];
  x: number;
  z: number;
  /** Cap, en radians. */
  a: number;
  mood: Mood;
  /** Temps passé dans cette humeur, en secondes. */
  since: number;
  dead: boolean;
  turn: Spring;
  /** Prochaine borne de sa ronde, pause devant elle, et temps depuis qu'il ne voit plus rien. */
  next: number;
  wait: number;
  blind: number;
  body: Body;
}
export interface Prey { x: number; z: number; /** Allure, en m/s : le sprint s'entend. */ pace: number }

const SIGHT = { far: 9, wide: 0.68 };
/** Il entend le sprint, pas l'allure normale. */
const HEARING = { far: 6.2, pace: 5.5 };
/** Il s'arrête et lève sa lanterne : le temps de fuir ou de frapper la première. */
const DOUBT_S = 0.75;
const SEARCH_S = 2.6;
/** Il continue un peu vers l'endroit où il l'a vue. */
const PERSIST_S = 1.6;
const GRAB = 1.75;
/** Il poursuit plus vite qu'elle ne marche, et moins vite qu'elle ne sprinte. */
export const PACE = { calm: 1.1, chase: 6 };
const WAIT_S = 1.7;
const RADIUS = 0.75;

/** `from` : la borne de sa ronde où il commence. */
export function createWatcher(path: Watcher['path'], from = 0): Watcher {
  const next = (from + 1) % path.length, [x, z] = path[from]!, [nx, nz] = path[next]!;
  const a = Math.atan2(nx - x, nz - z);
  return { path, x, z, a, mood: 'calm', since: 0, dead: false, turn: { value: a, speed: 0 }, next, wait: 0, blind: 0, body: { x, z, vx: 0, vz: 0 } };
}
/** La borne la plus loin de ce point : il y reprend sa ronde après un combat, jamais sur les talons du joueur. */
export const farthest = (path: Watcher['path'], x: number, z: number): number =>
  path.reduce((best, [px, pz], i) => (Math.hypot(px - x, pz - z) > Math.hypot(path[best]![0] - x, path[best]![1] - z) ? i : best), 0);

const way = { x: 0, z: 0 };
const change = (w: Watcher, mood: Mood) => {
  w.mood = mood;
  w.since = 0;
};

/** Retour à la borne la plus proche. */
const rejoin = (w: Watcher) => {
  let best = Infinity;
  w.path.forEach(([x, z], i) => {
    const d = Math.hypot(x - w.x, z - w.z);
    if (d < best) { best = d; w.next = i; }
  });
};

export function stepWatcher(w: Watcher, prey: Prey, home: Zone, dt: number, clear: (x0: number, z0: number, x1: number, z1: number) => boolean): 'noticed' | 'lost' | 'caught' | null {
  if (w.dead) return null;
  w.since += dt;
  const dx = prey.x - w.x, dz = prey.z - w.z, d = Math.hypot(dx, dz), toward = Math.atan2(dx, dz);
  const near = prey.x > home.x0 && prey.x < home.x1 && prey.z > home.z0 && prey.z < home.z1;
  const sees = d < SIGHT.far && Math.abs(wrap(toward - w.a)) < SIGHT.wide, hears = d < HEARING.far && prey.pace > HEARING.pace;
  const knows = near && (sees || hears || (w.mood === 'chase' && d < SIGHT.far * 1.3)) && clear(w.x, w.z, prey.x, prey.z);
  w.blind = knows ? 0 : w.blind + dt;
  let said: 'noticed' | 'lost' | 'caught' | null = null;
  if (knows && (w.mood === 'calm' || w.mood === 'search')) {
    change(w, 'alert');
    said = 'noticed';
  } else if (w.mood === 'alert' && w.since > DOUBT_S) change(w, 'chase');
  else if (w.mood === 'chase' && (!near || w.blind > PERSIST_S)) {
    change(w, 'search');
    said = 'lost';
  } else if (w.mood === 'search' && w.since > SEARCH_S) {
    change(w, 'calm');
    rejoin(w);
  }
  if (w.mood === 'chase' && d < GRAB) return 'caught';

  let goal = w.a, pace = 0;
  if (w.mood === 'calm') {
    const [gx, gz] = w.path[w.next]!;
    goal = Math.atan2(gx - w.x, gz - w.z);
    if (Math.hypot(gx - w.x, gz - w.z) < 0.35) {
      w.next = (w.next + 1) % w.path.length;
      w.wait = WAIT_S;
    }
    w.wait = Math.max(0, w.wait - dt);
    pace = w.wait > 0 ? 0 : PACE.calm;
  } else if (w.mood === 'search') goal = w.a + Math.cos(w.since * 2.4) * 0.9;
  else {
    route(w.x, w.z, prey.x, prey.z, way);
    goal = Math.atan2(way.x - w.x, way.z - w.z);
    // Il prend son élan : on le voit partir.
    pace = w.mood === 'chase' ? PACE.chase * Math.min(1, w.since / 0.35) : 0;
  }
  turnDamp(w.turn, goal, w.mood === 'calm' ? 0.42 : w.mood === 'search' ? 0.5 : 0.16, dt);
  w.a = w.turn.value;
  const { body } = w;
  body.x = w.x + Math.sin(w.a) * pace * dt;
  body.z = w.z + Math.cos(w.a) * pace * dt;
  body.vx = Math.sin(w.a) * pace;
  body.vz = Math.cos(w.a) * pace;
  if (w.mood === 'chase') slide(body, RADIUS, true);
  w.x = body.x;
  w.z = body.z;
  return said;
}

const STRIKE = { far: 4.4, wide: 1.1 };
/** Vrai si elle peut porter le premier coup : assez près, et devant elle. */
export function canStrike(w: Watcher, hero: { x: number; z: number; a: number }): boolean {
  const dx = w.x - hero.x, dz = w.z - hero.z;
  return !w.dead && Math.hypot(dx, dz) < STRIKE.far && Math.abs(wrap(Math.atan2(dx, dz) - hero.a)) < STRIKE.wide;
}
/** Il ne se doute de rien. */
export const isAmbush = (w: Watcher) => w.mood === 'calm' || w.mood === 'search';
