import type { Engine } from '@babylonjs/core/Engines/engine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import type { DefenseKind } from '../core/types';
import { DIFFICULTIES } from '../data/difficulty';
import { createClock } from '../input/clock';
import { createInput, type TimedAction } from '../input/input';
import { createDrive } from '../map/drive';
import { createView } from '../map/view';
import type { Options } from '../saves';
import { createPipeline } from '../scene/engine';
import { createQuality, LEVELS, startLevel } from '../scene/quality';
import { createTempo } from '../scene/tempo';
import { createTimingRing } from '../scene/timingRing';
import { createDuel } from './duel';
import type { Rules } from './exchange';
import { createFooting, type Pad } from './footing';
import { createFlow, Interrupted } from './flow';
import { createGrip } from './grip';
import { createHouse } from './house';
import { FIRES } from './house/blaze';
import { createHuman } from './human';
import { createImpacts } from './impacts';
import { createStreaks } from './streaks';
import { createLens } from './lens';
import { createProps, PROP_IDS } from './props';
import { ashes } from './scenes/ashes';
import { choice } from './scenes/choice';
import { church } from './scenes/church';
import { fence } from './scenes/fence';
import { fire } from './scenes/fire';
import { horse } from './scenes/horse';
import { morning } from './scenes/morning';
import { stranger } from './scenes/stranger';
import { supper } from './scenes/supper';
import { createSounds } from './sound';
import { createStage, type Answers, type Stage } from './stage';
import { createStroll, wallsBefore } from './stroll';
import { HUMANS, type Mood } from './types';
import { createUi } from './ui';

/** Le prologue, dans l'ordre. Tout se passe dans le village d'Arthas (Reda, 26/12/2026). */
const SCENES = { horse, morning, fence, stranger, supper, fire, ashes, church, choice } as const;
export type SceneId = keyof typeof SCENES;
const ORDER = Object.keys(SCENES) as SceneId[];
const DEFENSES: readonly string[] = ['parry', 'dodge', 'jump'] satisfies DefenseKind[];

export interface Prologue {
  /** Joue le prologue de cette scène à cette autre. Rend ce que le joueur a choisi quand il est fini. */
  play(from?: SceneId, last?: SceneId): Promise<Answers>;
  frame(realNow: number): void;
  /** Son permis : à appeler dans le clic qui lance la partie. */
  unlock(): void;
  /** L'onglet est caché. */
  sleep(on: boolean): void;
  resize(): void;
  readonly scene: Scene;
  readonly stage: Stage;
  /** Le regard du joueur. */
  readonly view: ReturnType<typeof createView>;
  readonly playing: SceneId | null;
  readonly paused: boolean;
  dispose(): void;
}

/** Prépare tout le prologue d'avance : une fois lancé, plus rien ne se charge. */
export async function createPrologue(canvas: HTMLCanvasElement, engine: Engine, place: HTMLElement, pad: HTMLElement, options: () => Options): Promise<Prologue> {
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.skipPointerMovePicking = true;
  const touch = matchMedia('(pointer: coarse)').matches;
  const reduced = () => options().reduced;
  const lens = createLens(scene, reduced);
  scene.activeCamera = lens.camera;
  // Avant les décors : la chaîne d'image change les programmes de toutes les matières.
  const pipeline = createPipeline(scene);

  const [house, brother, sister, mother, outsider] = await Promise.all([
    createHouse(scene), createHuman(scene, 'brother'), createHuman(scene, 'sister'), createHuman(scene, 'mother'), createHuman(scene, 'stranger'),
  ]);
  const cast = { brother, sister, mother, stranger: outsider }, everyone = HUMANS;
  const props = createProps(scene);
  for (const { meshes } of Object.values(cast)) {
    for (const mesh of meshes) {
      mesh.receiveShadows = true;
      mesh.alwaysSelectAsActiveMesh = true;
    }
    house.cast(meshes);
  }
  for (const mesh of props.meshes) mesh.receiveShadows = true;
  house.cast(props.meshes);
  const footing = createFooting(scene, everyone.flatMap((id): Pad[] => {
    const nodes = cast[id].root.getDescendants(false) as TransformNode[], bone = (name: string) => nodes.find(n => n.name === name)!;
    // Une robe cache les pieds : c'est elle qui assombrit le sol.
    const wide = id === 'mother' ? 0.85 : id === 'sister' ? 0.55 : 0.62;
    return [
      { node: bone('toes.l'), reach: 0.25, rest: 0.05, dark: 0.86 }, { node: bone('toes.r'), reach: 0.25, rest: 0.05, dark: 0.86 },
      { node: bone('foot.l'), reach: 0.23, rest: 0.2, dark: 0.8 }, { node: bone('foot.r'), reach: 0.23, rest: 0.2, dark: 0.8 },
      { node: cast[id].root, reach: wide, rest: 0.02, dark: 0.6 },
    ];
  }));
  const impacts = createImpacts(scene);
  const streaks = createStreaks(scene, { brother: brother.edge, stranger: outsider.edge });
  const ring = createTimingRing(scene);

  const ui = createUi(place);
  const sound = createSounds(!options().sound);
  const clock = createClock();
  const tempo = createTempo(clock);
  const flow = createFlow();
  const answers: Answers = { saved: 'sister' };
  let teaching = true;
  // Pendant la leçon, on a toujours le cercle et du temps : c'est là qu'on apprend. La nuit, le niveau choisi.
  const rules = (): Rules => (teaching ? DIFFICULTIES.story : DIFFICULTIES[options().difficulty]);
  const duel = createDuel({ clock, tempo, ring, lens, sound, ui, impacts, rules });
  // La même main qu'en ville : souris pour regarder, ZQSD ou flèches pour marcher, deux pouces sur un écran.
  const view = createView(canvas, touch);
  const drive = createDrive(canvas, pad, view, { active: () => stroll.free && !paused });
  const stroll = createStroll({ cast, lens, view, drive });
  const grip = createGrip(window);
  ui.onGrip = on => grip.touch(on);
  const stage = createStage({ flow, clock, tempo, ui, lens, sound, duel, impacts, house, cast, props, streaks, answers, stroll, grip, view });

  const menu = createPause(place, {
    resume: () => pause(false),
    skip: () => {
      pause(false);
      flow.stop();
    },
    sound: on => sound.setMuted(!on),
  }, options().sound);
  let paused = false;
  let playing: SceneId | null = null;
  /** Heure de la dernière image. */
  let seen = performance.now();
  const pause = (on: boolean) => {
    if (on === paused || (on && playing === null)) return;
    paused = on;
    // On ne passe pas le choix : c'est tout le prologue.
    menu.show(on, playing !== 'choice');
    sound.sleep(on);
    if (on) {
      clock.pause();
      drive.clear();
      grip.clear();
      // Le menu se clique : la souris revient, même si la pause vient de la manette.
      view.release();
    } else {
      void view.capture();
      seen = performance.now();
      clock.resume(seen);
      quality.settle();
    }
  };

  const input = createInput(window, { surface: canvas, device: touch ? 'touch' : 'keyboard', menus: () => paused || playing === null });
  const queued: TimedAction[] = [];
  ui.onPad = (action, realMs) => queued.push({ action, realMs });
  // Échap rend la souris : le jeu s'arrête avec elle.
  view.onChange(on => {
    if (!on && !touch) queued.push({ action: 'suspend', realMs: performance.now() });
  });
  const click = () => {
    if (playing !== null && !paused && !touch && !ui.asking) void view.capture();
  };
  canvas.addEventListener('click', click);
  const handle = ({ action, realMs }: TimedAction) => {
    if (action === 'pause') return pause(!paused);
    if (action === 'suspend') return pause(true);
    if (action === 'tuning') return meter.toggle();
    if (paused || playing === null) return;
    if (ui.handle(action)) return;
    if (DEFENSES.includes(action) && duel.press(action as DefenseKind, clock.toGame(realMs))) return;
    // Au doigt, on touche l'écran pour marcher et pour regarder : seul le bouton agit.
    if (action === 'tap' && stroll.free && touch) return;
    if (action === 'confirm' || action === 'jump' || action === 'parry' || action === 'tap' || (action === 'skill' && stroll.free)) stage.nudge();
  };

  // Qualité : elle s'adapte toute seule, hors des coups à défendre.
  const sharp = 1 / Math.min(devicePixelRatio || 1, touch ? 1.35 : 1.5);
  const quality = createQuality(startLevel(touch));
  const setQuality = (index: number) => {
    const level = LEVELS[index]!;
    engine.setHardwareScalingLevel(sharp * level.scale);
    pipeline.samples = level.samples;
    pipeline.fxaaEnabled = level.samples === 1;
  };
  setQuality(quality.level);
  const meter = createMeter(place, () => `${Math.round(quality.fps)} images par seconde, qualité ${LEVELS[quality.level]!.name}`);

  const update = (dtMs: number, realMs: number) => {
    flow.tick(dtMs);
    duel.frame(dtMs, input.device);
    stage.update(dtMs, clock.now);
    footing.update();
    streaks.update(dtMs);
    lens.update(dtMs, realMs);
    house.setCut(wallsBefore(lens.camera.position));
    ring.update(realMs);
  };
  const frame = (realNow: number) => {
    const real = Math.min(100, Math.max(0, realNow - seen));
    seen = realNow;
    for (const action of input.drain()) handle(action);
    for (const action of queued.splice(0)) handle(action);
    ui.setDevice(input.device);
    document.body.classList.toggle('strolling', stroll.free && !paused);
    if (paused) return;
    tempo.update(realNow);
    update(clock.tick(realNow), real);
    // Avant de dessiner : changer la finesse efface l'écran, et on verrait une image noire.
    if (playing && quality.frame(realNow, duel.idle)) setQuality(quality.level);
    scene.render();
    meter.update(realNow);
  };

  // Chaque lumière, chaque corps et chaque effet passe une fois devant la carte graphique, derrière le rideau.
  for (const mood of ['morning', 'dusk', 'evening', 'fire', 'dawn', 'church'] satisfies Mood[]) {
    stage.set({ mood, candle: 1, people: everyone });
    for (const id of FIRES) house.setFire(id, 1);
    const { position } = stage.mark(mood === 'church' ? 'altar' : 'duelBrother');
    lens.cut({ eye: position.add(new Vector3(2, 3, 7)), at: position, fov: 1.2 });
    brother.give('sword');
    outsider.give('broken');
    for (const id of PROP_IDS) props.show(id, position);
    props.lay([position, position.add(new Vector3(2, 1, 0))]);
    props.wind(0.3, position);
    if (mood === 'church') stage.light(true);
    impacts.rehearse();
    for (const who of ['brother', 'stranger'] as const) streaks.start(who, 60);
    ring.show({ size: 2, open: true, either: true, blocked: false, tone: 'parry' }, [position], false, 'keyboard');
    // Deux fois : une traînée ne se dessine qu'à partir de deux positions.
    update(16, 16);
    update(16, 16);
    scene.render();
    await scene.whenReadyAsync();
    scene.render();
    ring.show(null, [], false, 'keyboard');
    stage.clear();
  }
  stage.clear();
  await sound.ready;

  return {
    scene, stage, view,
    get playing() {
      return playing;
    },
    get paused() {
      return paused;
    },
    unlock() {
      sound.unlock();
      void view.capture();
    },
    async play(from = 'horse', last = 'choice') {
      seen = performance.now();
      quality.settle();
      for (const id of ORDER.slice(ORDER.indexOf(from), ORDER.indexOf(last) + 1)) {
        playing = id;
        teaching = id === 'stranger';
        stage.clear();
        ui.curtain(1, 0);
        try {
          await SCENES[id](stage);
        } catch (error) {
          if (!(error instanceof Interrupted)) throw error;
          ui.curtain(1, 250);
          sound.silence(250);
          // Passée deux fois de suite : on enchaîne, sans rien casser.
          await flow.wait(300).catch(() => {});
        }
      }
      playing = null;
      return { ...answers };
    },
    frame,
    sleep(on) {
      if (on) pause(true);
    },
    resize: () => quality.settle(),
    dispose() {
      input.dispose();
      grip.dispose();
      canvas.removeEventListener('click', click);
      drive.dispose();
      view.dispose();
      document.body.classList.remove('strolling');
      flow.stop();
      sound.dispose();
      menu.dispose();
      meter.dispose();
      ui.dispose();
      scene.dispose();
    },
  };
}

interface PauseMenu {
  show(on: boolean, skippable: boolean): void;
  dispose(): void;
}
function createPause(place: HTMLElement, on: { resume(): void; skip(): void; sound(on: boolean): void }, sounding: boolean): PauseMenu {
  const box = document.createElement('div');
  box.className = 'story-pause board';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', 'Pause');
  box.dataset.menu = '';
  box.hidden = true;
  const title = document.createElement('h2');
  title.textContent = 'Pause';
  title.className = 'gilt';
  const button = (text: string, act: () => void) => {
    const one = document.createElement('button');
    one.type = 'button';
    one.className = 'beam';
    one.textContent = text;
    one.addEventListener('click', act);
    return one;
  };
  const back = button('Reprendre', on.resume);
  const skip = button('Passer cette scène', on.skip);
  let heard = sounding;
  const label = () => (heard ? 'Couper le son' : 'Remettre le son');
  const mute = button(label(), () => {
    heard = !heard;
    mute.textContent = label();
    on.sound(heard);
  });
  box.append(title, back, skip, mute);
  // Les flèches passent d'un bouton à l'autre : tout se fait sans la souris.
  box.addEventListener('keydown', event => {
    const step = event.code === 'ArrowDown' ? 1 : event.code === 'ArrowUp' ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const all = [...box.querySelectorAll('button')].filter(one => !one.hidden);
    all[(all.indexOf(document.activeElement as HTMLButtonElement) + step + all.length) % all.length]!.focus();
  });
  place.append(box);
  return {
    show(shown, skippable) {
      box.hidden = !shown;
      skip.hidden = !skippable;
      if (shown) back.focus();
    },
    dispose: () => box.remove(),
  };
}

/** Images par seconde, sur la touche T. */
function createMeter(place: HTMLElement, text: () => string) {
  const line = document.createElement('p');
  line.className = 'story-meter';
  line.hidden = true;
  place.append(line);
  let next = 0;
  return {
    toggle() {
      line.hidden = !line.hidden;
    },
    update(now: number) {
      if (line.hidden || now < next) return;
      next = now + 500;
      line.textContent = text();
    },
    dispose: () => line.remove(),
  };
}
