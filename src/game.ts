import { createCombat, type Combat, type CombatState } from './core/combat';
import type { ActorId, DefenseKind } from './core/types';
import { createAutoplay } from './dev/autoplay';
import { createClock } from './input/clock';
import { createInput, type GameAction } from './input/input';
import { createAudio } from './audio/audio';
import type { Shot } from './scene/camera';
import { createDirector, type Director } from './scene/director';
import { createEffects } from './scene/effects';
import { createScene } from './scene/engine';
import { createSpectacle, type Spectacle } from './scene/spectacle';
import { createQuality } from './scene/quality';
import { createTempo } from './scene/tempo';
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
  /** Boutons de défense : pendant les premiers tours du boss, ou toujours sur un écran tactile. */
  hints: boolean;
  options: Options;
}

export interface Options {
  sound: boolean;
  /** Coupe secousses, flashs, arrêts sur image et ralentis. */
  reduced: boolean;
}

export interface Game {
  subscribe(listener: () => void): () => void;
  view(): GameView;
  start(): void;
  resume(): void;
  choose(index: number): void;
  hover(index: number): void;
  /** Défense demandée par un bouton à l'écran. `realMs` est l'heure de l'appui. */
  defend(kind: DefenseKind, realMs: number): void;
  toggle(option: keyof Options): void;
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
  spectacle: Spectacle;
  advance(dtMs: number): void;
  bossTurns: number;
}

const OPTIONS_KEY = 'requiem.options';

/** Les réglages du joueur sont gardés dans son navigateur, quand il le permet. */
function loadOptions(): Options {
  const defaults = { sound: true, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches };
  try {
    return { ...defaults, ...(JSON.parse(localStorage.getItem(OPTIONS_KEY) ?? '{}') as Partial<Options>) };
  } catch {
    return defaults;
  }
}
function saveOptions(options: Options) {
  try {
    localStorage.setItem(OPTIONS_KEY, JSON.stringify(options));
  } catch {
    // Navigation privée ou stockage plein : le réglage vaut pour cette partie.
  }
}

/** Relie l'horloge, les commandes, le moteur de combat, la scène et l'interface. */
export async function createGame(canvas: HTMLCanvasElement): Promise<Game> {
  const rig = await createScene(canvas);
  const clock = createClock();
  const input = createInput(window);
  const listeners = new Set<() => void>();
  const touch = matchMedia('(pointer: coarse)').matches;
  const testing = import.meta.env.MODE === 'test' || import.meta.env.DEV;
  const query = new URLSearchParams(testing ? location.search : '');
  const bot = query.get('bot');
  const speed = Number(query.get('speed') ?? 1);

  const tempo = createTempo(clock, speed);
  const effects = createEffects(rig);
  const audio = createAudio();
  const quality = createQuality();
  let options = loadOptions();
  audio.setMuted(!options.sound);

  let phase: Phase = 'title';
  let session = createSession();
  audio.music(0);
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
      spectacle: createSpectacle({ combat, effects, audio, tempo, reduced: () => options.reduced, camera: rig.camera }),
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
    audio.unlock();
    session.director.dispose();
    session.spectacle.dispose();
    rig.reset();
    effects.clear();
    tempo.reset();
    positions = new Map();
    endAt = Infinity;
    session = createSession();
    clock.resume(performance.now());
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

  /** Fait bouger le menu, avec le son qui convient au résultat. */
  const pickAction = (act: () => void, confirming: boolean) => {
    const before = session.menu.view();
    act();
    const after = session.menu.view();
    const accepted = after === null || after.question !== before?.question;
    if (confirming) audio.play(accepted ? 'confirm' : 'refuse');
    else if (after?.index !== before?.index) audio.play('move');
    dirty = true;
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
      pickAction(() => menu.handle(action as 'up' | 'down' | 'confirm' | 'back'), action === 'confirm');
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
      hints: combat.state.status === 'boss' && (bossTurns <= HINT_TURNS || touch),
      options,
    };
  };
  snapshot = takeSnapshot();

  const frame = (realNow: number) => {
    for (const { action, realMs } of input.drain()) handle(action, realMs);
    if (quality.frame(realNow)) rig.setQuality(quality.scale);
    tempo.update(realNow);
    const dt = clock.tick(realNow);
    if (phase === 'fight') {
      session.advance(dt);
      if (clock.now >= endAt) setPhase('end');
    }
    session.director.update();
    session.spectacle.update();
    rig.update(dt, clock.now);
    effects.update(dt, clock.now);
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
      pickAction(() => session.menu.choose(index), true);
    },
    hover(index) {
      if (session.menu.view()?.index !== index) pickAction(() => session.menu.hover(index), false);
    },
    defend: (kind, realMs) => handle(kind, realMs),
    toggle(option) {
      options = { ...options, [option]: !options[option] };
      saveOptions(options);
      audio.setMuted(!options.sound);
      dirty = true;
    },
    dispose() {
      input.dispose();
      session.director.dispose();
      session.spectacle.dispose();
      audio.dispose();
      rig.dispose();
    },
  };
}
