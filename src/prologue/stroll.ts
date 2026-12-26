import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Chase, type Space } from '../map/chase';
import type { Drive } from '../map/drive';
import { Gesture } from '../map/gesture';
import type { Body } from '../map/plan';
import { wrap } from '../map/smooth';
import type { createView } from '../map/view';
import { Walker, type Terrain } from '../map/walker';
import { CELL, CHAMBER, CHURCH_FOOTPRINTS, DOOR, FENCE, FOOTPRINTS, GATE, LADDER, NAVE, NEIGHBOUR, PILLARS, PORCH, ROOM, roofAt, STAIR, STUMPS, TREE, YARD } from './house/layout';
import { churchCeiling, churchFloor, churchHalf } from './house/church';
import { courtAt, inNeighbour, pathAt } from './house/yard';
import type { Frame, Lens } from './lens';
import { HUMANS, type Human, type HumanId, type Side } from './types';

/**
 * Où l'on se promène. `house` : la pièce, porte fermée. `court` : la cour. `open` : la maison ouverte, la cour et la rue du village.
 * `ruins` : les mêmes, une fois le toit effondré. `church` : la vieille cathédrale, de la porte à la cave.
 */
export type Area = 'court' | 'house' | 'open' | 'ruins' | 'church';

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** Place d'un corps contre un mur, et entre deux personnes. */
const BODY = 0.42, ELBOW = 0.85;
interface Pace { walk: number; run: number; far: number }
/** Allures, en unités par seconde, et recul de la caméra : on ne court pas dans une petite pièce. */
const INSIDE: Pace = { walk: 2, run: 2.9, far: 3.7 }, OUTSIDE: Pace = { walk: 3, run: 5.6, far: 5 }, RUBBLE: Pace = { walk: 2.2, run: 4.2, far: 4.4 }, NAVES: Pace = { walk: 2.5, run: 4.6, far: 4.4 }, NARROW: Pace = { walk: 2, run: 3.4, far: 3.3 };
/** Dans la pièce, elle reste devant les murs : on ne voit jamais la maison coupée. */
const AWAY = 0.18;

const inRoom = (z: number) => z > -ROOM.z - 0.5;
/** Du plancher de la nef à l'escalier : on tient à côté de la trémie, ou dedans. */
const besideWell = (x: number, z: number) => z < STAIR.top && z > NAVE.north && Math.abs(x - NAVE.x) > STAIR.half + 0.1;
/** Hauteur du sol : la pièce est plate, la cour et la rue ont leurs pavés, la vieille cathédrale a ses marches. */
export const floorAt = (x: number, z: number): number => (x > 90 ? (besideWell(x, z) ? 0 : churchFloor(z)) : inRoom(z) ? 0 : courtAt(x, z));

const paceAt = (area: Area, { x, z }: { x: number; z: number }): Pace => {
  if (area === 'church') return z > STAIR.top ? NAVES : NARROW;
  if (area === 'house') return INSIDE;
  if (area === 'court') return OUTSIDE;
  return inRoom(z) || inNeighbour(x, z) ? (area === 'ruins' ? RUBBLE : INSIDE) : area === 'ruins' && z > YARD.north ? RUBBLE : OUTSIDE;
};

/** Ce qui change d'une scène à l'autre : jusqu'où l'on peut aller, et si la porte de la maison est fermée. */
export interface Bounds { north?: number; south?: number; shut?: boolean }

/** Entre la clôture du voisin et sa façade, ou chez lui. */
const atNeighbour = (x: number, z: number) => z < FENCE.south && z > FENCE.north && x < FENCE.x;

/** Retient le corps dans le lieu, et le fait glisser le long de ce qui l'arrête. */
export function hold(area: Area, body: Body, others: Iterable<{ x: number; z: number }> = [], { north = -Infinity, south = Infinity, shut = false }: Bounds = {}): void {
  const within = (low: number, high: number) => { if (body.z < low || body.z > high) { body.z = clamp(body.z, low, high); body.vz = 0; } };
  const across = (low: number, high: number) => { if (body.x < low || body.x > high) { body.x = clamp(body.x, low, high); body.vx = 0; } };
  const stand = (f: { x: number; z: number; halfX: number; halfZ: number }) => {
    const dx = body.x - f.x, dz = body.z - f.z, ox = f.halfX + BODY - Math.abs(dx), oz = f.halfZ + BODY - Math.abs(dz);
    if (ox <= 0 || oz <= 0) return;
    if (ox < oz) { body.x += Math.sign(dx || 1) * ox; body.vx = 0; } else { body.z += Math.sign(dz || 1) * oz; body.vz = 0; }
  };
  if (area === 'church') {
    within(Math.max(north, CELL.north + BODY), Math.min(south, NAVE.south - 0.6));
    const beside = besideWell(body.x, body.z);
    if (beside) within(NAVE.north + BODY, NAVE.south);
    const half = (beside ? NAVE.half : churchHalf(body.z)) - BODY;
    across(NAVE.x - half, NAVE.x + half);
    // Contre les murs qui portent une porte étroite, on ne passe que devant elle.
    for (const [z, open] of [[STAIR.bottom, STAIR.half], [LADDER.top, LADDER.half], [LADDER.bottom, LADDER.half]] as const) {
      if (Math.abs(body.x - NAVE.x) <= open - BODY + 0.02) continue;
      const inner = z === STAIR.bottom ? -1 : z === LADDER.top ? 1 : -1;
      if ((body.z - z) * inner > -0.01 && (body.z - z) * inner < BODY) { body.z = z + inner * BODY; body.vz = 0; }
    }
    for (const f of CHURCH_FOOTPRINTS) stand(f);
  } else {
    const low = area === 'court' ? YARD.north + 0.75 : area === 'house' ? -ROOM.z + 0.4 : PORCH.z + 1.2;
    within(Math.max(low, north), Math.min(south, area === 'court' ? -4.95 : ROOM.z - 0.4));
    if (area === 'house' || (area !== 'court' && inRoom(body.z))) across(0.4 - ROOM.x, ROOM.x - 0.4);
    else if (body.z > YARD.north - 0.4) across(0.6 - YARD.x, YARD.x - 0.6);
    else if (atNeighbour(body.x, body.z)) {
      const home = body.x < NEIGHBOUR.front + 0.1;
      within(home ? NEIGHBOUR.north + BODY : FENCE.north + BODY, home ? NEIGHBOUR.south - BODY : FENCE.south - BODY);
      across(NEIGHBOUR.back + BODY, Infinity);
    } else {
      // Passé le portail, on reste dans la rue. Devant la vieille cathédrale, c'est une place.
      const wide = 3.2 + 1.8 * clamp((-70 - body.z) / 6, 0, 1), fenced = body.z < FENCE.south && body.z > FENCE.north;
      across(fenced ? -Infinity : pathAt(body.z) - wide, pathAt(body.z) + wide);
    }
    const now = area === 'ruins' ? 'after' : 'before';
    for (const f of FOOTPRINTS) if (f.when === 'always' || f.when === now || (f.when === 'closed' && shut) || (f.when === 'open' && !shut && now === 'before')) stand(f);
  }
  for (const { x, z } of others) {
    const dx = body.x - x, dz = body.z - z, far = Math.hypot(dx, dz);
    if (far >= ELBOW || far < 1e-4) continue;
    body.x = x + (dx / far) * ELBOW; body.z = z + (dz / far) * ELBOW;
  }
}

/** Les murs entre l'œil et la pièce : on les retire, et ils reviennent dès que l'œil rentre. */
export function wallsBefore({ x, z }: { x: number; z: number }): readonly Side[] {
  const sides: Side[] = [];
  if (z < -ROOM.z - 0.9 || x > 90) return sides;
  if (z > ROOM.z - 0.2) sides.push('south');
  if (z < -ROOM.z + 0.2 && Math.abs(x - DOOR.x) > DOOR.half) sides.push('north');
  if (x > ROOM.x - 0.2) sides.push('east');
  if (x < -ROOM.x + 0.2) sides.push('west');
  return sides;
}

/** Où la caméra peut aller. */
const spaces = (shut: () => boolean): Record<Area, Space> => {
  /** Le battant ouvert cache la moitié du mur : elle ne passe pas derrière. */
  const leaf = (x: number, z: number) => x > 3.05 && z < -1.95 && !shut();
  const room = (x: number, z: number) => Math.abs(x) < ROOM.x - AWAY && Math.abs(z) < ROOM.z - AWAY && !leaf(x, z), crown = (x: number, z: number) => Math.hypot(x - TREE.x, z - TREE.z) > 2.2;
  const yard = (x: number, z: number) => Math.abs(x) < YARD.x - 0.15 && z < -4.55 && z > YARD.north + 0.4 && crown(x, z), through = (x: number, z: number) => Math.abs(x - GATE.x) < GATE.half - 0.25 && Math.abs(z - YARD.north) < 0.6;
  const ahead = (x: number, z: number) => Math.abs(x - DOOR.x) < DOOR.half - 0.12 && z < -3.3 && z > -4.6;
  const lane = (x: number, z: number) => z < YARD.north - 0.4 && z > PORCH.z + 0.6 && Math.abs(x - pathAt(z)) < 3.7 + 2.5 * clamp((-70 - z) / 6, 0, 1);
  const { front, back, north, south, door } = NEIGHBOUR;
  const visit = (x: number, z: number) => (x < front - AWAY && x > back + AWAY && z > north + AWAY && z < south - AWAY) || (x >= front - 0.3 && x < front + 0.7 && Math.abs(z - door.z) < door.half - 0.12) || (x > front + 0.65 && x < FENCE.x + 0.5 && z < FENCE.south && z > FENCE.north);
  const village = (x: number, z: number) => room(x, z) || ahead(x, z) || yard(x, z) || through(x, z) || lane(x, z) || visit(x, z);
  const ruins = (x: number, z: number) => (z > -4.6 ? Math.abs(x) < ROOM.x - AWAY && z < ROOM.z - AWAY : village(x, z));
  const church = (x: number, z: number) => {
    const dx = Math.abs(x - NAVE.x);
    if (z > NAVE.south - 0.4 || z < CELL.north + 0.25 || dx > churchHalf(z) - 0.2) return besideWell(x, z) && dx < NAVE.half - 0.2;
    if (z > NAVE.north && PILLARS.some(p => Math.hypot(dx - NAVE.aisle, z - p) < 0.6)) return false;
    return z > CHAMBER.south || !STUMPS.some(([sx, sz]) => Math.hypot(x - NAVE.x - sx, z - sz) < 0.62);
  };
  const beam = (z: number) => Math.min(2.7, roofAt(z) - 0.4), /** Dessous des poutres, puis dessous du toit qui déborde. */
  low = (x: number, z: number) => (Math.abs(z) < ROOM.z + 2 && Math.abs(x) < ROOM.x + 1.4 ? beam(Math.abs(z)) : inNeighbour(x, z) ? NEIGHBOUR.y + NEIGHBOUR.high - 0.3 : 9);
  const of = (open: Space['open'], ceiling: Space['ceiling']): Space => ({ open, free: open, ceiling, ground: floorAt });
  return { court: of(yard, low), house: of(room, (_, z) => beam(z)), open: of(village, low), ruins: of(ruins, (x, z) => (inNeighbour(x, z) ? NEIGHBOUR.y + NEIGHBOUR.high - 0.3 : 8)), church: of(church, (_, z) => churchCeiling(z)) };
};

/** `ms` : le temps que met la caméra à venir dans son dos. `pace` : son allure, 1 d'habitude. `far` : son recul, 1 d'habitude. */
export interface Freedom extends Bounds { ms?: number; yaw?: number; pitch?: number; far?: number; pace?: number }

export interface Stroll {
  /** Le joueur dirige le frère. */
  readonly free: boolean;
  readonly area: Area;
  readonly walkers: Record<HumanId, Walker>;
  /** Son allure en ce moment, en unités par seconde. */
  readonly speed: number;
  /** Quelqu'un qu'il porte : on ne bute pas contre lui. */
  burden: HumanId | null;
  /** Donne la main au joueur, la caméra dans le dos. `ms` : le temps qu'elle met à venir. */
  start(area: Area, options?: Freedom): void;
  stop(): void;
  /** Elle marche devant et attend quand on traîne. */
  lead(who: HumanId, path: readonly Vector3[], options?: { speed?: number; gap?: number }): { readonly done: boolean };
  /** Elle marche derrière lui, là où il est passé. Rend de quoi l'arrêter. */
  tail(who: HumanId, gap: number): () => void;
  /** Met un genou à terre, en partie ou tout à fait, et y reste. `part` à 0 : se relève. */
  kneel(who: HumanId, part: number, seconds: number): void;
  /** Recul possible pour la caméra, de là vers cette direction, sans dépasser `far`. */
  sight(from: { x: number; z: number }, dx: number, dz: number, far: number): number;
  /** Avant la pose des corps : où ils sont. `real` : le temps de la main et de l'œil, qui ne ralentissent jamais. */
  move(dt: number, real: number): void;
  /** Après la pose de celui-ci : comment ses jambes l'y portent. */
  stride(who: HumanId, dt: number): void;
  /** Un pied vient de se poser. */
  onStep: (who: HumanId, speed: number) => void;
  clear(): void;
}

interface Led { who: HumanId; path: readonly Vector3[]; next: number; speed: number; gap: number; done: boolean; /** Ses pas à lui, à remettre dans l'ordre : elle le suit. */ crumbs?: Vector3[] }
/** Entre deux pas retenus. */
const CRUMB = 0.55;

export function createStroll({ cast, lens, view, drive }: { cast: Record<HumanId, Human>; lens: Lens; view: ReturnType<typeof createView>; drive: Drive }): Stroll {
  const moved: Record<HumanId, number> = { brother: 0, sister: 0, mother: 0, stranger: 0 };
  let area: Area = 'court', free = false, back = 1, factor = 1, led: Led[] = [], bounds: Bounds = {};
  const others: { x: number; z: number }[] = [];
  const terrain: Terrain = {
    ground: floorAt,
    slide(body) {
      others.length = 0;
      for (const id of HUMANS) if (id !== 'brother' && id !== stroll.burden && cast[id].root.isEnabled()) others.push(cast[id].root.position);
      hold(area, body, others, bounds);
    },
  };
  // Tout de suite, tant que les corps sont dans leur pose de repos : la marche y mesure leurs jambes.
  const walkers = Object.fromEntries(HUMANS.map(id => [id, new Walker(cast[id].root, id === 'brother' ? terrain : { ground: floorAt, slide: () => {} })])) as Record<HumanId, Walker>;
  const chases = Object.fromEntries(Object.entries(spaces(() => bounds.shut ?? false)).map(([id, space]) => [id, new Chase(space)])) as Record<Area, Chase>;
  const track = (out: Frame) => { const { eye, aim, fov } = chases[area]; out.eye.copyFrom(eye); out.at.copyFrom(aim); out.fov = fov; };
  /** Ceux qui sont un genou à terre. `until` : le temps qu'ils mettent encore à se relever. */
  const kneeling = new Map<HumanId, { gesture: Gesture; until: number }>();
  const upright = (id: HumanId) => { kneeling.get(id)?.gesture.drop(); kneeling.delete(id); };
  const settle = (id: HumanId) => { const { position, rotation } = cast[id].root; walkers[id].place(position.x, position.z, rotation.y); moved[id] = 0; };

  const stroll: Stroll = {
    walkers,
    burden: null,
    onStep: () => {},
    get free() { return free; },
    get area() { return area; },
    get speed() { return moved.brother; },
    start(where, { ms = 900, yaw, pitch = 0.1, far = 1, pace = 1, ...limits } = {}) {
      area = where; back = far; free = true; factor = pace; bounds = limits;
      upright('brother');
      settle('brother');
      cast.brother.play('Idle', { loop: true, fadeMs: 260 });
      view.look(yaw ?? wrap(walkers.brother.face.value - Math.PI), pitch);
      drive.clear();
      chases[area].snap(walkers.brother.pos);
      // Une image pour rien : elle trouve sa place derrière lui avant qu'on la voie.
      for (let i = 0; i < 40; i++) chases[area].update(0.05, walkers.brother, 0, false, view, paceAt(area, walkers.brother.pos).far * back);
      lens.follow(track, ms, cast.brother.root.position);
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
    tail(who, gap) {
      led = led.filter(one => one.who !== who);
      settle(who);
      const one: Led = { who, path: [], next: 0, speed: 0, gap, done: false, crumbs: [cast.brother.root.position.clone()] };
      led.push(one);
      return () => {
        led = led.filter(other => other !== one);
        moved[who] = 0;
        if (cast[who].root.isEnabled()) cast[who].play('Idle', { loop: true, fadeMs: 260 });
      };
    },
    kneel(who, part, seconds) {
      let one = kneeling.get(who);
      if (!one) {
        if (part === 0) return;
        settle(who);
        cast[who].play('Idle', { loop: true, fadeMs: 260 });
        kneeling.set(who, (one = { gesture: new Gesture(walkers[who]), until: Infinity }));
      }
      one.until = part === 0 ? seconds : Infinity;
      one.gesture.pose(part === 0 ? 'stand' : 'kneel', part, seconds);
    },
    sight({ x, z }, dx, dz, most) {
      // Avant qu'il ne marche, le lieu se lit à l'endroit où l'on est.
      const { space } = chases[x > 90 ? 'church' : area === 'church' || (area === 'court' && inRoom(z)) ? 'open' : area];
      for (let k = 0.6; k <= most; k += 0.15) if (!space.open(x + dx * k, z + dz * k)) return Math.max(0, k - 0.35);
      return most;
    },
    move(dt, real) {
      if (dt <= 0) return;
      for (const [id, one] of kneeling) {
        const walker = walkers[id];
        moved[id] = walker.move(dt, { course: walker.face.value, want: 0, run: false, yaw: walker.face.value - Math.PI });
        if ((one.until -= dt) <= 0) upright(id);
      }
      for (const one of led) if (one.crumbs) {
        const { crumbs } = one, walker = walkers[one.who], { pos } = walker, he = cast.brother.root.position, last = crumbs.at(-1)!;
        if (Math.hypot(he.x - last.x, he.z - last.z) > CRUMB) crumbs.push(he.clone());
        while (crumbs.length > 1 && Math.hypot(crumbs[0]!.x - pos.x, crumbs[0]!.z - pos.z) < 0.5) crumbs.shift();
        const { x, z } = crumbs[0]!, left = Math.hypot(x - pos.x, z - pos.z) + (crumbs.length - 1) * CRUMB, over = Math.min(left, Math.hypot(he.x - pos.x, he.z - pos.z)) - one.gap;
        // Elle presse le pas quand il s'éloigne, et s'arrête à trois pas de lui.
        const want = over <= 0 ? 0 : Math.min(5, 1.1 + over * 1.6), course = want > 0 ? Math.atan2(x - pos.x, z - pos.z) : walker.face.value;
        moved[one.who] = walker.move(dt, { course, want, run: want > 3.4, yaw: walker.face.value - Math.PI });
      }
      for (const one of led) {
        if (one.crumbs) continue;
        const walker = walkers[one.who], goal = one.path[one.next], { pos } = walker, he = cast.brother.root.position;
        let want = 0, course = walker.face.value;
        if (goal) {
          const dx = goal.x - pos.x, dz = goal.z - pos.z, left = Math.hypot(dx, dz), last = one.next === one.path.length - 1;
          course = Math.atan2(dx, dz);
          if (left < (last ? 0.25 : 0.8)) one.next++;
          // Elle attend, sauf si l'on est déjà plus près de l'arrivée qu'elle.
          const behind = Math.hypot(he.x - pos.x, he.z - pos.z), end = one.path[one.path.length - 1]!;
          if (behind < one.gap || Math.hypot(he.x - end.x, he.z - end.z) < Math.hypot(end.x - pos.x, end.z - pos.z)) want = one.speed * (last ? clamp(left / 0.9, 0.35, 1) : 1);
        } else if (moved[one.who] < 0.15) one.done = true;
        moved[one.who] = walker.move(dt, { course, want, run: false, yaw: walker.face.value - Math.PI });
      }
      led = led.filter(one => !one.done);
      if (!free) return;
      const { brother } = walkers, push = drive.read(real), pace = paceAt(area, brother.pos);
      view.update(real);
      const { amount } = push, { yaw } = view, want = amount === 0 ? 0 : (push.run ? pace.run : pace.walk * Math.max(0.35, amount)) * factor;
      moved.brother = brother.move(dt, { course: amount === 0 ? brother.face.value : yaw + Math.PI - Math.atan2(push.x, push.y), want, run: push.run, yaw });
      const tall = lens.camera.getEngine().getScreenAspectRatio() < 1 ? 1.22 : 1;
      chases[area].update(real, brother, moved.brother, amount > 0, view, pace.far * back * tall * view.zoom);
    },
    stride(id, dt) {
      const down = kneeling.get(id);
      if (dt <= 0 || !((id === 'brother' && free) || down || led.some(one => one.who === id))) return;
      const walker = walkers[id];
      down?.gesture.lead(dt);
      walker.stride(dt);
      if (walker.gait.landed) stroll.onStep(id, moved[id]);
    },
    clear() {
      stroll.stop();
      led = [];
      for (const id of [...kneeling.keys()]) upright(id);
      stroll.burden = null;
    },
  };
  return stroll;
}
