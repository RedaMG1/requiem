import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { createCombat, type Combat, type CombatStart, type CombatState } from './core/combat';
import type { ActorId, DefenseKind } from './core/types';
import type { Engine } from '@babylonjs/core/Engines/engine';
import { BOSS_ATTACKS, type BossAttackId } from './data/boss';
import { WATCHER, type Foe } from './data/foes';
import { rankOf, type Best, type Rank } from './core/rank';
import { DIFFICULTIES, DIFFICULTY_IDS, isFactory, type DifficultyId } from './data/difficulty';
import { createAutoplay } from './dev/autoplay';
import { createClock } from './input/clock';
import { createHaptics } from './input/haptics';
import { createInput, type Device, type GameAction, type Shortcut } from './input/input';
import { createLayout } from './input/layout';
import { createAudio, type Audio, type Score } from './audio/audio';
import { BOSS_CLIPS } from './scene/bossMoves';
import type { Shot } from './scene/camera';
import { CANDLE_COUNT } from './scene/candles';
import { createDirector, type Director } from './scene/director';
import { createEffects } from './scene/effects';
import type { Lead } from './data/heroes';
import { createScene, type SceneRig } from './scene/engine';
import type { Masonry } from './scene/nave';
import { focusAt, ringAt } from './scene/focus';
import { createSpectacle, type Spectacle } from './scene/spectacle';
import { createQuality, LEVELS, startLevel } from './scene/quality';
import { createTempo } from './scene/tempo';
import { createSaves, type Options } from './saves';
import { createFeedback, type Feedback, type FeedbackQueue } from './ui/feedback';
import type { Press } from './ui/timing';
import { createMenu, type Menu, type MenuView } from './ui/menu';

export type Phase = 'title' | 'intro' | 'fight' | 'paused' | 'end';
export type Drill = BossAttackId | 'all';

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
  /** Coup annoncé par le boss, le temps de son attaque. */
  attack: { name: string; hint: string } | null;
  /** Boutons à l'écran : pendant les premiers tours, ou toujours sur un écran tactile. */
  hints: 'defend' | 'strike' | null;
  /** Défenses qui répondent au prochain coup. */
  answers: readonly DefenseKind[];
  device: Device;
  /** Entraînement en cours, ou `null` pendant un vrai combat. */
  drill: Drill | null;
  /** Dernier appui de défense, montré à l'entraînement. */
  lastPress: Press | null;
  /** Panneau de réglage ouvert (touche T) : ce que la machine arrive à tenir. */
  tuning: { fps: number; quality: string } | null;
  options: Options;
  /** Meilleur combat gagné au niveau choisi. */
  best: Best | undefined;
  /** Rang du combat qui vient d'être gagné. `record` : il bat l'ancien. */
  result: { rank: Rank; record: boolean } | null;
  foe: Foe;
  /** Qui mène l'équipe, pour l'appeler par son nom. */
  lead: Lead;
  /** Vrai si le combat est né sur la carte : on y retourne après. */
  hosted: boolean;
}

/** Un combat demandé par la carte. */
export interface Encounter {
  foe: Foe;
  start?: CombatStart;
  opening?: readonly BossAttackId[];
  /** Vrai pour le gardien : les bougies s'allument et on découvre son visage. */
  intro?: boolean;
  /** Vrai s'il mérite un bilan. Sinon, on retourne tout de suite sur la carte. */
  summary?: boolean;
}

/** La carte, quand c'est elle qui tient l'écran et l'horloge. */
export interface Host {
  engine: Engine;
  /** Qui mène l'équipe. Sans précision, la Duelliste. */
  lead?: Lead;
  /** Les pierres de la carte, pour bâtir la cathédrale sans recharger leurs images. */
  town?: Masonry;
  /** Le combat est fini, ou le joueur l'a fui. */
  leave(outcome: 'victory' | 'defeat' | 'fled'): void;
}

export interface Game {
  subscribe(listener: () => void): () => void;
  view(): GameView;
  start(): void;
  /** Le boss attaque sans fin, sans danger. */
  train(): void;
  chooseDrill(drill: Drill): void;
  quit(): void;
  pause(): void;
  resume(): void;
  choose(index: number): void;
  hover(index: number): void;
  /** Lettre écrite sur une touche du clavier du joueur. */
  letter(code: string): string;
  /** Défense demandée par un bouton à l'écran. `realMs` est l'heure de l'appui. */
  defend(kind: DefenseKind, realMs: number): void;
  /** Frappe juste demandée par un bouton à l'écran. */
  strike(realMs: number): void;
  toggle(option: 'sound' | 'reduced'): void;
  setDifficulty(level: DifficultyId): void;
  setBrightness(value: number): void;
  /** Lance un combat né sur la carte. */
  fight(encounter: Encounter): void;
  /** Une image du combat. La carte l'appelle tant qu'il dure ; sans carte, le jeu s'en charge. */
  frame(realNow: number): void;
  /** Suspend ou reprend le son du combat, musique comprise. */
  sleep(on: boolean): void;
  play: Audio['play'];
  /** Le choix de la musique et du sol, pour la carte. */
  score: Score;
  readonly rig: SceneRig;
  dispose(): void;
}

/** Tours du boss, puis attaques du joueur, pendant lesquels les touches sont rappelées. */
const HINT_TURNS = 3;
const HINT_STRIKES = 3;
/** Le premier coup est toujours le plus lisible, pour apprendre à parer. */
const OPENING: readonly BossAttackId[] = ['slash'];
/** Laisse voir la fin avant d'afficher le bilan. Un appui l'abrège. */
const END_DELAY_MS = { victory: 4200, defeat: 2600 };
/** Contre un veilleur errant, on repart plus vite. */
const SMALL_VICTORY_MS = 2500;

const DEFENSES: readonly GameAction[] = ['parry', 'dodge', 'jump'];
const MENU_ACTIONS: readonly GameAction[] = ['up', 'down', 'confirm', 'back'];
/** Touches directes à son tour. Celle de la parade attaque. */
const QUICK: Partial<Record<GameAction, Shortcut>> = { parry: 'attack', skill: 'skill', ultimate: 'ultimate', guard: 'guard', heal: 'heal', revive: 'revive' };
/** Un appui de défense ou de frappe juste arrivé en retard ne doit pas lancer une action. */
const TURN_GRACE_MS = 300;
/** Coups proposés à l'entraînement, du plus simple au plus long. */
export const DRILLS: readonly Drill[] = ['slash', 'chain', 'sweep', 'pierce', 'wave', 'fury', 'all'];
/** Les bougies s'allument une à une, et la caméra va jusqu'au visage. */
const INTRO_MS = 3400;

/** N'importe laquelle porte la frappe juste. */
const STRIKES: readonly GameAction[] = ['parry', 'jump', 'confirm', 'tap'];

interface Session {
  combat: Combat;
  menu: Menu;
  feedback: FeedbackQueue;
  director: Director;
  spectacle: Spectacle;
  advance(dtMs: number): void;
  /** Heure du combat à partir de laquelle les touches de défense servent au menu. */
  menuAt: number;
  bossTurns: number;
  heroStrikes: number;
  attack: BossAttackId | null;
  lastPress: Press | null;
  /** Le plus facile des niveaux joués pendant ce combat. */
  easiest: DifficultyId;
  /** Vrai si le panneau d'essai a changé les règles pendant ce combat. */
  tuned: boolean;
  result: GameView['result'];
}

/** Relie l'horloge, les commandes, le moteur de combat, la scène et l'interface. */
export async function createGame(canvas: HTMLCanvasElement, host?: Host): Promise<Game> {
  // Les sons se préparent pendant que la scène se charge.
  const audio = createAudio(host ? null : 'watcher');
  const rig = await createScene(canvas, host?.engine, host?.lead, host?.town);
  const lead = host?.lead ?? 'duelist';
  const clock = createClock();
  const listeners = new Set<() => void>();
  const touch = matchMedia('(pointer: coarse)').matches;
  const testing = import.meta.env.MODE === 'test' || import.meta.env.DEV;
  const query = new URLSearchParams(testing ? location.search : '');
  const bot = query.get('bot');
  const speed = Number(query.get('speed') ?? 1);

  const tempo = createTempo(clock, speed);
  const effects = createEffects(rig);
  const quality = createQuality(Number(query.get('level') ?? startLevel(touch)));
  await Promise.all([rehearse(), audio.ready]);
  // Seulement maintenant : un appui pendant le chargement ne doit rien lancer.
  const input = createInput(window, { surface: canvas, wake: () => respond(), menus: () => phase !== 'fight' && phase !== 'intro', device: touch ? 'touch' : 'keyboard' });
  const layout = createLayout(window, () => {
    dirty = true;
  });
  const haptics = createHaptics(() => input.device);
  const saves = createSaves({ getItem: key => localStorage.getItem(key), setItem: (key, value) => localStorage.setItem(key, value) });
  // Préparer le son prend quelques dizaines de ms : autant le faire au premier appui, avant même le clic.
  const listening = new AbortController();
  for (const gesture of ['pointerdown', 'keydown']) window.addEventListener(gesture, () => audio.unlock(), { capture: true, once: true, signal: listening.signal });
  window.addEventListener('resize', () => quality.settle(), { signal: listening.signal });
  let options = saves.options(matchMedia('(prefers-reduced-motion: reduce)').matches);
  rig.setBrightness(options.brightness);
  audio.setMuted(!options.sound);

  let introEnd = 0;
  let drill: Drill | null = null;
  let drillStep = 0;
  let tuningOpen = false;
  let phase: Phase = 'title';
  /** Combat demandé par la carte. Sans carte, c'est toujours le Veilleur. */
  let encounter: Encounter = { foe: WATCHER, intro: true, summary: true };
  /** Sur la carte, le combat dort : il n'écoute plus rien. */
  let awake = host === undefined;
  let session = createSession();
  audio.music(0);
  let endAt = Infinity;
  let dirty = true;
  let snapshot: GameView;
  let positions = new Map<number, { x: number; y: number }>();

  /** Joue tous les effets une fois, hors du combat : la carte graphique les prépare maintenant et pas en plein coup. */
  async function rehearse() {
    effects.rehearse();
    rig.costumes.boss.setCracks(1);
    // Chaque niveau de qualité passe aussi, du plus léger à celui de départ.
    const levels = LEVELS.map((_, i) => i).reverse().filter(i => i !== quality.level);
    for (const [i, level] of [...levels, quality.level, quality.level].entries()) {
      rig.setQuality(level);
      rig.update(16, i * 16);
      effects.update(16, i * 16);
      rig.render();
      await rig.scene.whenReadyAsync();
    }
    rig.costumes.boss.setCracks(0);
    effects.clear();
    effects.update(16, 64);
  }

  /** Situation forcée depuis l'adresse, pour les essais : `?enraged&ap=9&actor=mage&bossHp=300`. */
  function testStart(): CombatStart {
    const number = (name: string) => (query.has(name) ? Number(query.get(name)) : undefined);
    const ap = number('ap');
    return {
      ...(query.has('enraged') && { enraged: true }),
      ...(ap !== undefined && { ap: { duelist: ap, colossus: ap, mage: ap } }),
      ...(query.has('actor') && { actor: query.get('actor') as ActorId }),
      ...(query.has('bossHp') && { bossHp: number('bossHp')! }),
      ...(query.has('rupture') && { rupture: number('rupture')! }),
      ...(query.has('marks') && { marks: number('marks')! }),
      ...(query.has('elan') && { elan: number('elan')! }),
    };
  }

  function nextDrill(): BossAttackId {
    if (drill && drill !== 'all') return drill;
    const attacks = DRILLS.filter((d): d is BossAttackId => d !== 'all');
    return attacks[drillStep++ % attacks.length]!;
  }

  function createSession(): Session {
    const seed = Number(query.get('seed') ?? Math.floor(performance.timeOrigin + performance.now()) % 2 ** 31);
    const opening = (query.get('open')?.split(',') as BossAttackId[] | undefined) ?? encounter.opening ?? OPENING;
    const combat = createCombat({ seed, foe: encounter.foe, difficulty: options.difficulty, opening, start: { ...encounter.start, ...testStart() }, ...(drill && { drill: nextDrill }) });
    const feedback = createFeedback();
    const created: Session = {
      combat,
      feedback,
      menu: createMenu(combat, lead),
      director: createDirector(rig, combat, () => options.reduced),
      spectacle: createSpectacle({ combat, effects, audio, tempo, reduced: () => options.reduced, camera: rig.camera, haptics, ...(host?.lead && { lead: host.lead }) }),
      advance: bot ? createAutoplay(combat, bot, seed) : dt => combat.advance(dt),
      menuAt: -Infinity,
      bossTurns: 0,
      heroStrikes: 0,
      attack: null,
      lastPress: null,
      easiest: options.difficulty,
      tuned: false,
      result: null,
    };
    combat.on(event => {
      dirty = true;
      feedback.push(event, clock.now);
      // Un niveau compte dès qu'un coup s'y joue, pas quand on le regarde dans le menu de pause.
      if (event.type !== 'turn' && DIFFICULTY_IDS.indexOf(combat.difficulty) < DIFFICULTY_IDS.indexOf(created.easiest)) created.easiest = combat.difficulty;
      created.tuned ||= !isFactory(combat.difficulty);
      if (event.type === 'bossAttack') {
        created.bossTurns += 1;
        created.attack = event.attack;
      }
      // Au premier tour, il n'y a encore eu ni défense ni frappe : aucun appui ne peut être en retard.
      if (event.type === 'turn' && created.bossTurns + created.heroStrikes > 0) created.menuAt = combat.now + TURN_GRACE_MS;
      if (event.type === 'turn' || event.type === 'counter') created.attack = null;
      if (event.type === 'press' && event.result !== 'locked' && event.result !== 'idle') {
        created.lastPress = { kind: event.kind, result: event.result, offsetMs: event.offsetMs };
      }
      if (event.type === 'heroAction' && combat.swing) created.heroStrikes += 1;
      if (event.type === 'victory' && !drill) {
        const rank = rankOf(combat.state.stats);
        created.result = { rank, record: !created.tuned && encounter.foe === WATCHER && saves.keepBest(created.easiest, { rank, ms: combat.state.stats.elapsedMs }) };
      }
      if (event.type === 'victory' || event.type === 'defeat') endAt = clock.now + (event.type === 'victory' && host && !encounter.summary ? SMALL_VICTORY_MS : END_DELAY_MS[event.type]);
    });
    return created;
  }

  const setPhase = (next: Phase) => {
    phase = next;
    dirty = true;
  };

  const begin = (nextDrillChoice: Drill | null) => {
    audio.unlock();
    drill = nextDrillChoice;
    drillStep = 0;
    session.director.dispose();
    session.spectacle.dispose();
    rig.reset();
    effects.clear();
    tempo.reset();
    positions = new Map();
    endAt = Infinity;
    session = createSession();
    clock.resume(performance.now());
    if (drill || !encounter.intro || (!host && testing && !query.has('intro'))) {
      // Depuis la carte, on arrive derrière l'équipe, d'où rien ne cache la vue.
      if (host) rig.camera.cut('bossTurn', 'duelist');
      rig.camera.blend('heroMenu', 'duelist', 900);
      // F ouvre aussi la rencontre sur la carte : l'appui de trop ne doit pas lancer une attaque.
      if (host) session.menuAt = session.combat.now + TURN_GRACE_MS;
      return setPhase('fight');
    }
    introEnd = clock.now + INTRO_MS;
    rig.candles.snuff();
    rig.candles.setLit(CANDLE_COUNT);
    rig.camera.cut('introFar', 'boss');
    rig.camera.blend('introNear', 'boss', INTRO_MS);
    rig.actors.boss.play(BOSS_CLIPS.rage, { fadeMs: 0, speed: 0.92 });
    audio.play('ultimate', { volume: 0.55, rate: 0.84 });
    setPhase('intro');
  };
  const start = () => begin(null);
  const endIntro = () => {
    if (phase !== 'intro') return;
    rig.actors.boss.play(BOSS_CLIPS.idle, { loop: true, fadeMs: 350 });
    rig.camera.blend('heroMenu', 'duelist', 1100);
    // Passer l'ouverture par plusieurs appuis ne doit pas lancer une attaque.
    session.menuAt = session.combat.now + TURN_GRACE_MS;
    setPhase('fight');
  };
  /** Rend l'écran à la carte. */
  const leave = (outcome: 'victory' | 'defeat' | 'fled') => {
    awake = false;
    quit();
    host!.leave(outcome);
  };
  const quit = () => {
    session.director.dispose();
    session.spectacle.dispose();
    rig.reset();
    effects.clear();
    tempo.reset();
    drill = null;
    endAt = Infinity;
    session = createSession();
    audio.music(0);
    clock.resume(performance.now());
    rig.camera.blend('title', 'duelist', 1200);
    setPhase('title');
  };
  const chooseDrill = (next: Drill) => {
    if (!drill) return;
    drill = next;
    drillStep = 0;
    audio.play('move');
    dirty = true;
  };
  const pause = () => {
    if (phase !== 'fight' || bot) return;
    clock.pause();
    setPhase('paused');
  };
  const resume = () => {
    if (phase !== 'paused') return;
    // Un appel ou un changement d'application a pu couper le son.
    audio.unlock();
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
    if (action === 'tuning') {
      tuningOpen = !tuningOpen;
      dirty = true;
      return;
    }
    if (phase === 'intro') return STRIKES.includes(action) ? endIntro() : undefined;
    if (phase !== 'fight') {
      if (action === 'confirm') return phase === 'paused' ? resume() : start();
      if (phase !== 'end' && (action === 'left' || action === 'right')) shiftDifficulty(action === 'left' ? -1 : 1);
      return;
    }
    if (drill && (action === 'up' || action === 'down')) {
      const step = action === 'up' ? -1 : 1;
      return chooseDrill(DRILLS[(DRILLS.indexOf(drill) + step + DRILLS.length) % DRILLS.length]!);
    }
    const { combat, menu } = session;
    // Heure de l'appui, ramenée au temps du combat.
    const at = combat.now + (clock.toGame(realMs) - clock.now);
    if (combat.state.status === 'boss') {
      const kind = action === 'tap' ? 'parry' : action;
      if (DEFENSES.includes(kind)) combat.press(kind as DefenseKind, at);
    } else if (combat.state.status === 'acting') {
      if (STRIKES.includes(action)) combat.strike(at);
    } else if (combat.state.status === 'victory' || combat.state.status === 'defeat') {
      if (action === 'confirm' || action === 'tap') endAt = Math.min(endAt, clock.now);
    } else if (combat.state.status === 'hero') {
      if (STRIKES.includes(action) && at < session.menuAt) return;
      const shortcut = QUICK[action];
      if (!shortcut && !MENU_ACTIONS.includes(action)) return;
      // Le joueur est déjà dans le menu : son prochain appui n'est plus une défense en retard.
      session.menuAt = -Infinity;
      if (shortcut) pickAction(() => menu.quick(shortcut), true);
      else pickAction(() => menu.handle(action as 'up' | 'down' | 'confirm' | 'back'), action === 'confirm');
    }
  };

  const drain = () => {
    const actions = input.drain();
    if (awake) for (const { action, realMs } of actions) handle(action, realMs);
  };

  /** Donne à l'interface une nouvelle photo du jeu, s'il a changé. */
  const publish = () => {
    if (!dirty) return;
    dirty = false;
    snapshot = takeSnapshot();
    for (const listener of listeners) listener();
  };
  /** Son et interface répondent à l'appui lui-même, sans attendre l'image suivante. */
  const respond = () => {
    drain();
    publish();
  };

  const change = (some: Partial<Options>) => {
    options = { ...options, ...some };
    saves.keepOptions(options);
    dirty = true;
  };
  const setDifficulty = (level: DifficultyId) => {
    change({ difficulty: level });
    session.combat.setDifficulty(level);
  };
  const shiftDifficulty = (step: number) => {
    const next = DIFFICULTY_IDS[DIFFICULTY_IDS.indexOf(options.difficulty) + step];
    if (!next) return;
    setDifficulty(next);
    audio.play('move');
  };

  const hintsFor = ({ combat, bossTurns, heroStrikes }: Session): GameView['hints'] => {
    const fingers = touch || input.device === 'touch';
    if (combat.state.status === 'boss') return drill || bossTurns <= HINT_TURNS || fingers ? 'defend' : null;
    if (combat.state.status === 'acting' && combat.swing) return heroStrikes <= HINT_STRIKES || fingers ? 'strike' : null;
    return null;
  };

  const takeSnapshot = (): GameView => {
    const { combat, menu, feedback, attack } = session;
    const { cue } = combat;
    const items = feedback.list(clock.now);
    for (const item of items) if (!positions.has(item.id)) positions.set(item.id, rig.project(item.on));
    return {
      phase,
      combat: structuredClone(combat.state) as CombatState,
      menu: phase === 'fight' ? menu.view() : null,
      feedback: items.map(item => ({ ...item, ...positions.get(item.id)! })),
      attack: attack && combat.state.status === 'boss' ? BOSS_ATTACKS[attack] : null,
      hints: hintsFor(session),
      answers: cue?.accepts ?? [],
      device: input.device,
      drill,
      lastPress: session.lastPress,
      tuning: tuningOpen ? { fps: Math.round(quality.fps), quality: LEVELS[quality.level]!.name } : null,
      options,
      best: saves.best(options.difficulty),
      result: session.result,
      foe: encounter.foe,
      lead,
      hosted: host !== undefined,
    };
  };
  snapshot = takeSnapshot();

  const ringPoints = [0, 1, 2].map(() => new Vector3());
  /** Cercle de timing, sur les héros visés ou sur le boss qu'on frappe. */
  const showRing = (enabled: boolean) => {
    const { combat } = session;
    const cue = phase === 'fight' && enabled ? combat.cue : null;
    const ring = ringAt(cue, combat.now);
    cue?.on.forEach((id, i) => rig.aimPoint(id, ringPoints[i]!));
    effects.ring.show(ring, ring ? ringPoints.slice(0, cue!.on.length) : [], cue?.armed ?? false, input.device);
  };

  const frame = (realNow: number) => {
    drain();
    // Un changement de qualité se voit : jamais pendant un coup.
    const { state, cue } = session.combat;
    const calm = phase !== 'fight' || state.status === 'hero' || (drill !== null && cue === null);
    if (quality.frame(realNow, calm)) rig.setQuality(quality.level);
    if (tuningOpen && Math.round(quality.fps) !== snapshot.tuning?.fps) dirty = true;
    const { combat } = session;
    const rules = DIFFICULTIES[combat.difficulty];
    const slowed = phase === 'fight' ? focusAt(combat.cue, combat.now, rules.focus) : 1;
    tempo.focus(slowed);
    audio.muffle(slowed < 1);
    rig.camera.focus(slowed < 1 && !options.reduced ? 1 : 0);
    tempo.update(realNow);
    const dt = clock.tick(realNow);
    if (phase === 'intro' && clock.now >= introEnd) endIntro();
    if (phase === 'fight') {
      session.advance(dt);
      if (clock.now >= endAt) {
        const won = session.combat.state.status === 'victory';
        if (host && won && !encounter.summary) return leave('victory');
        setPhase('end');
      }
    }
    session.director.update(dt);
    session.spectacle.update();
    showRing(rules.ring);
    rig.update(dt, clock.now, clock.scale > 0 ? dt / clock.scale : 0);
    effects.update(dt, clock.now);
    rig.render();
    if (session.feedback.list(clock.now).length !== snapshot.feedback.length) dirty = true;
    publish();
  };
  if (!host) rig.engine.runRenderLoop(() => frame(performance.now()));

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
    start() {
      start();
      publish();
    },
    train() {
      begin('slash');
      publish();
    },
    chooseDrill(next) {
      chooseDrill(next);
      publish();
    },
    quit() {
      const { status } = session.combat.state;
      if (host) return leave(status === 'victory' || status === 'defeat' ? status : 'fled');
      quit();
      publish();
    },
    fight(next) {
      encounter = next;
      awake = true;
      input.drain();
      rig.setQuality(quality.level);
      quality.settle();
      start();
      publish();
    },
    frame,
    sleep: audio.sleep,
    play: audio.play,
    score: audio,
    rig,
    pause() {
      pause();
      publish();
    },
    resume() {
      resume();
      publish();
    },
    choose(index) {
      if (phase !== 'fight') return;
      pickAction(() => session.menu.choose(index), true);
      publish();
    },
    hover(index) {
      if (session.menu.view()?.index !== index) {
        pickAction(() => session.menu.hover(index), false);
        publish();
      }
    },
    letter: layout.letter,
    defend(kind, realMs) {
      handle(kind, realMs);
      publish();
    },
    strike(realMs) {
      handle('tap', realMs);
      publish();
    },
    setDifficulty(level) {
      setDifficulty(level);
      publish();
    },
    toggle(option) {
      change({ [option]: !options[option] });
      audio.setMuted(!options.sound);
      publish();
    },
    setBrightness(value) {
      change({ brightness: value });
      rig.setBrightness(value);
      publish();
    },
    dispose() {
      listening.abort();
      input.dispose();
      layout.dispose();
      session.director.dispose();
      session.spectacle.dispose();
      audio.dispose();
      rig.dispose();
    },
  };
}
