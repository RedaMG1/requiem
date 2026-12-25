import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Chase, type Space } from '../map/chase';
import type { Drive } from '../map/drive';
import type { Body } from '../map/plan';
import { wrap } from '../map/smooth';
import type { createView } from '../map/view';
import { Walker, type Terrain } from '../map/walker';
import { FOOTPRINTS, GATE, ROOM, roofAt, TREE, YARD } from './house/layout';
import { courtAt, pathAt } from './house/yard';
import type { Frame, Lens } from './lens';
import type { House, Human, HumanId, Side } from './types';

/** Où l'on se promène : la cour du soir, la maison fermée, ou les ruines ouvertes sur la cour et le chemin. */
export type Area = 'court' | 'house' | 'ruins';

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** Place d'un corps contre un mur, et entre deux personnes. */
const BODY = 0.42, ELBOW = 0.85;
/** Allures, en unités par seconde : on ne court pas dans une petite pièce. */
const PACE: Record<Area, { walk: number; run: number }> = { court: { walk: 3, run: 5.6 }, house: { walk: 2, run: 2.9 }, ruins: { walk: 2.2, run: 4.4 } };
/** Recul de la caméra. */
const FAR: Record<Area, number> = { court: 5, house: 3.7, ruins: 4.6 };
/** Jusqu'où elle peut passer derrière un mur de la pièce : le mur est alors retiré. */
const BEHIND = 0.75;

/** Hauteur du sol : la pièce est plate, la cour a ses pavés et sa terre. */
export const floorAt = (x: number, z: number): number => (z > -ROOM.z - 0.5 ? 0 : courtAt(x, z));

const inRoom = (z: number) => z > -ROOM.z - 0.5;
/** Retient le corps dans le lieu, et le fait glisser le long de ce qui l'arrête. */
export function hold(area: Area, body: Body, others: Iterable<{ x: number; z: number }> = []): void {
  const low = area === 'court' ? YARD.north + 0.75 : area === 'house' ? -ROOM.z + 0.4 : -46, high = area === 'court' ? -4.95 : ROOM.z - 0.4;
  if (body.z < low || body.z > high) { body.z = clamp(body.z, low, high); body.vz = 0; }
  // Passé le portail, on reste sur le chemin.
  const [middle, half] = area === 'house' || (area === 'ruins' && inRoom(body.z)) ? [0, ROOM.x - 0.4] : body.z < YARD.north - 0.4 ? [pathAt(body.z), 3.2] : [0, YARD.x - 0.6];
  if (Math.abs(body.x - middle) > half) { body.x = clamp(body.x, middle - half, middle + half); body.vx = 0; }
  const now = area === 'ruins' ? 'after' : 'before';
  for (const f of FOOTPRINTS) {
    if (f.when !== 'always' && f.when !== now) continue;
    const dx = body.x - f.x, dz = body.z - f.z, ox = f.halfX + BODY - Math.abs(dx), oz = f.halfZ + BODY - Math.abs(dz);
    if (ox <= 0 || oz <= 0) continue;
    if (ox < oz) { body.x += Math.sign(dx || 1) * ox; body.vx = 0; } else { body.z += Math.sign(dz || 1) * oz; body.vz = 0; }
  }
  for (const { x, z } of others) {
    const dx = body.x - x, dz = body.z - z, far = Math.hypot(dx, dz);
    if (far >= ELBOW || far < 1e-4) continue;
    body.x = x + (dx / far) * ELBOW; body.z = z + (dz / far) * ELBOW;
  }
}

/** Où la caméra peut aller. */
const spaces: Record<Area, Space> = (() => {
  const room = (x: number, z: number) => Math.abs(x) < ROOM.x + BEHIND && Math.abs(z) < ROOM.z + BEHIND, crown = (x: number, z: number) => Math.hypot(x - TREE.x, z - TREE.z) > 2.2;
  const yard = (x: number, z: number) => Math.abs(x) < YARD.x - 0.15 && z < -4.55 && (z > YARD.north + 0.4 || Math.abs(x - GATE.x) < GATE.half - 0.25 || z < YARD.north - 0.5) && crown(x, z);
  const ruins = (x: number, z: number) => (z > -4.6 ? Math.abs(x) < ROOM.x + BEHIND && z < ROOM.z + BEHIND : yard(x, z));
  const of = (open: Space['open'], ceiling: Space['ceiling']): Space => ({ open, free: open, ceiling, ground: floorAt });
  return { court: of(yard, () => 9), house: of(room, (_, z) => Math.min(3.25, roofAt(z) - 0.4)), ruins: of(ruins, () => 6) };
})();

/** `ms` : le temps que met la caméra à venir dans son dos. `pace` : son allure, 1 d'habitude. */
export interface Freedom { ms?: number; yaw?: number; pitch?: number; far?: number; pace?: number }

export interface Stroll {
  /** Le joueur dirige le frère. */
  readonly free: boolean;
  readonly area: Area;
  readonly walkers: Record<HumanId, Walker>;
  /** Quelqu'un qu'il porte : on ne bute pas contre lui. */
  burden: HumanId | null;
  /** Donne la main au joueur, la caméra dans le dos. `ms` : le temps qu'elle met à venir. */
  start(area: Area, options?: Freedom): void;
  stop(): void;
  /** Elle marche devant et attend quand on traîne. */
  lead(who: HumanId, path: readonly Vector3[], options?: { speed?: number; gap?: number }): { readonly done: boolean };
  /** Avant la pose des corps : où ils sont. */
  move(dt: number, running: boolean): void;
  /** Après la pose de celui-ci : comment ses jambes l'y portent. */
  stride(who: HumanId, dt: number): void;
  /** Un pied vient de se poser. */
  onStep: (who: HumanId, speed: number) => void;
  clear(): void;
}

interface Led { who: HumanId; path: readonly Vector3[]; next: number; speed: number; gap: number; done: boolean }

export function createStroll({ cast, house, lens, view, drive }: { cast: Record<HumanId, Human>; house: House; lens: Lens; view: ReturnType<typeof createView>; drive: Drive }): Stroll {
  const people = Object.keys(cast) as HumanId[], moved: Record<HumanId, number> = { brother: 0, sister: 0, mother: 0 };
  let area: Area = 'court', free = false, far = 5, factor = 1, led: Led[] = [], hidden = '';
  const others: { x: number; z: number }[] = [];
  const terrain: Terrain = {
    ground: floorAt,
    slide(body) {
      others.length = 0;
      for (const id of people) if (id !== 'brother' && id !== stroll.burden && cast[id].root.isEnabled()) others.push(cast[id].root.position);
      hold(area, body, others);
    },
  };
  // Tout de suite, tant que les corps sont dans leur pose de repos : la marche y mesure leurs jambes.
  const walkers = Object.fromEntries(people.map(id => [id, new Walker(cast[id].root, id === 'brother' ? terrain : { ground: floorAt, slide: () => {} })])) as Record<HumanId, Walker>;
  const chases = Object.fromEntries(Object.entries(spaces).map(([id, space]) => [id, new Chase(space)])) as Record<Area, Chase>;
  const track = (out: Frame) => { const { eye, aim, fov } = chases[area]; out.eye.copyFrom(eye); out.at.copyFrom(aim); out.fov = fov; };
  const settle = (id: HumanId) => { const { position, rotation } = cast[id].root; walkers[id].place(position.x, position.z, rotation.y); moved[id] = 0; };
  /** Un mur entre l'œil et la pièce disparaît, et revient dès qu'elle rentre. */
  const cut = () => {
    if (area === 'court') return;
    const { eye } = chases[area], sides: Side[] = [];
    if (eye.z > ROOM.z - 0.2) sides.push('south');
    if (area === 'house' && eye.z < -ROOM.z + 0.2) sides.push('north');
    if (eye.z > -ROOM.z - 0.9 && eye.x > ROOM.x - 0.2) sides.push('east');
    if (eye.z > -ROOM.z - 0.9 && eye.x < -ROOM.x + 0.2) sides.push('west');
    const key = sides.join();
    if (key !== hidden) house.setCut(sides);
    hidden = key;
  };

  const stroll: Stroll = {
    walkers,
    burden: null,
    onStep: () => {},
    get free() { return free; },
    get area() { return area; },
    start(where, { ms = 900, yaw, pitch = 0.1, far: back = FAR[where], pace = 1 } = {}) {
      area = where; far = back; free = true; factor = pace; hidden = '?';
      settle('brother');
      cast.brother.play('Idle', { loop: true, fadeMs: 260 });
      view.look(yaw ?? wrap(walkers.brother.face.value - Math.PI), pitch);
      drive.clear();
      chases[area].snap(walkers.brother.pos);
      // Une image pour rien : elle trouve sa place derrière lui avant qu'on la voie.
      for (let i = 0; i < 40; i++) chases[area].update(0.05, walkers.brother, 0, false, view, far);
      cut();
      lens.follow(track, ms);
    },
    stop() {
      if (!free) return;
      free = false;
      walkers.brother.rest();
      moved.brother = 0;
      drive.clear();
    },
    lead(who, path, { speed = 2, gap = 5 } = {}) {
      led = led.filter(one => one.who !== who);
      settle(who);
      cast[who].play('Idle', { loop: true, fadeMs: 260 });
      const one: Led = { who, path, next: 0, speed, gap, done: false };
      led.push(one);
      return one;
    },
    move(dt, running) {
      if (dt <= 0) return;
      for (const one of led) {
        const walker = walkers[one.who], goal = one.path[one.next], { pos } = walker, he = cast.brother.root.position;
        let want = 0, course = walker.face.value;
        if (goal) {
          const dx = goal.x - pos.x, dz = goal.z - pos.z, left = Math.hypot(dx, dz), last = one.next === one.path.length - 1;
          course = Math.atan2(dx, dz);
          if (left < (last ? 0.25 : 0.8)) one.next++;
          // Elle attend, sauf si l'on est déjà plus près du but qu'elle.
          const behind = Math.hypot(he.x - pos.x, he.z - pos.z);
          if (behind < one.gap || Math.hypot(he.x - goal.x, he.z - goal.z) < left) want = one.speed * (last ? clamp(left / 0.9, 0.35, 1) : 1);
        } else if (moved[one.who] < 0.15) one.done = true;
        moved[one.who] = walker.move(dt, { course, want, run: false, yaw: walker.face.value - Math.PI });
      }
      led = led.filter(one => !one.done);
      if (!free) return;
      const { brother } = walkers, push = drive.read(dt), pace = PACE[area];
      view.update(dt);
      const amount = running ? push.amount : 0, { yaw } = view, want = amount === 0 ? 0 : (push.run ? pace.run : pace.walk * Math.max(0.35, amount)) * factor;
      moved.brother = brother.move(dt, { course: amount === 0 ? brother.face.value : yaw + Math.PI - Math.atan2(push.x, push.y), want, run: push.run, yaw });
      const tall = lens.camera.getEngine().getScreenAspectRatio() < 1 ? 1.22 : 1;
      chases[area].update(dt, brother, moved.brother, amount > 0, view, far * tall * view.zoom);
      cut();
    },
    stride(id, dt) {
      if (dt <= 0 || !((id === 'brother' && free) || led.some(one => one.who === id))) return;
      const walker = walkers[id];
      walker.stride(dt, moved[id]);
      if (walker.gait.landed) stroll.onStep(id, moved[id]);
    },
    clear() {
      stroll.stop();
      led = [];
      hidden = '';
      stroll.burden = null;
    },
  };
  return stroll;
}
