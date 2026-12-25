import { readFile } from '../files';

const SOUND_IDS = [
  'parry', 'dodge', 'jump', 'hit', 'down', 'snuff',
  'windupSlash', 'windupChain', 'windupWave', 'windupFury', 'swing', 'swingHeavy', 'slam',
  'slash', 'stab', 'cleave', 'ram', 'cast', 'castBig', 'spark', 'shatter', 'guard', 'heal', 'revive',
  'counterStart', 'counter', 'enrage', 'crack', 'victory', 'defeat', 'move', 'confirm', 'refuse',
  'ready', 'perfect', 'strike', 'windupSweep', 'windupPierce', 'ultimate', 'quake', 'requiem', 'broken',
] as const;
/** Les petits sons des corps, ceux qu'on ne remarque que s'ils manquent. Plusieurs versions de chacun, pour ne jamais entendre deux fois la même. */
const FOLEY = {
  step: ['p-stone1', 'p-stone2', 'p-stone3'],
  cloth: ['p-cloth1', 'p-cloth2', 'p-cloth3'],
  mail: ['p-mail1', 'p-mail2'],
  heave: ['p-heave1', 'p-heave2'],
  wince: ['p-wince'],
  robe: ['p-robe'],
  crown: ['p-crown'],
  scrape: ['p-scrape'],
  wax: ['p-wax'],
} as const;
const LAYERS = ['music0', 'music1', 'music2'] as const;

export type SoundId = (typeof SOUND_IDS)[number];

export type FoleyId = keyof typeof FOLEY;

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
  /** Part de la musique qu'on entend ici, de 0 à 1 : dans la vallée, il n'y a que le vent. */
  presence(share: number): void;
  /** Étouffe la musique pendant que le temps ralentit. */
  muffle(on: boolean): void;
  setMuted(muted: boolean): void;
  readonly muted: boolean;
  /** Suspend ou reprend tout, musique comprise. */
  sleep(on: boolean): void;
  dispose(): void;
}

/** Volume de chaque couche musicale, selon l'intensité. */
const MIX: Record<0 | 1 | 2, readonly number[]> = { 0: [0.75, 0, 0], 1: [0.6, 0.6, 0], 2: [0.55, 0.75, 0.7] };
const MUSIC_VOLUME = 0.5;
const FADE_S = 1.6;
/** Un réseau très lent ne doit pas empêcher de jouer sans son. */
const PATIENCE_MS = 8000;
const CLEAR_HZ = 19000;
const MUFFLED_HZ = 380;

/**
 * Sons du jeu. Un son absent ou un navigateur muet n'empêche jamais de jouer :
 * toutes les erreurs de chargement sont ignorées après un avertissement.
 */
export function createAudio(): Audio {
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  let layers: GainNode[] = [];
  let filter: BiquadFilterNode | null = null;
  let muffled = false;
  let intensity: 0 | 1 | 2 = 0;
  let muted = false;
  let share = 1;
  const buffers = new Map<string, AudioBuffer>();

  const applyMix = () => {
    if (!context) return;
    const now = context.currentTime;
    layers.forEach((gain, i) => gain.gain.setTargetAtTime(MIX[intensity][i]! * MUSIC_VOLUME * share, now, FADE_S / 3));
  };

  const load = async (ctx: BaseAudioContext, name: string) => {
    const { buffer } = await readFile(`audio/${name}.ogg`);
    buffers.set(name, await ctx.decodeAudioData(buffer));
  };
  // Décodés dès l'écran titre, sans attendre le premier clic : rien à faire pendant le combat.
  const decoder = typeof OfflineAudioContext === 'undefined' ? null : new OfflineAudioContext(1, 1, 44100);
  const loaded: Promise<void> = decoder === null
    ? Promise.resolve()
    : Promise.allSettled([...SOUND_IDS, ...Object.values(FOLEY).flat(), ...LAYERS].map(name => load(decoder, name))).then(results => {
        const failed = results.filter(r => r.status === 'rejected');
        if (failed.length > 0) console.warn(`${failed.length} sons non chargés`, failed);
      });

  const startMusic = (ctx: AudioContext, output: AudioNode) => {
    // Les trois couches partent ensemble et restent calées : l'intensité ne fait que les mélanger.
    const at = ctx.currentTime + 0.1;
    filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = CLEAR_HZ;
    filter.connect(output);
    const bus = filter;
    layers = LAYERS.map(name => {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(bus);
      const buffer = buffers.get(name);
      if (buffer) {
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.connect(gain);
        source.start(at);
      }
      return gain;
    });
    applyMix();
  };

  let turns = 0;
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
    ready: Promise.race([loaded, new Promise<void>(done => setTimeout(done, PATIENCE_MS))]),
    unlock() {
      if (context) return void context.resume();
      if (typeof AudioContext === 'undefined') return;
      const ctx = new AudioContext({ latencyHint: 'interactive' });
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -8;
      limiter.ratio.value = 8;
      limiter.attack.value = 0.002;
      limiter.connect(ctx.destination);
      const output = ctx.createGain();
      output.gain.value = muted ? 0 : 1;
      output.connect(limiter);
      context = ctx;
      master = output;
      void loaded.then(() => {
        if (ctx.state !== 'closed') startMusic(ctx, output);
      });
    },
    play: (id, options) => emit(id, options),
    foley(id, { volume = 1, rate = 1 } = {}) {
      const versions = FOLEY[id];
      turns++;
      emit(versions[turns % versions.length]!, { volume, rate: rate * (0.95 + 0.1 * ((turns * 0.618) % 1)) });
    },
    music(next) {
      intensity = next;
      applyMix();
    },
    presence(next) {
      if (Math.abs(next - share) < 0.01) return;
      share = next;
      applyMix();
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
      void context?.close();
      context = null;
    },
  };
}
