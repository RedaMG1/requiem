import { toSpeakers } from './ceiling';
import { createDeck, decode } from './deck';
import { THEMES, type ThemeId } from './themes';
import { createShuffle, STEPS, type Surface } from './versions';

const SOUND_IDS = [
  'parry', 'dodge', 'jump', 'hit', 'down', 'snuff',
  'windupSlash', 'windupChain', 'windupWave', 'windupFury', 'swing', 'swingHeavy', 'slam',
  'slash', 'stab', 'cleave', 'ram', 'cast', 'castBig', 'spark', 'shatter', 'guard', 'heal', 'revive',
  'counterStart', 'counter', 'enrage', 'crack', 'victory', 'defeat', 'move', 'confirm', 'refuse',
  'ready', 'perfect', 'strike', 'windupSweep', 'windupPierce', 'ultimate', 'quake', 'requiem', 'broken',
] as const;
/** Les petits sons des corps, ceux qu'on ne remarque que s'ils manquent. Plusieurs versions de chacun, pour ne jamais entendre deux fois la même. */
const FOLEY = {
  cloth: ['p-cloth1', 'p-cloth2', 'p-cloth3'],
  mail: ['p-mail1', 'p-mail2'],
  heave: ['p-heave1', 'p-heave2'],
  wince: ['p-wince'],
  robe: ['p-robe'],
  crown: ['p-crown'],
  scrape: ['p-scrape'],
  wax: ['p-wax'],
} as const;

export type SoundId = (typeof SOUND_IDS)[number];

/**
 * Combien de versions existent d'un même coup : `hit`, `hit-2`, `hit-3`…
 * Les annonces du boss n'en ont qu'une : on doit pouvoir se défendre les yeux fermés.
 */
const VERSIONS: Partial<Record<SoundId, number>> = { parry: 3, dodge: 3, jump: 3, hit: 3, swing: 3, swingHeavy: 3, slash: 3, stab: 3, cleave: 3, spark: 3, cast: 3 };
const versionsOf = (id: SoundId): readonly string[] => Array.from({ length: VERSIONS[id] ?? 1 }, (_, i) => (i === 0 ? id : `${id}-${i + 1}`));

export type FoleyId = keyof typeof FOLEY | 'step';

/** Tout ce que le combat peut jouer, musique à part. */
export const SOUND_FILES: readonly string[] = [...SOUND_IDS.flatMap(versionsOf), ...Object.values(FOLEY).flat(), ...Object.values(STEPS).flat()];

export interface Audio {
  /** Tenu quand tous les sons sont prêts, ou au plus tard après quelques secondes. N'échoue jamais. */
  readonly ready: Promise<void>;
  /** Les navigateurs n'autorisent le son qu'après un geste du joueur. */
  unlock(): void;
  play(id: SoundId, options?: { volume?: number; rate?: number }): void;
  /** Un petit son de corps, un peu différent à chaque fois. */
  foley(id: FoleyId, options?: { volume?: number; rate?: number }): void;
  /** 0 : calme. 1 : combat. 2 : seconde moitié. */
  music(intensity: 0 | 1 | 2): void;
  /** Change de morceau. `fresh` : il part de sa première note, sans attendre la fin de l'autre. */
  theme(id: ThemeId, options?: { fresh?: boolean }): void;
  /** Garde ces morceaux prêts : un combat peut commencer d'un instant à l'autre. */
  keep(ids: readonly ThemeId[]): void;
  /** Le sol où l'on se bat. */
  ground(surface: Surface): void;
  /** Étouffe la musique pendant que le temps ralentit. */
  muffle(on: boolean): void;
  setMuted(muted: boolean): void;
  readonly muted: boolean;
  /** Suspend ou reprend tout, musique comprise. */
  sleep(on: boolean): void;
  dispose(): void;
}

/** Ce dont la carte se sert pour choisir la musique. */
export type Score = Pick<Audio, 'theme' | 'keep' | 'music' | 'ground' | 'muffle'>;

const MUSIC_VOLUME = 0.5;
const FADE_S = 1.6;
/** D'un lieu à l'autre, les musiques se croisent lentement. Au début d'un combat, elles se coupent presque. */
const CROSS_S = 5;
const CUT_S = 0.25;
/** Un réseau très lent ne doit pas empêcher de jouer sans son. */
const PATIENCE_MS = 8000;
const CLEAR_HZ = 19000;
const MUFFLED_HZ = 380;

/**
 * Sons du jeu. Un son absent ou un navigateur muet n'empêche jamais de jouer :
 * toutes les erreurs de chargement sont ignorées après un avertissement.
 * `first` : le morceau chargé d'avance. Sans lui, c'est la carte qui choisit.
 */
export function createAudio(first: ThemeId | null = 'watcher'): Audio {
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  let filter: BiquadFilterNode | null = null;
  let muffled = false;
  let intensity: 0 | 1 | 2 = 0;
  let muted = false;
  let playing = first;
  let floor: Surface = 'stone';
  const buffers = new Map<string, AudioBuffer>();
  const deck = createDeck<ThemeId>(id => THEMES[id].layers);
  const shuffle = createShuffle();

  const applyMix = (fadeS: number) => {
    if (playing) deck.mix(playing, THEMES[playing].mix[intensity].map(level => level * MUSIC_VOLUME), fadeS);
  };

  // Décodés dès l'écran titre, sans attendre le premier clic : rien à faire pendant le combat.
  const loaded: Promise<unknown> = typeof OfflineAudioContext === 'undefined'
    ? Promise.resolve()
    : Promise.all([
        deck.keep(first ? [first] : []),
        Promise.allSettled(SOUND_FILES.map(async name => buffers.set(name, await decode(name)))).then(results => {
          const failed = results.filter(r => r.status === 'rejected');
          if (failed.length > 0) console.warn(`${failed.length} sons non chargés`, failed);
        }),
      ]);

  const startMusic = (ctx: AudioContext, output: AudioNode) => {
    filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = CLEAR_HZ;
    filter.connect(output);
    deck.connect(ctx, filter);
    applyMix(FADE_S);
  };

  const emit = (name: string, { volume = 1, rate = 1 }: { volume?: number; rate?: number } = {}) => {
    const buffer = buffers.get(name);
    if (!context || !master || !buffer) return;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const gain = context.createGain();
    gain.gain.value = volume;
    source.connect(gain).connect(master);
    source.start();
  };

  return {
    ready: Promise.race([loaded.then(() => {}), new Promise<void>(done => setTimeout(done, PATIENCE_MS))]),
    unlock() {
      if (context) return void context.resume();
      if (typeof AudioContext === 'undefined') return;
      const ctx = new AudioContext({ latencyHint: 'interactive' });
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -8;
      limiter.ratio.value = 8;
      limiter.attack.value = 0.002;
      toSpeakers(ctx, limiter);
      const output = ctx.createGain();
      output.gain.value = muted ? 0 : 1;
      output.connect(limiter);
      context = ctx;
      master = output;
      void loaded.then(() => {
        if (ctx.state !== 'closed') startMusic(ctx, output);
      });
    },
    play(id, options) {
      const versions = versionsOf(id);
      emit(versions[shuffle(id, versions.length)]!, options);
    },
    foley(id, { volume = 1, rate = 1 } = {}) {
      const versions = id === 'step' ? STEPS[floor] : FOLEY[id];
      emit(versions[shuffle(id, versions.length)]!, { volume, rate: rate * (0.95 + 0.1 * Math.random()) });
    },
    music(next) {
      if (next === intensity) return;
      intensity = next;
      applyMix(FADE_S);
    },
    theme(id, { fresh = false } = {}) {
      if (id === playing && !fresh) return;
      if (playing && playing !== id) deck.mix(playing, [], fresh ? CUT_S : CROSS_S);
      if (fresh) deck.rewind(id, CUT_S);
      playing = id;
      applyMix(fresh ? 0.05 : CROSS_S);
    },
    keep(ids) {
      void deck.keep(ids);
    },
    ground(surface) {
      floor = surface;
    },
    muffle(on) {
      if (on === muffled) return;
      muffled = on;
      if (context && filter) filter.frequency.setTargetAtTime(on ? MUFFLED_HZ : CLEAR_HZ, context.currentTime, on ? 0.05 : 0.16);
    },
    setMuted(value) {
      muted = value;
      if (context && master) master.gain.setTargetAtTime(value ? 0 : 1, context.currentTime, 0.02);
    },
    get muted() {
      return muted;
    },
    sleep(on) {
      void (on ? context?.suspend() : context?.resume());
    },
    dispose() {
      deck.dispose();
      void context?.close();
      context = null;
    },
  };
}
