import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Clock } from '../input/clock';
import { mix, smoothstep, wrap } from '../map/smooth';
import { twistBone } from '../scene/pose';
import type { createView } from '../map/view';
import type { Tempo } from '../scene/tempo';
import type { Corner, Duel, Fighter } from './duel';
import { Interrupted, type Flow } from './flow';
import type { Grip } from './grip';
import type { Impacts } from './impacts';
import type { Lens } from './lens';
import type { Props } from './props';
import type { Streaks } from './streaks';
import { ROOM } from './house/layout';
import { inNeighbour, pavedAt } from './house/yard';
import { findLimb, reachFor, type Limb } from '../scene/reach';
import { readingMs, type Line, type Saved } from './script';
import { heading, spot } from './shots';
import { floorAt, type Area, type Freedom, type Stroll } from './stroll';
import type { Sounds } from './sound';
import { HUMANS, type House, type Human, type HumanId, type Mark, type MarkId, type Mood } from './types';
import type { Option, Ui } from './ui';

type View = ReturnType<typeof createView>;
export interface Answers {
  /** Qui il a portée hors de la vieille cathédrale. */
  saved: Saved;
}

/** Le plateau : le décor, les gens, et de quoi écrire une scène de haut en bas. */
export interface Stage {
  readonly flow: Flow;
  readonly clock: Clock;
  readonly tempo: Tempo;
  readonly ui: Ui;
  readonly lens: Lens;
  readonly sound: Sounds;
  readonly duel: Duel;
  readonly impacts: Impacts;
  readonly house: House;
  readonly cast: Record<HumanId, Human>;
  readonly props: Props;
  readonly streaks: Streaks;
  readonly answers: Answers;
  readonly stroll: Stroll;
  readonly grip: Grip;
  readonly view: View;
  /** Écran plus haut que large : on recule, et on vise l'essentiel. */
  readonly narrow: boolean;
  /** Vitesse des corps et du décor. L'histoire, elle, garde son rythme. */
  pace: number;

  wait(ms: number): Promise<void>;
  over(ms: number, frame: (progress: number) => void): Promise<void>;
  /** Installe le lieu et les gens, derrière le rideau. Ceux qui ne sont pas cités sortent. */
  set(scene: { mood: Mood; shutters?: number; candle?: number; roof?: number; door?: number; chamber?: number; chest?: boolean; fence?: number; gate?: number; people: readonly HumanId[] }): void;
  place(who: HumanId, where: MarkId | Mark, clip: string, options?: { seated?: boolean }): void;
  mark(id: MarkId): Mark;
  /** Marche jusqu'à ce point, puis s'arrête dans ce geste. */
  walk(who: HumanId, to: Vector3, options?: { speed?: number; clip?: string; then?: string; facing?: number; along?: (z: number) => number }): Promise<void>;
  turn(who: HumanId, to: number | Vector3, ms: number): Promise<void>;
  /** Une réplique, le temps de la lire. Entrée, Espace, un clic ou un toucher passent à la suite. */
  say(line: Line): Promise<void>;
  /** Un échange, réplique après réplique : ceux qui écoutent regardent celui qui parle. `gaze` : faux pour laisser chacun regarder où il veut. */
  talk(lines: readonly Line[], options?: { gaze?: boolean }): Promise<void>;
  ask<T extends string>(options: readonly Option<T>[], title: string): Promise<T>;
  /** Demande vers qui il court. La réponse est celle qu'il atteint. `lean` : vers laquelle il penche (−1 : aucune), et où il en est du chemin. */
  choose<T extends string>(options: readonly (Option<T> & { where: Vector3 })[], title: string, radius: number, lean: (toward: number, share: number) => void): Promise<T>;
  /** Attend que le joueur agisse. */
  act(text: string): Promise<void>;
  /** Attend que le joueur garde la touche appuyée tout ce temps. S'il lâche, il perd peu à peu ce qu'il avait. `frame` : où il en est, de 0 à 1, et s'il tient. */
  hold(text: string, ms: number, frame?: (share: number, held: boolean) => void): Promise<void>;
  /** Rend le frère au joueur : il marche lui-même, la caméra dans le dos. */
  free(area: Area, options?: Freedom): void;
  /** L'histoire reprend la main. */
  take(): void;
  /** Attend que le joueur soit là. Avec un texte, qu'il soit là et qu'il agisse. `lost` : ce qui fait tout manquer ; rend alors faux. */
  arrive(where: Vector3, radius: number, text?: string, lost?: () => boolean): Promise<boolean>;
  /** Un mot quand il passe par là, une seule fois. */
  notice(where: Vector3, radius: number, text: string, ms?: number): void;
  /** La caméra dans le dos de quelqu'un que l'histoire dirige : elle tourne autour, elle ne coupe pas. */
  orbit(who: Human, from: Orbit, ms?: number): Turning;
  /** Quelqu'un ouvre la marche, et attend quand on traîne. */
  lead(who: HumanId, path: readonly Vector3[], options?: { speed?: number; gap?: number }): Promise<void>;
  /** Quelqu'un le suit, dans ses pas, à cette distance. Rend de quoi l'arrêter. */
  tail(who: HumanId, gap: number): () => void;
  /** Son épée à la ceinture, ou dans sa main. */
  sheathe(on: boolean): void;
  /** La bougie de l'autel : dans sa main gauche, ou là où elle est. */
  light(held: boolean): void;
  /** S'assied à cette place, ou se relève devant elle. La petite ne sait que rester assise. */
  sit(who: 'brother' | 'mother', where: MarkId | Mark, ms?: number): Promise<void>;
  rise(where: Vector3, ms?: number): Promise<void>;
  /** Le frère prend la petite dans ses bras, puis la pose là. */
  lift(ms?: number): Promise<void>;
  lay(where: Mark, tilt: number, ms?: number): Promise<void>;
  /** Tend le bras de quelqu'un vers un point, ou vers quelqu'un. `null` : le relâche. */
  reach(who: HumanId, side: 'left' | 'right', target: Vector3 | TransformNode | null, ms?: number): void;
  /** Laisse tomber le buste et la tête en avant, de 0 à 1 : la fatigue, le chagrin, le sommeil. */
  slump(who: HumanId, amount: number, ms?: number): void;
  /** Met un genou à terre et y reste. `part` : 1 tout à fait, 0 se relève. */
  kneel(who: HumanId, part: number, ms?: number): Promise<void>;
  /** Porte quelque chose devant lui, à deux mains. Rend l'endroit où l'accrocher. */
  bear(on: boolean): TransformNode;
  /** Bruit de tissu : quelqu'un se lève, se retourne, serre quelqu'un. */
  rustle(volume?: number): void;
  corner(who: HumanId, home: Vector3, idle: string): Corner;
  /** Le joueur vient d'appuyer pour avancer ou pour agir. */
  nudge(): void;
  /** Nombre d'appuis reçus depuis le début de la scène. */
  readonly presses: number;
  /** Où le joueur est attendu en ce moment. */
  readonly awaited: Vector3 | null;
  update(dtMs: number, nowMs: number): void;
  /** Remet tout au repos entre deux scènes. */
  clear(): void;
}

/** Sa place dans le dos de quelqu'un. `yaw` : vers où elle regarde. `far`, `side`, `up` : son recul, son décalage à droite, sa hauteur. `ahead`, `lift` : le point qu'elle vise, devant lui. */
export interface Orbit { yaw: number; far: number; side: number; up: number; ahead: number; lift: number; fov: number }
export interface Turning { to(next: Partial<Orbit>, ms: number): Promise<void> }

type Reach = { limb: Limb; target: Vector3; node: TransformNode | null; amount: number; from: number; to: number; at: number; ms: number };

/** Vitesse où les pieds ne glissent pas, en unités par seconde, pour quelqu'un de 2,6 unités. */
const STRIDE: Record<string, number> = { Walking_A: 2.1, Running_A: 5.6 };
const HEIGHT: Record<HumanId, number> = { brother: 1, mother: 0.92, sister: 0.74, stranger: 0.97 };
/** Durée d'une foulée de deux pas, en ms, et poids de chacun sur le sol. */
const CYCLE: Record<string, number> = { Walking_A: 1070, Running_A: 800 };
const TREAD: Record<HumanId, number> = { brother: 1, mother: 0.75, sister: 0.55, stranger: 0.8 };
const STONES = ['p-stone1', 'p-stone2', 'p-stone3'] as const;
const EARTHS = ['p-earth1', 'p-earth2', 'p-earth3'] as const;
const CLOTHS = ['p-cloth1', 'p-cloth2', 'p-cloth3'] as const;

export function createStage(kit: Pick<Stage, 'flow' | 'clock' | 'tempo' | 'ui' | 'lens' | 'sound' | 'duel' | 'impacts' | 'house' | 'cast' | 'props' | 'streaks' | 'answers' | 'stroll' | 'grip' | 'view'>): Stage {
  const { flow, ui, sound, house, cast, stroll, grip } = kit, people = HUMANS;
  let presses = 0;
  let nudged = false;
  /** Répliques en cours : l'invite attend qu'elles soient dites. */
  let speaking = 0;
  let held = false;
  let awaited: Vector3 | null = null;
  /** Celui qu'on suit, tant qu'il ouvre la marche. */
  let guide: Vector3 | null = null;
  const reaches = new Map<string, Reach>();
  for (const id of people) for (const side of ['left', 'right'] as const) {
    reaches.set(`${id}-${side}`, { limb: findLimb(cast[id].root, side === 'left' ? 'l' : 'r'), target: new Vector3(), node: null, amount: 0, from: 0, to: 0, at: 0, ms: 1 });
  }
  const direction = new Vector3();
  let steps = 0, folds = 0;
  /** Un pas, sur la pierre de la maison ou la terre de la cour. */
  const tread = (who: HumanId, heavy: number) => {
    const { x, z } = cast[who].root.position;
    const [near, far] = [x > 90 || z > -ROOM.z - 0.3 || (!inNeighbour(x, z) && pavedAt(x, z) > 0.5), Vector3.Distance(cast[who].root.position, kit.lens.camera.position)];
    sound.play((near ? STONES : EARTHS)[steps++ % 3]!, { volume: TREAD[who] * heavy * Math.min(1, 4.5 / Math.max(1, far)), rate: 0.94 + 0.05 * (steps % 4), pan: Math.max(-0.7, Math.min(0.7, (x - kit.lens.camera.position.x) * 0.12)) });
  };
  stroll.onStep = (who, speed) => tread(who, speed > 3.5 ? 1.5 : 1);
  const backs = Object.fromEntries(people.map(id => {
    const nodes = cast[id].root.getDescendants(false) as TransformNode[];
    const [hips, spine, chest, head] = ['hips', 'spine', 'chest', 'head'].map(name => nodes.find(n => n.name === name)!);
    return [id, { hips: hips!, spine: spine!, chest: chest!, head: head!, from: 0, to: 0, at: 0, ms: 1 }];
  })) as Record<HumanId, { hips: TransformNode; spine: TransformNode; chest: TransformNode; head: TransformNode; from: number; to: number; at: number; ms: number }>;
  const since = ({ from, to, at, ms }: { from: number; to: number; at: number; ms: number }) => mix(from, to, smoothstep(0, 1, Math.min(1, (flow.now - at) / ms)));

  /** La petite dans les bras de son frère : de 0, là où elle était, à 1. */
  const arms = { held: false, share: 0, from: new Vector3(), turn: 0 };
  const cradle = [new TransformNode('cradle-l', kit.lens.camera.getScene()), new TransformNode('cradle-r', kit.lens.camera.getScene())] as const;
  const lap = new Vector3();
  /** Couchée en travers de ses avant-bras, la tête du côté de sa main gauche. */
  const carry = () => {
    const { sister, brother } = cast, way = heading(brother.root.rotation.y, direction), chest = spot(brother.chest);
    const turn = brother.root.rotation.y - Math.PI / 2;
    sister.root.rotation.set(0, arms.turn + wrap(turn - arms.turn) * arms.share, 0);
    const hips = spot(backs.sister.hips, lap).subtractInPlace(sister.root.position);
    const x = chest.x + way.x * 0.52, y = chest.y - 0.42, z = chest.z + way.z * 0.52;
    sister.root.position.set(mix(arms.from.x, x - hips.x, arms.share), mix(arms.from.y, y - hips.y, arms.share), mix(arms.from.z, z - hips.z, arms.share));
    for (const [i, side] of [1, -1].entries()) cradle[i]!.position.set(x + way.z * 0.42 * side - way.x * 0.04, y - 0.16, z - way.x * 0.42 * side - way.z * 0.04);
    for (const node of cradle) node.computeWorldMatrix(true);
  };

  /** Là où il tient la bougie : devant lui, un peu à gauche. La flamme est juste au-dessus de sa main. */
  const grasp = new TransformNode('candle-grasp', kit.lens.camera.getScene()), flame = new Vector3(), foot = new Vector3();
  grasp.parent = cast.brother.root;
  grasp.position.set(0.44, 1.62, 0.66);
  const tray = new TransformNode('tray', kit.lens.camera.getScene()), grips = [1, -1].map(side => {
    const node = new TransformNode('tray-grip', kit.lens.camera.getScene());
    node.parent = tray;
    node.position.set(side * 0.2, -0.02, -0.02);
    return node;
  });
  tray.parent = cast.brother.root;
  tray.position.set(0, 1.42, 0.72);
  const marks = Object.fromEntries(Object.entries(house.marks).map(([id, { position, facing }]) => [id, { position: new Vector3(position.x, position.y + floorAt(position.x, position.z), position.z), facing }])) as Record<MarkId, Mark>;

  /** Où sont ses pieds quand il est assis là. */
  const seated = (who: HumanId, { position, facing }: Mark, clip = 'Sit_Chair_Idle') => {
    const { root } = cast[who], stood = root.position.clone(), turned = root.rotation.y;
    stage.place(who, { position, facing }, clip, { seated: true });
    const found = root.position.clone();
    root.position.copyFrom(stood);
    root.rotation.y = turned;
    return found;
  };

  const stage: Stage = {
    ...kit,
    pace: 1,
    get narrow() {
      return kit.lens.camera.getEngine().getScreenAspectRatio() < 1;
    },
    get awaited() {
      return awaited ?? guide;
    },
    get presses() {
      return presses;
    },
    wait: ms => flow.wait(ms),
    over: (ms, frame) => flow.over(ms, frame),
    mark: id => marks[id],
    set({ mood, shutters = 0, candle = 0, roof = mood === 'dawn' ? 1 : 0, door = 0, chamber = 0, chest = mood !== 'fire' && mood !== 'dawn', fence = 1, gate = 0, people: present }) {
      house.setMood(mood);
      house.tearRoof(roof);
      house.setShutters(shutters);
      house.setCandle(candle);
      if (roof === 0) house.setDoor(door);
      house.setChamber(chamber);
      house.setChest(chest);
      house.setFence(fence);
      house.setGate(gate);
      if (mood === 'church') house.candles.reset();
      for (const id of people) cast[id].setEnabled(present.includes(id));
    },
    place(who, where, clip, { seated = false } = {}) {
      const { position, facing } = typeof where === 'string' ? marks[where] : where;
      const { root } = cast[who];
      root.position.copyFrom(position);
      root.rotation.set(0, facing, 0);
      cast[who].play(clip, { loop: true, fadeMs: 0 });
      cast[who].look(null);
      cast[who].update(0, kit.clock.now);
      if (!seated) return;
      // Le geste recule le bassin derrière ses pieds : c'est le bassin qu'on pose sur la chaise.
      const hips = spot(backs[who].hips);
      const way = heading(facing);
      root.position.x += position.x - way.x * 0.06 - hips.x;
      root.position.z += position.z - way.z * 0.06 - hips.z;
      root.position.y += position.y + house.seat + SITTING * HEIGHT[who] - hips.y;
    },
    async walk(who, to, { speed = 1, clip = 'Walking_A', then = 'Idle', facing, along } = {}) {
      const { root } = cast[who];
      const pace = (STRIDE[clip] ?? 2.1) * HEIGHT[who] * speed;
      const from = root.position.clone();
      to.subtractToRef(from, direction);
      const length = Math.hypot(direction.x, direction.z);
      const course = Math.atan2(direction.x, direction.z);
      cast[who].play(clip, { loop: true, fadeMs: 220, speed });
      const start = root.rotation.y;
      const ms = (length / pace) * 1000;
      const stride = (CYCLE[clip] ?? 1070) / speed / 2;
      let landed = 0;
      await flow.over(ms, k => {
        // Deux pas par foulée : le premier pied se pose au quart du geste.
        if (Math.floor((k * ms) / stride + 0.5) > landed) {
          landed++;
          tread(who, clip === 'Running_A' ? 1.5 : 1);
        }
        // Il part et s'arrête sans à-coup.
        const travelled = k * ms < 300 || (1 - k) * ms < 300 ? smoothstep(0, 1, k) * 0.5 + k * 0.5 : k;
        const { x, z } = root.position;
        Vector3.LerpToRef(from, to, travelled, root.position);
        if (along) root.position.x = along(root.position.z);
        root.position.y = floorAt(root.position.x, root.position.z);
        const way = along && k > 0 ? Math.atan2(root.position.x - x, root.position.z - z) : course;
        root.rotation.y = start + wrap(way - start) * smoothstep(0, 1, Math.min(1, (k * ms) / 320));
      });
      cast[who].play(then, { loop: true, fadeMs: 260 });
      if (facing !== undefined) await stage.turn(who, facing, 380);
    },
    async turn(who, to, ms) {
      const { root } = cast[who];
      const goal = typeof to === 'number' ? to : Math.atan2(to.x - root.position.x, to.z - root.position.z);
      const start = root.rotation.y;
      const gap = wrap(goal - start);
      await flow.over(ms, k => {
        root.rotation.y = start + gap * smoothstep(0, 1, k);
      });
    },
    async say(line) {
      const speaker = cast[line.who];
      speaking++;
      ui.line(line);
      speaker.talk(true);
      const ms = readingMs(line.text);
      const start = flow.now;
      const quiet = start + Math.min(ms * 0.82, 240 + line.text.length * 58);
      nudged = false;
      await flow.until(() => {
        if (flow.now >= quiet) speaker.talk(false);
        // Un appui trop rapide vient du geste d'avant.
        if (nudged && flow.now - start < 260) nudged = false;
        return nudged || flow.now - start >= ms;
      });
      speaker.talk(false);
      ui.line(null);
      speaking--;
      nudged = false;
      await flow.wait(170);
    },
    async talk(lines, { gaze = true } = {}) {
      const eyes = (id: HumanId) => cast[id].eyes.getAbsolutePosition();
      let before: HumanId | null = null;
      for (const line of lines) {
        const { who, feel, wait = 0 } = line;
        if (wait > 0) await flow.wait(wait);
        if (feel) cast[who].feel(feel, 300);
        if (gaze) {
          const other = line.to ?? (before && before !== who ? before : who === 'brother' ? 'sister' : 'brother');
          if (cast[other].root.isEnabled()) cast[who].look(eyes(other));
          for (const id of people) if (id !== who && cast[id].root.isEnabled()) cast[id].look(eyes(who));
        }
        before = who;
        await stage.say(line);
      }
    },
    async ask(options, title) {
      const question = ui.ask(options, 'list', title);
      // La souris redevient un curseur, le temps de répondre.
      kit.view.release();
      await flow.until(() => question.picked !== null);
      void kit.view.capture();
      sound.play('confirm', { volume: 0.7 });
      await flow.wait(520);
      ui.answered();
      return question.picked!;
    },
    async choose(options, title, radius, lean) {
      const question = ui.ask(options, 'sides', title), { position } = cast.brother.root;
      const gap = ({ x, z }: Vector3) => Math.hypot(position.x - x, position.z - z), first = options.map(({ where }) => gap(where));
      let toward = -1;
      await flow.until(() => {
        let next = -1, most = 0.05;
        for (const [i, { id, where }] of options.entries()) {
          const left = gap(where), share = Math.min(1, (first[i]! - left) / (first[i]! - radius));
          if (share > most) { next = i; most = share; }
          if (left < radius) question.pick(id);
        }
        if (next !== toward) question.lean((toward = next));
        lean(toward, toward < 0 ? 0 : most);
        return question.picked !== null;
      });
      sound.play('confirm', { volume: 0.7 });
      void flow.wait(900).then(ui.answered, () => {});
      return question.picked!;
    },
    async act(text) {
      ui.prompt('act', text);
      nudged = false;
      await flow.until(() => nudged);
      nudged = false;
      ui.prompt(null);
    },
    async hold(text, ms, frame) {
      let share = 0, last = flow.now;
      ui.prompt('act', text, 0);
      await flow.until(() => {
        const passed = flow.now - last, { held } = grip;
        last = flow.now;
        share = Math.min(1, Math.max(0, share + (held ? passed / ms : (-passed / ms) * 0.8)));
        ui.held(share);
        frame?.(share, held);
        return share >= 1;
      });
      nudged = false;
      ui.prompt(null);
    },
    free: (area, options) => stroll.start(area, options),
    take() {
      stroll.stop();
      ui.goal(null);
    },
    async arrive(where, radius, text, lost = () => false) {
      const { position } = cast.brother.root;
      const near = () => Math.hypot(position.x - where.x, position.z - where.z) < radius;
      awaited = where;
      let missed = false, shown = false;
      if (text === undefined) {
        await flow.until(() => (missed = lost()) || near());
        awaited = null;
        return !missed;
      }
      await flow.until(() => {
        if ((missed = lost())) return true;
        const here = near() && speaking === 0;
        if (here !== shown) {
          shown = here;
          nudged = false;
          ui.prompt(here ? 'act' : null, text);
        }
        return here && nudged;
      });
      awaited = null;
      nudged = false;
      ui.prompt(null);
      return !missed;
    },
    notice(where, radius, text, ms = 3200) {
      const { position } = cast.brother.root;
      void flow.until(() => Math.hypot(position.x - where.x, position.z - where.z) < radius).then(async () => {
        ui.note(text);
        await flow.wait(ms);
        ui.note(null);
      }).catch(() => {});
    },
    orbit(who, from, ms = 0) {
      const now = { ...from }, way = new Vector3();
      let turn = 0;
      kit.lens.follow(out => {
        const { eye, at } = out;
        const { x, y, z } = who.root.position;
        heading(now.yaw, way);
        eye.set(x - way.x * now.far - way.z * now.side, y + now.up, z - way.z * now.far + way.x * now.side);
        at.set(x + way.x * now.ahead - way.z * now.side * 0.4, y + now.lift, z + way.z * now.ahead + way.x * now.side * 0.4);
        out.fov = now.fov;
      }, ms);
      return {
        to(next, during) {
          const mine = ++turn, start = { ...now }, goal = { ...now, ...next };
          goal.yaw = start.yaw + wrap(goal.yaw - start.yaw);
          return flow.over(during, k => {
            if (mine !== turn) return;
            const t = smoothstep(0, 1, k);
            for (const key of Object.keys(now) as (keyof Orbit)[]) now[key] = mix(start[key], goal[key], t);
          });
        },
      };
    },
    async lead(who, path, options) {
      const walk = stroll.lead(who, path, options);
      guide = cast[who].root.position;
      await flow.until(() => walk.done);
      guide = null;
    },
    tail: (who, gap) => stroll.tail(who, gap),
    async sit(who, where, ms = 1000) {
      const mark = typeof where === 'string' ? marks[where] : where, { root } = cast[who], from = root.position.clone(), start = root.rotation.y;
      const goal = seated(who, mark), down = who === 'brother' ? 'Sit_Chair_Down' : 'Sit_Chair_StandUp', long = cast[who].duration(down);
      stage.rustle(0.6);
      cast[who].play('Idle', { loop: true, fadeMs: 0 });
      await flow.over(ms, k => {
        // Leur mère n'a que le geste de se lever : on le joue à l'envers.
        cast[who].hold(down, long * (who === 'brother' ? k : 1 - k), 180);
        const t = smoothstep(0, 0.75, k);
        Vector3.LerpToRef(from, goal, t, root.position);
        root.rotation.y = start + wrap(mark.facing - start) * smoothstep(0, 0.5, k);
      });
      cast[who].play('Sit_Chair_Idle', { loop: true, fadeMs: 260 });
    },
    async rise(where, ms = 900) {
      const { root } = cast.brother, from = root.position.clone(), long = cast.brother.duration('Sit_Chair_StandUp');
      stage.rustle(0.6);
      await flow.over(ms, k => {
        cast.brother.hold('Sit_Chair_StandUp', long * k, 180);
        Vector3.LerpToRef(from, where, smoothstep(0.2, 1, k), root.position);
      });
      cast.brother.play('Idle', { loop: true, fadeMs: 260 });
    },
    async lift(ms = 900) {
      const { sister } = cast;
      stage.rustle();
      arms.from.copyFrom(sister.root.position);
      arms.turn = sister.root.rotation.y;
      stage.slump('sister', 0, ms * 0.5);
      for (const side of ['left', 'right'] as const) stage.reach('sister', side, null, ms * 0.5);
      sister.play('Lie_Idle', { loop: true, fadeMs: ms * 0.7 });
      arms.held = true;
      stroll.burden = 'sister';
      for (const [i, side] of (['left', 'right'] as const).entries()) stage.reach('brother', side, cradle[i]!, ms * 0.6);
      stage.slump('brother', 0.22, ms);
      await flow.over(ms, k => {
        arms.share = smoothstep(0, 1, k);
      });
    },
    async lay({ position, facing }, tilt, ms = 900) {
      const { root } = cast.sister;
      arms.held = false;
      stroll.burden = null;
      const from = root.position.clone(), start = root.rotation.y;
      stage.rustle();
      stage.slump('brother', 0.6, ms * 0.6);
      await flow.over(ms, k => {
        const t = smoothstep(0, 1, k);
        Vector3.LerpToRef(from, position, t, root.position);
        root.rotation.set(tilt * t, start + wrap(facing - start) * t, 0);
      });
      for (const side of ['left', 'right'] as const) stage.reach('brother', side, null, 500);
      stage.slump('brother', 0, 700);
    },
    sheathe(on) {
      cast.brother.give(on ? null : 'sword');
      if (on) kit.props.hand('blade', backs.brother.hips, BELT, { tilt: Math.PI + 0.42, roll: 0.12 });
      else kit.props.show('blade', null);
    },
    light(on) {
      held = on;
      cast.brother.carry(on);
      stage.reach('brother', 'left', on ? grasp : null, 500);
      house.setLantern(on ? flame : null);
    },
    reach(who, side, target, ms = 420) {
      const reach = reaches.get(`${who}-${side}`)!;
      if (target instanceof Vector3) {
        reach.target.copyFrom(target);
        reach.node = null;
      } else if (target) reach.node = target;
      reach.from = reach.amount;
      reach.to = target ? 1 : 0;
      reach.at = flow.now;
      reach.ms = Math.max(1, ms);
      if (ms <= 0) reach.amount = reach.to;
    },
    slump(who, amount, ms = 900) {
      const back = backs[who];
      Object.assign(back, { from: since(back), to: amount, at: flow.now, ms: Math.max(1, ms) });
      if (ms <= 0) back.from = amount;
    },
    kneel(who, part, ms = 700) {
      stage.rustle(0.5);
      stroll.kneel(who, part, ms / 1000);
      return flow.wait(ms);
    },
    bear(on) {
      for (const [i, side] of (['left', 'right'] as const).entries()) stage.reach('brother', side, on ? grips[i]! : null, 480);
      return tray;
    },
    rustle(volume = 0.8) {
      sound.play(CLOTHS[folds++ % 3]!, { volume });
    },
    corner(who, home, idle) {
      const human = cast[who];
      const fighter: Fighter = {
        root: human.root, chest: human.chest,
        play: (clip, options) => human.play(clip, options),
        hold: (clip, seconds, fadeMs) => human.hold(clip, seconds, fadeMs),
        bend: (_weight, lean) => {
          human.root.rotation.x = lean;
        },
        streak: ms => {
          if (who === 'brother' || who === 'stranger') kit.streaks.start(who, ms);
        },
      };
      return { fighter, home: home.clone(), idle };
    },
    nudge() {
      nudged = true;
      presses++;
    },
    update(dtMs, nowMs) {
      const dt = dtMs * stage.pace;
      stroll.move(dt * 0.001, dtMs * 0.001);
      for (const id of people) {
        if (!cast[id].root.isEnabled()) continue;
        cast[id].update(dt, nowMs);
        stroll.stride(id, dt * 0.001);
        if (id === 'brother' && arms.held) carry();
        const back = backs[id];
        const heavy = since(back);
        if (heavy > 0) {
          twistBone(back.spine, 0, heavy * 0.42);
          twistBone(back.chest, 0, heavy * 0.38);
          twistBone(back.head, 0, heavy * 0.34);
        }
        for (const side of ['left', 'right'] as const) {
          const reach = reaches.get(`${id}-${side}`)!;
          reach.amount = since(reach);
          if (reach.amount <= 0) continue;
          if (reach.node) reach.target.copyFrom(reach.node.getAbsolutePosition());
          reachFor(reach.limb, reach.target, reach.amount);
        }
      }
      if (held) {
        spot(cast.brother.leftHand, foot);
        // Le pouce et les doigts en cachent le pied.
        house.candles.move(house.candles.ids.hand, foot.addInPlaceFromFloats(0, -0.06, 0));
        flame.copyFrom(foot).addInPlaceFromFloats(0, 0.5, 0);
      }
      house.follow(cast.brother.root.position);
      house.update(dt, nowMs);
    },
    clear() {
      kit.duel.stop();
      kit.tempo.reset();
      kit.props.clear();
      kit.streaks.clear();
      stroll.clear();
      stage.light(false);
      grip.clear();
      arms.held = false;
      ui.clear();
      presses = speaking = 0;
      awaited = guide = null;
      nudged = false;
      stage.pace = 1;
      for (const reach of [...reaches.values(), ...Object.values(backs)]) reach.from = reach.to = 0;
      for (const id of people) {
        const human = cast[id];
        human.talk(false);
        human.sleep(false);
        human.look(null);
        human.give(null);
        human.feel('calm', 0);
        human.root.rotation.set(0, human.root.rotation.y, 0);
      }
    },
  };
  // Un geste lancé sans l'attendre ne doit pas laisser d'erreur derrière lui quand on passe la scène.
  for (const name of ['walk', 'turn', 'say', 'talk', 'lead', 'hold', 'sit', 'rise', 'lift', 'lay', 'kneel'] as const) {
    const act = stage[name] as (...given: unknown[]) => Promise<void>;
    Object.assign(stage, { [name]: (...given: unknown[]) => forgive(act(...given)) });
  }
  return stage;
}

/** Passer la scène n'est pas une erreur. Le reste en est une, et doit se voir. */
export function forgive<T>(going: Promise<T>): Promise<T> {
  going.catch((error: unknown) => {
    if (!(error instanceof Interrupted)) throw error;
  });
  return going;
}

/** Le passant de sa ceinture, à gauche. */
const BELT = new Vector3(0.36, 0.12, 0.06);
/** Du siège au milieu du bassin, assis, pour quelqu'un de 2,6 unités. */
const SITTING = 0.2;

/** Point à cette distance d'une place, dans la direction où elle regarde. */
export const ahead = ({ position, facing }: Mark, forward: number, left = 0): Vector3 => {
  const way = heading(facing);
  return position.add(new Vector3(way.x * forward + way.z * left, 0, way.z * forward - way.x * left));
};
