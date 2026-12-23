import { createCombat, type Combat, type CombatState } from './core/combat';
import type { ActorId, DefenseKind } from './core/types';
import { createAutoplay } from './dev/autoplay';
import { createClock } from './input/clock';
import { createInput, type GameAction } from './input/input';
import type { Shot } from './scene/camera';
import { createDirector, type Director } from './scene/director';
import { createScene } from './scene/engine';
import { createFeedback, type Feedback, type FeedbackQueue } from './ui/feedback';
import { createMenu, type Menu, type MenuView } from './ui/menu';

export type Phase = 'title' | 'fight' | 'paused' | 'end';

export interface PlacedFeedback extends Feedback {
  x: number;
  y: number;
}

/** Photo immuable du jeu, donnée à l'interface. */
export interface GameView {
  phase: Phase;
  combat: CombatState;
  menu: MenuView | null;
  feedback: PlacedFeedback[];
  /** Rappel des touches, pendant les premiers tours du boss. */
  hints: boolean;
}

export interface Game {
  subscribe(listener: () => void): () => void;
  view(): GameView;
  start(): void;
  resume(): void;
  choose(index: number): void;
  hover(index: number): void;
  dispose(): void;
}

/** Tours du boss pendant lesquels les touches sont rappelées. */
const HINT_TURNS = 2;
/** Laisse voir la fin avant d'afficher le bilan. */
const END_DELAY_MS = 2600;

const DEFENSES: readonly GameAction[] = ['parry', 'dodge', 'jump'];
const MENU_ACTIONS: readonly GameAction[] = ['up', 'down', 'confirm', 'back'];

interface Session {
  combat: Combat;
  menu: Menu;
  feedback: FeedbackQueue;
  director: Director;
  advance(dtMs: number): void;
  bossTurns: number;
}

/** Relie l'horloge, les commandes, le moteur de combat, la scène et l'interface. */
export async function createGame(canvas: HTMLCanvasElement): Promise<Game> {
  const rig = await createScene(canvas);
  const clock = createClock();
  const input = createInput(window);
  const listeners = new Set<() => void>();
  const testing = import.meta.env.MODE !== 'production';
  const query = new URLSearchParams(testing ? location.search : '');
  const bot = query.get('bot');
  const speed = Number(query.get('speed') ?? 1);

  let phase: Phase = 'title';
  let session = createSession();
  let endAt = Infinity;
  let dirty = true;
  let snapshot: GameView;
  let positions = new Map<number, { x: number; y: number }>();

  function createSession(): Session {
    const seed = Number(query.get('seed') ?? Math.floor(performance.timeOrigin + performance.now()) % 2 ** 31);
    const combat = createCombat({ seed });
    const feedback = createFeedback();
    const created: Session = {
      combat,
      feedback,
      menu: createMenu(combat),
      director: createDirector(rig, combat),
      advance: bot ? createAutoplay(combat, bot, seed) : dt => combat.advance(dt),
      bossTurns: 0,
    };
    combat.on(event => {
      dirty = true;
      feedback.push(event, clock.now);
      if (event.type === 'bossAttack') created.bossTurns += 1;
      if (event.type === 'victory' || event.type === 'defeat') endAt = clock.now + END_DELAY_MS;
    });
    return created;
  }

  const setPhase = (next: Phase) => {
    phase = next;
    dirty = true;
  };

  const start = () => {
    session.director.dispose();
    rig.reset();
    positions = new Map();
    endAt = Infinity;
    session = createSession();
    clock.resume(performance.now());
    clock.setScale(speed);
    rig.camera.blend('heroMenu', 'duelist', 900);
    setPhase('fight');
  };
  const pause = () => {
    if (phase !== 'fight' || bot) return;
    clock.pause();
    setPhase('paused');
  };
  const resume = () => {
    if (phase !== 'paused') return;
    clock.resume(performance.now());
    setPhase('fight');
  };

  const handle = (action: GameAction, realMs: number) => {
    if (action === 'suspend') return pause();
    if (action === 'pause') return phase === 'paused' ? resume() : pause();
    if (phase === 'title' || phase === 'end') {
      if (action === 'confirm') start();
      return;
    }
    if (phase === 'paused') {
      if (action === 'confirm') resume();
      return;
    }
    const { combat, menu } = session;
    if (combat.state.status === 'boss' && DEFENSES.includes(action)) {
      // Heure de l'appui, ramenée au temps du combat.
      combat.press(action as DefenseKind, combat.now + (clock.toGame(realMs) - clock.now));
    } else if (combat.state.status === 'hero' && MENU_ACTIONS.includes(action)) {
      menu.handle(action as 'up' | 'down' | 'confirm' | 'back');
      dirty = true;
    }
  };

  const takeSnapshot = (): GameView => {
    const { combat, menu, feedback, bossTurns } = session;
    const items = feedback.list(clock.now);
    for (const item of items) if (!positions.has(item.id)) positions.set(item.id, rig.project(item.on));
    return {
      phase,
      combat: structuredClone(combat.state) as CombatState,
      menu: phase === 'fight' ? menu.view() : null,
      feedback: items.map(item => ({ ...item, ...positions.get(item.id)! })),
      hints: combat.state.status === 'boss' && bossTurns <= HINT_TURNS,
    };
  };
  snapshot = takeSnapshot();

  const frame = (realNow: number) => {
    for (const { action, realMs } of input.drain()) handle(action, realMs);
    const dt = clock.tick(realNow);
    if (phase === 'fight') {
      session.advance(dt);
      if (clock.now >= endAt) setPhase('end');
    }
    session.director.update();
    rig.update(dt, clock.now);
    rig.render();
    if (dirty || session.feedback.list(clock.now).length !== snapshot.feedback.length) {
      dirty = false;
      snapshot = takeSnapshot();
      for (const listener of listeners) listener();
    }
  };
  rig.engine.runRenderLoop(() => frame(performance.now()));

  if (testing) {
    const shot = query.get('shot') as Shot | null;
    if (shot) rig.camera.cut(shot, (query.get('focus') as ActorId | null) ?? 'duelist');
    Object.assign(window, { requiem: { rig, clock, session: () => session, start, frame } });
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    view: () => snapshot,
    start,
    resume,
    choose(index) {
      if (phase !== 'fight') return;
      session.menu.choose(index);
      dirty = true;
    },
    hover(index) {
      session.menu.hover(index);
      dirty = true;
    },
    dispose() {
      input.dispose();
      session.director.dispose();
      rig.dispose();
    },
  };
}
