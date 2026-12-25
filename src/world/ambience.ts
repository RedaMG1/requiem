import { readFile } from '../files';
import type { Ambience, Footing } from './zones';

/** Ce qu'on entend en marchant : le lieu, les pas, et les petits bruits de chacun. La musique, elle, est celle du combat. */
const BEDS = ['p-wind', 'p-birds', 'p-crickets'] as const;
const SHOTS = ['p-stone1', 'p-stone2', 'p-stone3', 'p-earth1', 'p-earth2', 'p-earth3', 'p-stepGrass', 'p-creak', 'p-leaves', 'p-cloth1', 'p-cloth2', 'p-cloth3', 'p-light', 'p-tap'] as const;
type Name = (typeof BEDS)[number] | (typeof SHOTS)[number];
export const MAP_SOUNDS: readonly string[] = [...BEDS, ...SHOTS];

/** Un pas, selon ce qu'on a sous le pied : plusieurs versions, et une part d'herbe ou de tissu par-dessus. */
const STEPS: Readonly<Record<Footing, { of: readonly Name[]; volume: number; rate: number }>> = {
  grass: { of: ['p-stepGrass'], volume: 0.5, rate: 1 },
  earth: { of: ['p-earth1', 'p-earth2', 'p-earth3'], volume: 0.42, rate: 1 },
  sand: { of: ['p-earth1', 'p-earth2', 'p-earth3'], volume: 0.34, rate: 0.82 },
  stone: { of: ['p-stone1', 'p-stone2', 'p-stone3'], volume: 0.36, rate: 1 },
  wood: { of: ['p-stone1', 'p-stone2', 'p-stone3'], volume: 0.3, rate: 0.72 },
};
const NOTES = [523.25, 587.33, 698.46, 783.99, 880, 1046.5, 1174.7];

export type Soundscape = ReturnType<typeof createSoundscape>;

export function createSoundscape() {
  let ctx: AudioContext | null = null, out: GainNode, noise: AudioBuffer, turn = 0, last = 0, heard = 0, quiet = false;
  let water: { gain: GainNode; pan: StereoPannerNode; tone: BiquadFilterNode } | null = null;
  const buffers = new Map<string, AudioBuffer>(), beds = new Map<Name, GainNode>();
  /** Volumes voulus : le lieu change en fondu, sans rien recréer. */
  const wait = { creak: 6, leaf: 4, bell: 14 };

  const decoder = typeof OfflineAudioContext === 'undefined' ? null : new OfflineAudioContext(1, 1, 44100);
  const loaded = decoder === null ? Promise.resolve() : Promise.allSettled(MAP_SOUNDS.map(async name => { buffers.set(name, await decoder.decodeAudioData((await readFile(`audio/${name}.ogg`)).buffer)); }));

  const env = (node: AudioNode, at: number, peak: number, attack: number, decay: number) => {
    const g = ctx!.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(peak, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
    node.connect(g).connect(out);
  };
  const tone = (f: number, peak: number, decay: number, type: OscillatorType = 'sine', attack = 0.005, delay = 0) => {
    const o = ctx!.createOscillator(), t = ctx!.currentTime + delay;
    o.type = type;
    o.frequency.value = f;
    env(o, t, peak, attack, decay);
    o.start(t);
    o.stop(t + attack + decay + 0.05);
  };
  const hiss = (peak: number, decay: number, frequency: number, q = 1) => {
    const s = ctx!.createBufferSource(), f = ctx!.createBiquadFilter();
    s.buffer = noise;
    s.playbackRate.value = 0.8 + Math.random() * 0.4;
    f.type = 'bandpass';
    f.frequency.value = frequency;
    f.Q.value = q;
    env(s.connect(f), ctx!.currentTime, peak, 0.004, decay);
    s.start(0, Math.random());
    s.stop(ctx!.currentTime + decay + 0.1);
  };
  const shot = (name: Name, volume: number, rate = 1, pan = 0) => {
    const buffer = buffers.get(name);
    if (!ctx || !buffer) return;
    const source = ctx.createBufferSource(), gain = ctx.createGain(), side = ctx.createStereoPanner();
    source.buffer = buffer;
    source.playbackRate.value = rate * (0.94 + Math.random() * 0.12);
    gain.gain.value = volume * (0.8 + Math.random() * 0.35);
    side.pan.value = pan;
    source.connect(gain).connect(side).connect(out);
    source.start();
  };
  const glide = (param: AudioParam, value: number, seconds = 1.4): void => { param.setTargetAtTime(value, ctx!.currentTime, seconds / 3); };

  /** L'eau : un souffle filtré, qui va et vient comme un clapot, ou court comme un ruisseau. */
  const openWater = () => {
    const source = ctx!.createBufferSource(), low = ctx!.createBiquadFilter(), gain = ctx!.createGain(), pan = ctx!.createStereoPanner(), swell = ctx!.createOscillator(), depth = ctx!.createGain();
    source.buffer = noise;
    source.loop = true;
    low.type = 'bandpass';
    low.Q.value = 0.6;
    gain.gain.value = 0;
    swell.frequency.value = 0.23;
    const breath = ctx!.createGain();
    breath.gain.value = 0.7;
    depth.gain.value = 0.3;
    swell.connect(depth).connect(breath.gain);
    source.connect(low).connect(breath).connect(gain).connect(pan).connect(out);
    source.start();
    swell.start();
    water = { gain, pan, tone: low };
  };

  return {
    async start(): Promise<void> {
      if (ctx) return void ctx.resume();
      if (typeof AudioContext === 'undefined') return;
      ctx = new AudioContext();
      out = ctx.createGain();
      out.gain.value = quiet ? 0 : 0.85;
      out.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = noise.getChannelData(0);
      let brown = 0;
      for (let i = 0; i < data.length; i++) { const white = Math.random() * 2 - 1; brown = brown * 0.94 + white * 0.06; data[i] = white * 0.35 + brown * 2.2; }
      openWater();
      await loaded;
      for (const name of BEDS) {
        const buffer = buffers.get(name);
        if (!buffer || !ctx) continue;
        const source = ctx.createBufferSource(), gain = ctx.createGain();
        source.buffer = buffer;
        source.loop = true;
        gain.gain.value = 0;
        source.connect(gain).connect(out);
        source.start(0, Math.random() * buffer.duration);
        beds.set(name, gain);
      }
      heard = 0;
    },
    mute(on: boolean): void { quiet = on; if (ctx) out.gain.value = on ? 0 : 0.85; },
    pause(): void { void ctx?.suspend(); },
    resume(): void { void ctx?.resume(); },

    /** À chaque image. `yaw` : où regarde la caméra, pour savoir de quel côté vient l'eau. */
    listen(place: Ambience, x: number, z: number, yaw: number, dt: number): void {
      if (!ctx) return;
      wait.creak -= dt; wait.leaf -= dt; wait.bell -= dt;
      if (place.creaks > 0 && wait.creak <= 0) { wait.creak = (7 + Math.random() * 12) / place.creaks; shot('p-creak', 0.13 * place.creaks + 0.05, 0.75 + Math.random() * 0.3, Math.random() * 1.4 - 0.7); }
      if (place.leaves > 0.15 && wait.leaf <= 0) { wait.leaf = (3 + Math.random() * 7) / place.leaves; shot('p-leaves', 0.16 * place.leaves, 0.9, Math.random() * 1.6 - 0.8); }
      if (place.bell > 0 && wait.bell <= 0) { wait.bell = 26 + Math.random() * 14; this.bell(place.bell); }
      // Les volumes n'ont pas besoin d'être revus à chaque image.
      heard -= dt;
      if (heard > 0) return;
      heard = 0.25;
      const set = (name: Name, volume: number) => { const bed = beds.get(name); if (bed) glide(bed.gain, volume, 2.4); };
      set('p-wind', place.wind * 0.42);
      set('p-birds', place.birds * 0.34);
      set('p-crickets', place.crickets * 0.24);
      if (!water) return;
      const from = place.water;
      if (!from) return glide(water.gain.gain, 0, 1.5);
      const dx = from.lapping ? 0 : from.x - x, dz = from.z - z, d = Math.hypot(dx, dz), near = Math.max(0, 1 - d / from.reach);
      glide(water.gain.gain, near * near * (from.lapping ? 0.13 : 0.3), 0.6);
      glide(water.pan.pan, d < 1 ? 0 : Math.max(-0.8, Math.min(0.8, ((dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d) * 0.8)), 0.4);
      glide(water.tone.frequency, from.lapping ? 420 : 900, 0.8);
    },
    step(run: boolean, on: Footing): void {
      const { of, volume, rate } = STEPS[on];
      shot(of[turn++ % of.length]!, volume * (run ? 1.35 : 0.85), rate * (run ? 1.06 : 1), turn % 2 ? 0.08 : -0.08);
      // En courant, l'habit s'entend aussi.
      if (run && turn % 2) shot((['p-cloth1', 'p-cloth2', 'p-cloth3'] as const)[turn % 3]!, 0.12);
    },
    /** Des oiseaux qui partent d'un coup : un froissement d'ailes. */
    wings(): void {
      if (!ctx) return;
      for (let i = 0; i < 26; i++) setTimeout(() => ctx && hiss(0.09 * (1 - i / 34), 0.05, 1400 + Math.random() * 900, 0.9), i * (34 + i * 2.2) + Math.random() * 20);
      shot('p-leaves', 0.35, 1.15);
    },
    candle(): void {
      if (!ctx || ctx.currentTime - last < 0.07) return;
      last = ctx.currentTime;
      const n = NOTES[Math.floor(Math.random() * NOTES.length)]!;
      tone(n, 0.05, 1.3);
      tone(n * 2.01, 0.018, 0.8);
      hiss(0.05, 0.2, 2600);
    },
    /** La lanterne s'allume toute seule quand le jour baisse. */
    lamp(): void { shot('p-light', 0.5); },
    flame(): void { if (!ctx) return; [261.6, 392, 523.3, 783.9].forEach((n, i) => tone(n, 0.1, 2.4, 'triangle', 0.02, i * 0.09)); hiss(0.2, 0.8, 900, 0.6); },
    gate(): void { if (!ctx) return; tone(58, 0.35, 1.8, 'sawtooth', 0.05); hiss(0.28, 1.4, 320, 0.8); shot('p-creak', 0.6, 0.6); this.bell(); },
    bell(force = 1): void { if (!ctx) return; for (const [n, p, d] of [[98, 0.16, 7], [196.6, 0.09, 5], [235, 0.07, 4], [294, 0.05, 3], [392, 0.03, 2.4]] as const) tone(n, p * force, d, 'sine', 0.004); },
    clash(): void { if (!ctx) return; hiss(0.55, 0.5, 1800, 0.7); tone(110, 0.4, 0.9, 'sawtooth'); tone(116, 0.3, 0.9, 'square'); },
  };
}
