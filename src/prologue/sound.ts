import { readFile } from '../files';

/** Sons du combat repris ici, puis ceux du prologue. */
const SHOTS = [
  'parry', 'perfect', 'dodge', 'jump', 'hit', 'snuff', 'slash', 'strike', 'slam', 'crack', 'confirm', 'move', 'windupSlash', 'windupChain', 'windupWave', 'swingHeavy', 'enrage',
  'p-stick1', 'p-stick2', 'p-stick3', 'p-tap', 'p-perfect', 'p-whip', 'p-stepGrass', 'p-shutter', 'p-light', 'p-humGirl', 'p-humBrother', 'p-step', 'p-creak', 'p-roof', 'p-break', 'p-grab', 'p-fall', 'p-hush', 'p-whisper', 'p-slip', 'p-dawn', 'p-title',
  'p-stone1', 'p-stone2', 'p-stone3', 'p-earth1', 'p-earth2', 'p-earth3', 'p-cloth1', 'p-cloth2', 'p-cloth3', 'p-chair', 'p-sigh', 'p-gasp', 'p-draw', 'p-pick', 'p-crown', 'p-ember', 'p-leaves',
] as const;
const LOOPS = ['p-day', 'p-evening', 'p-birds', 'p-crickets', 'p-hearth', 'p-wind', 'p-heart', 'p-table', 'p-panting', 'music1'] as const;
export type ShotId = (typeof SHOTS)[number];
export type LoopId = (typeof LOOPS)[number];
export const PROLOGUE_SOUNDS: readonly string[] = [...SHOTS, ...LOOPS];

export interface Sounds {
  readonly ready: Promise<void>;
  /** À appeler après un geste du joueur : avant, le navigateur refuse. */
  unlock(): void;
  /** Rend de quoi arrêter ce son en douceur. */
  play(id: ShotId, options?: { volume?: number; rate?: number; pan?: number }): (fadeMs?: number) => void;
  /** Volume d'une boucle. Elle démarre au premier volume non nul. */
  loop(id: LoopId, volume: number, fadeMs?: number): void;
  /** Coupe toutes les boucles. */
  silence(fadeMs?: number): void;
  setMuted(muted: boolean): void;
  sleep(on: boolean): void;
  dispose(): void;
}

const PATIENCE_MS = 10_000;

/** Un son absent ou un navigateur muet n'empêche jamais de jouer. */
export function createSounds(startMuted: boolean): Sounds {
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  let muted = startMuted;
  const buffers = new Map<string, AudioBuffer>();
  const loops = new Map<LoopId, { gain: GainNode; source: AudioBufferSourceNode; volume: number }>();
  /** Volumes demandés avant que le son ne soit permis ou chargé. */
  const wanted = new Map<LoopId, number>();
  const decoder = typeof OfflineAudioContext === 'undefined' ? null : new OfflineAudioContext(1, 1, 44100);
  const loaded = decoder === null ? Promise.resolve() : Promise.allSettled(PROLOGUE_SOUNDS.map(async name => {
    const { buffer } = await readFile(`audio/${name}.ogg`);
    buffers.set(name, await decoder.decodeAudioData(buffer));
  })).then(results => {
    const failed = results.filter(r => r.status === 'rejected');
    if (failed.length > 0) console.warn(`${failed.length} sons du prologue non chargés`, failed);
  });

  const setLoop = (id: LoopId, volume: number, fadeMs: number) => {
    const buffer = buffers.get(id);
    if (!context || !master || !buffer) return;
    const now = context.currentTime;
    let one = loops.get(id);
    if (!one) {
      if (volume === 0) return;
      const gain = context.createGain();
      gain.gain.value = 0;
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(gain).connect(master);
      source.start();
      loops.set(id, (one = { gain, source, volume: 0 }));
    }
    one.volume = volume;
    one.gain.gain.cancelScheduledValues(now);
    one.gain.gain.setTargetAtTime(volume, now, Math.max(0.004, fadeMs / 3000));
    if (volume > 0) return;
    // Une boucle éteinte ne coûte rien : on la rend.
    loops.delete(id);
    one.source.stop(now + fadeMs / 1000 + 0.3);
  };

  return {
    ready: Promise.race([loaded, new Promise<void>(done => setTimeout(done, PATIENCE_MS))]),
    unlock() {
      if (context) return void context.resume();
      if (typeof AudioContext === 'undefined') return;
      context = new AudioContext({ latencyHint: 'interactive' });
      const limiter = context.createDynamicsCompressor();
      limiter.threshold.value = -8;
      limiter.ratio.value = 8;
      limiter.attack.value = 0.002;
      limiter.connect(context.destination);
      master = context.createGain();
      master.gain.value = muted ? 0 : 1;
      master.connect(limiter);
      void loaded.then(() => {
        for (const [id, volume] of wanted) setLoop(id, volume, 600);
      });
    },
    play(id, { volume = 1, rate = 1, pan = 0 } = {}) {
      const buffer = buffers.get(id);
      if (!context || !master || !buffer) return () => {};
      const ctx = context;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = rate;
      const gain = ctx.createGain();
      gain.gain.value = volume;
      const side = ctx.createStereoPanner();
      side.pan.value = pan;
      source.connect(gain).connect(side).connect(master);
      source.start();
      return (fadeMs = 120) => {
        gain.gain.setTargetAtTime(0, ctx.currentTime, Math.max(0.004, fadeMs / 3000));
        source.stop(ctx.currentTime + fadeMs / 1000 + 0.1);
      };
    },
    loop(id, volume, fadeMs = 800) {
      wanted.set(id, volume);
      setLoop(id, volume, fadeMs);
    },
    silence(fadeMs = 60) {
      for (const id of wanted.keys()) wanted.set(id, 0);
      for (const id of [...loops.keys()]) setLoop(id, 0, fadeMs);
    },
    setMuted(value) {
      muted = value;
      if (context && master) master.gain.setTargetAtTime(value ? 0 : 1, context.currentTime, 0.02);
    },
    sleep(on) {
      void (on ? context?.suspend() : context?.resume());
    },
    dispose() {
      void context?.close();
      context = master = null;
      loops.clear();
      buffers.clear();
    },
  };
}
