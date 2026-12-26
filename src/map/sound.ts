import type { Score } from '../audio/audio';
import { toSpeakers } from '../audio/ceiling';
import { createDeck, decode } from '../audio/deck';
import type { ThemeId } from '../audio/themes';
import { createShuffle, PUSHES, RUNS, STEPS, type Surface } from '../audio/versions';
import { ACCENTS, LOOPS, PLACES, surfaceAt, type AccentId, type LoopId } from './ambience';
import type { Area } from './areas';
import type { Side } from './steps';
import { running } from './stride';
import type { Watcher } from './watcher';

/** Les sons de la carte : ses pas, ses gestes, l'air de chaque lieu, les veilleurs qui rôdent, et le choix de la musique. */

/** Les petits sons du corps en marche. */
const BODY = {
  cloth: ['m-cloth1', 'm-cloth2', 'm-cloth3'],
  cape: ['m-cape1', 'm-cape2', 'm-cape3'],
  lantern: ['m-lantern1', 'm-lantern2', 'm-lantern3'],
  breath: ['m-breath1', 'm-breath2', 'm-breath3'],
  brake: ['m-brake1', 'm-brake2'],
  first: ['m-first'],
  caught: ['m-caught'],
} as const;
/**
 * Ce qu'on entend quand il se sert de ses mains, quand une porte cède, quand un veilleur réagit. `ground` : le sol répond aussi, selon ce qu'il foule.
 * Un nouveau geste, un nouvel objet : une ligne ici, puis `sound.act('son nom')` à l'instant où cela se voit.
 */
const ACTS = {
  // Allumer une veilleuse : les instants de `kindling.ts`.
  kneel: { files: ['m-kneel1', 'm-kneel2'], volume: 0.6 },
  knee: { files: ['m-knee1', 'm-knee2'], volume: 0.7, ground: 0.3 },
  lift: { files: ['m-wax1', 'm-wax2'], volume: 0.7 },
  light: { files: ['m-wick1', 'm-wick2'], volume: 0.8 },
  rest: { files: ['m-set1', 'm-set2'], volume: 0.8 },
  rise: { files: ['m-cloth1', 'm-cloth2', 'm-cloth3'], volume: 0.8 },
  drop: { files: ['m-drop'], volume: 0.8 },
  windows: { files: ['m-windows'], volume: 0.8 },
  // Les flammes, la grille, les portes de la cathédrale.
  altar: { files: ['m-altar'], volume: 0.9 },
  locked: { files: ['m-locked'], volume: 0.7 },
  gate: { files: ['m-gate'], volume: 1 },
  palm: { files: ['m-palm'], volume: 0.8 },
  heave: { files: ['m-heave1', 'm-heave2'], volume: 0.7 },
  doors: { files: ['m-doors'], volume: 1 },
  // Un veilleur errant : il l'a vue, il renonce, il fond.
  noticed: { files: ['m-noticed'], volume: 0.9 },
  lost: { files: ['m-lost'], volume: 0.8 },
  melt: { files: ['m-melt'], volume: 0.9 },
} as const satisfies Record<string, { files: readonly string[]; volume: number; ground?: number }>;
export type ActId = keyof typeof ACTS;
const named = (prefix: string, from: Readonly<Record<string, readonly string[]>>) => Object.fromEntries(Object.entries(from).map(([id, files]) => [prefix + id, files]));
const filesOf = (from: Readonly<Record<string, { files: readonly string[] }>>) => Object.fromEntries(Object.entries(from).map(([id, { files }]) => [id, files]));
const SHOTS: Readonly<Record<string, readonly string[]>> = { ...STEPS, ...named('run-', RUNS), ...named('push-', PUSHES), ...BODY, ...named('act-', filesOf(ACTS)), ...filesOf(ACCENTS) };
/** Tout ce que la carte peut jouer, pour vérifier que rien ne manque. */
export const MAP_SOUNDS: readonly string[] = [...Object.values(SHOTS), ...Object.values(LOOPS)].flat();

const VOLUME = 0.8;
/** On traverse parfois un lieu sans s'y arrêter : la musique attend un peu avant de changer. */
const DWELL_S = 5;
/** Le chant dure un moment, puis laisse le lieu respirer : une musique qui ne se tait jamais finit par lasser. */
const SONG_S = 62, REST_S = 34;
/** Jusqu'où l'on entend un veilleur. */
const NEAR_M = 15;
/** Une lanterne qui penche plus que `quiet` se fait entendre ; plus que `hard`, c'est qu'il freine ou tourne court. De 0 à 1. Mesuré : 0,45 au plus en marchant droit, 0,56 en courant, plus de 0,8 au départ et à l'arrêt. */
const TILT = { quiet: 0.62, hard: 0.83 };
/** Ce que perd un bruit avec la distance : à `half` mètres, la moitié. */
const FAR = { half: 14, least: 0.22 };
const FADE_S = 3;

export interface Hearing {
  x: number;
  z: number;
  /** Où regarde la caméra : c'est elle qui a les oreilles. */
  yaw: number;
  /** Allure, en m/s. */
  pace: number;
  /** Un pied vient de se poser, en route. */
  landed: boolean;
  /** Lequel s'est posé, lequel a quitté le sol, même pour un petit pas sur place. */
  fell: Side;
  rose: Side;
  /** De combien la lanterne penche, de 0 à 1. */
  swing: number;
  area: Area;
  foes: readonly Watcher[];
}
interface Shot { volume?: number; rate?: number; pan?: number; echo?: number }

export function createSound() {
  let ctx: AudioContext | null = null;
  let out: GainNode, walls: GainNode, from: StereoPannerNode, noise: AudioBuffer;
  let quiet = false, soft = false;
  const level = () => (quiet ? 0 : soft ? VOLUME * 0.35 : VOLUME);
  let score: Score | null = null;
  const buffers = new Map<string, AudioBuffer>();
  const deck = createDeck<LoopId>(id => LOOPS[id]);
  /** Le veilleur le plus proche, à part : il vient de la gauche ou de la droite. */
  const lurker = createDeck<LoopId>(id => LOOPS[id]);
  const shuffle = createShuffle();
  // Chargés pendant que la ville se prépare. Un son absent ne se fait pas remarquer autrement.
  if (typeof OfflineAudioContext !== 'undefined') {
    for (const name of new Set(Object.values(SHOTS).flat())) decode(name).then(buffer => buffers.set(name, buffer), (error: unknown) => console.warn(`Son ${name} non chargé`, error));
    void deck.keep(['hunt']);
    void lurker.keep(['watcher']);
  }

  // --- Ce qui se souvient d'un moment à l'autre ---
  let area: Area | null = null;
  let theme: ThemeId | null = null;
  let dwell = 0, hush = 6, effort = 0, breathe = 0, top = 0, prowl = -1, chased = false, chimed = 0, sung = 0;
  let hung = 0, swinging = false, squeak = 0;
  let ear: Pick<Hearing, 'x' | 'z' | 'yaw'> = { x: 0, z: 0, yaw: 0 }, floor: Surface = 'stone', echoes = 0;

  /** Un son déjà chargé. `echo` : combien les murs le renvoient. */
  const shot = (id: string, { volume = 1, rate = 1, pan = 0, echo = 0 }: Shot = {}) => {
    const files = SHOTS[id]!, buffer = buffers.get(files[shuffle(id, files.length)]!);
    if (!ctx || !buffer) return;
    const source = ctx.createBufferSource(), gain = ctx.createGain(), side = ctx.createStereoPanner();
    source.buffer = buffer;
    source.playbackRate.value = rate * (0.95 + 0.1 * Math.random());
    gain.gain.value = volume;
    side.pan.value = pan;
    source.connect(gain).connect(side).connect(out);
    if (echo > 0) {
      const send = ctx.createGain();
      send.gain.value = echo;
      side.connect(send).connect(walls);
    }
    source.start();
  };
  // Sons calculés sur place : ils changent à chaque fois, sans aucun fichier.
  const env = (ctx: AudioContext, node: AudioNode, at: number, peak: number, attack: number, decay: number) => {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(peak, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
    node.connect(gain).connect(out);
  };
  const tone = (hz: number, peak: number, decay: number, type: OscillatorType = 'sine', attack = 0.005, delay = 0) => {
    if (!ctx) return;
    const wave = ctx.createOscillator(), at = ctx.currentTime + delay;
    wave.type = type;
    wave.frequency.value = hz;
    env(ctx, wave, at, peak, attack, decay);
    wave.start(at);
    wave.stop(at + attack + decay + 0.05);
  };
  const hiss = (peak: number, decay: number, hz: number, q = 1) => {
    if (!ctx) return;
    const source = ctx.createBufferSource(), band = ctx.createBiquadFilter();
    source.buffer = noise;
    source.playbackRate.value = 0.8 + Math.random() * 0.4;
    band.type = 'bandpass';
    band.frequency.value = hz;
    band.Q.value = q;
    source.connect(band);
    env(ctx, band, ctx.currentTime, peak, 0.004, decay);
    source.start(0, Math.random());
    source.stop(ctx.currentTime + decay + 0.1);
  };
  /** De quel côté est ce point, vu de la caméra, et à quelle distance. */
  const toward = (x: number, z: number) => {
    const dx = x - ear.x, dz = z - ear.z, far = Math.hypot(dx, dz);
    return { far, side: (dx * Math.cos(ear.yaw) - dz * Math.sin(ear.yaw)) / Math.max(far, 1) };
  };
  /** Une cloche au loin : une note de l'accord de la nuit, sonnée une à trois fois. */
  const bell = (delay = 0) => {
    const root = [1, 1, 0.75, 0.667][Math.floor(Math.random() * 4)]!, strokes = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < strokes; i++) for (const [hz, peak, decay] of [[98, 0.16, 7], [196.6, 0.09, 5], [235, 0.07, 4], [294, 0.05, 3], [392, 0.03, 2.4]] as const) tone(hz * root, peak * (1 - i * 0.25), decay, 'sine', 0.004, delay + i * 2.3);
  };

  /** L'air du lieu, plus ou moins fort. */
  const air = (where: Area, share: number, fadeS: number) => {
    for (const id of Object.keys(LOOPS) as LoopId[]) if (id !== 'watcher' && id !== 'hunt') deck.mix(id, [(PLACES[where].loops[id] ?? 0) * share], fadeS);
  };
  const prowling = (volume: number, fadeS: number) => {
    if (volume === prowl || (volume > 0 && Math.abs(volume - prowl) < 0.02)) return;
    prowl = volume;
    lurker.mix('watcher', [volume], fadeS);
  };
  const chase = (on: boolean, fadeS = on ? 0.5 : 3.5) => {
    if (on === chased) return;
    chased = on;
    deck.mix('hunt', [on ? 0.6 : 0], fadeS);
    sung = 0;
    score?.music(on ? 1 : 0);
  };

  /** Un pied se pose : à plat et lourd en course, sur le talon au pas, à peine pour un petit pas sur place. Puis sa pointe pousse. */
  const tread = ({ pace, landed, fell, rose, swing }: Hearing) => {
    // Aucun pas n'appuie comme le précédent.
    const force = Math.min(1, 0.32 + pace * 0.085) * (0.86 + 0.24 * Math.random()), pan = (side: Side) => (side ? 0.1 : -0.1), runs = running(pace) > 0.5;
    if (rose >= 0 && runs) shot(`push-${floor}`, { volume: 0.7 * force, pan: pan(rose), echo: echoes * 0.4 });
    if (fell < 0) return;
    if (!landed) return shot(floor, { volume: 0.2 + pace * 0.05, rate: 1.08, pan: pan(fell), echo: echoes * 0.2 });
    shot(runs ? `run-${floor}` : floor, { volume: force, rate: 1.04 - force * 0.07, pan: pan(fell), echo: echoes * force });
    // Il freine ou tourne court : le pied qui encaisse racle un peu le sol.
    if (swing > TILT.hard && top - pace > 0.35) {
      shot('brake', { volume: Math.min(0.9, 0.25 + top * 0.08), pan: pan(fell), echo: echoes });
      top = pace;
    }
    if (pace > 5.5) shot('cape', { volume: 0.5 * force });
    else if (fell) shot('cloth', { volume: 0.3 * force });
  };
  /** L'anse grince au bout de son balancement : au départ, à l'arrêt, dans un virage. À allure égale, la lanterne pend droit et se tait. */
  const dangle = (dt: number, swing: number) => {
    const peak = hung, turned = swinging && swing < hung;
    if (swing !== hung) swinging = swing > hung;
    hung = swing;
    squeak -= dt;
    if (!turned || peak < TILT.quiet || squeak > 0) return;
    squeak = 0.3;
    const share = (peak - TILT.quiet) / (1 - TILT.quiet);
    shot('lantern', { volume: 0.25 + 0.5 * share, rate: 1.06 - 0.1 * share, pan: -0.25, echo: echoes * 0.3 });
  };
  const walk = (dt: number, hearing: Hearing) => {
    const { pace } = hearing;
    effort = Math.min(1, Math.max(0, effort + (pace > 6 ? dt / 7 : -dt / 5)));
    top = Math.max(pace, top - dt * 5);
    tread(hearing);
    dangle(dt, hearing.swing);
    breathe -= dt;
    if (effort > 0.42 && breathe <= 0) {
      breathe = pace > 6 ? 1.05 : 1.35;
      shot('breath', { volume: 0.3 + 0.7 * effort });
    }
  };
  const surroundings = (dt: number, { accents, every, echo }: (typeof PLACES)[Area]) => {
    hush -= dt;
    // Pendant une poursuite, la nuit se tait.
    if (hush > 0 || chased) return;
    hush = every[0] + Math.random() * (every[1] - every[0]);
    const id: AccentId = accents[Math.floor(Math.random() * accents.length)]!;
    shot(id, { volume: ACCENTS[id].volume * (0.45 + 0.55 * Math.random()), pan: Math.random() * 1.6 - 0.8, echo: echo * 0.5 });
  };
  /** Le veilleur le plus proche s'entend, à gauche ou à droite. */
  const listenFor = (foes: Hearing['foes']) => {
    let near = NEAR_M, side = 0, hunted = false;
    for (const foe of foes) {
      if (foe.dead) continue;
      hunted ||= foe.mood === 'alert' || foe.mood === 'chase';
      const at = toward(foe.x, foe.z);
      if (at.far < near) ({ far: near, side } = at);
    }
    if (ctx) from.pan.setTargetAtTime(side * 0.8, ctx.currentTime, 0.08);
    prowling(((1 - near / NEAR_M) ** 1.5) * 0.8, 0.4);
    chase(hunted);
  };

  return {
    /** À appeler après un geste du joueur : avant, le navigateur refuse. */
    async start() {
      if (ctx) return void ctx.resume();
      ctx = new AudioContext({ latencyHint: 'interactive' });
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -8;
      limiter.ratio.value = 8;
      limiter.attack.value = 0.002;
      toSpeakers(ctx, limiter);
      out = ctx.createGain();
      out.gain.value = level();
      out.connect(limiter);
      const size = ctx.sampleRate;
      noise = ctx.createBuffer(1, size * 2, size);
      const grain = noise.getChannelData(0);
      for (let i = 0; i < grain.length; i++) grain[i] = Math.random() * 2 - 1;
      // L'écho des murs : une seconde de bruit qui s'éteint, sans aigus.
      const room = ctx.createConvolver(), tail = ctx.createBuffer(2, size, size), soft = ctx.createBiquadFilter();
      for (const side of [0, 1]) {
        const data = tail.getChannelData(side);
        for (let i = 0; i < size; i++) data[i] = (Math.random() * 2 - 1) * Math.exp((-6.5 * i) / size) * Math.min(1, i / (0.012 * size));
      }
      room.buffer = tail;
      soft.type = 'lowpass';
      soft.frequency.value = 2600;
      walls = ctx.createGain();
      walls.connect(room).connect(soft).connect(out);
      deck.connect(ctx, out);
      from = ctx.createStereoPanner();
      from.connect(out);
      lurker.connect(ctx, from);
    },
    /** La musique est celle du combat : un seul endroit la joue, la carte dit laquelle. */
    conduct(next: Score) {
      score = next;
    },
    mute(on: boolean) {
      quiet = on;
      if (ctx) out.gain.setTargetAtTime(level(), ctx.currentTime, 0.02);
    },
    pause() {
      void ctx?.suspend();
    },
    resume() {
      void ctx?.resume();
    },
    /** À chaque image de la promenade. */
    update(dt: number, hearing: Hearing) {
      if (!ctx) return;
      const place = PLACES[hearing.area];
      ear = hearing;
      floor = surfaceAt(hearing.x, hearing.z);
      echoes = place.echo;
      if (hearing.area !== area) {
        area = hearing.area;
        dwell = 0;
        air(area, 1, FADE_S);
        score?.keep([place.battle]);
      }
      dwell += dt;
      if (theme !== place.theme && (theme === null || dwell > DWELL_S)) {
        theme = place.theme;
        sung = 0;
        score?.theme(theme);
      }
      sung = (sung + dt) % (SONG_S + REST_S);
      if (!chased) score?.music(theme !== 'watcher' && sung > SONG_S ? 2 : 0);
      walk(dt, hearing);
      surroundings(dt, place);
      listenFor(hearing.foes);
    },
    /** Un combat prend l'écran. Dehors, on entend encore le lieu ; dans la nef, plus rien. */
    battle(inside: boolean) {
      if (area) air(area, inside ? 0 : 0.45, 1.2);
      prowling(0, 0.2);
      chase(false, 0.4);
      // Au retour, le lieu et sa musique se remettent en place d'eux-mêmes.
      area = theme = null;
      effort = top = 0;
    },
    /** Le premier choc : c'est lui qui a frappé, ou elle. */
    clash(caught: boolean) {
      hiss(0.3, 0.4, 1800, 0.7);
      shot(caught ? 'caught' : 'first', { volume: 0.7 });
    },
    /** Un geste, une porte, un veilleur qui réagit. `from` : d'où cela vient, si ce n'est pas de lui. */
    act(id: ActId, from?: { readonly x: number; readonly z: number }) {
      const { volume, ground }: { volume: number; ground?: number } = ACTS[id];
      const { far, side } = from ? toward(from.x, from.z) : { far: 0, side: 0 };
      shot(`act-${id}`, { volume: volume * Math.max(FAR.least, 1 / (1 + far / FAR.half)), pan: side * 0.7, echo: Math.min(0.6, echoes * 0.6 + far * 0.012) });
      if (ground) shot(floor, { volume: ground, rate: 0.82 });
    },
    /** L'écran de pause : tout s'éloigne, rien ne s'arrête. */
    soften(on: boolean) {
      soft = on;
      if (ctx) out.gain.setTargetAtTime(level(), ctx.currentTime, 0.12);
      score?.muffle(on);
    },
    candle() {
      if (!ctx || ctx.currentTime - chimed < 0.07) return;
      chimed = ctx.currentTime;
      const hz = [523.25, 587.33, 698.46, 783.99, 880, 1046.5, 1174.7][Math.floor(Math.random() * 7)]!;
      tone(hz, 0.05, 1.3);
      tone(hz * 2.01, 0.018, 0.8);
      hiss(0.03, 0.2, 2600);
    },
    bell,
  };
}
