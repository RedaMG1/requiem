// Les briques des sons du jeu : lames, cloches, souffles, voix, cordes, réverbération. Aucun fichier externe, aucune licence.
import { spawnSync } from 'node:child_process';

export const RATE = 44100;
export const OUT = 'public/audio';
export const TAU = Math.PI * 2;

let seed = 1791;
/** Lit ou remet le tirage : le même nombre redonne le même son. */
export const drawFrom = () => seed;
export const redraw = value => {
  seed = value;
};
export const random = () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const noise = () => random() * 2 - 1;
export const buffer = seconds => new Float32Array(Math.ceil(seconds * RATE));
export const hz = midi => 440 * 2 ** ((midi - 69) / 12);

// --- Briques ---

/** Écrit dans `out` à partir de `at` : f(temps, progression 0..1). */
export function add(out, at, seconds, f) {
  const start = Math.floor(at * RATE);
  const count = Math.floor(seconds * RATE);
  for (let i = 0; i < count && start + i < out.length; i++) if (start + i >= 0) out[start + i] += f(i / RATE, i / count);
}
export const decay = (t, time) => Math.exp(-t / time);
export const attack = (t, time) => Math.min(1, t / time);

/** Partiels désaccordés : lames, cloches, heaumes. */
export function strike(out, at, partials, volume, brightness = 1) {
  for (const [f, level, time] of partials) {
    const phase = random() * TAU;
    add(out, at, time * 5, t => Math.sin(TAU * f * t + phase) * level * volume * decay(t, time * brightness) * attack(t, 0.0008));
  }
}
/** Bruit filtré par un passe-bande dont la fréquence bouge. */
export function whoosh(out, at, seconds, from, to, volume, q = 1.6, shape = p => Math.sin(Math.PI * p) ** 1.6) {
  let low = 0, band = 0;
  add(out, at, seconds, (_, p) => {
    const f = 2 * Math.sin(Math.PI * Math.min(0.22, (from * (to / from) ** p) / RATE));
    low += f * band;
    band += f * (noise() - low - band / q);
    return band * volume * shape(p);
  });
}
export function thump(out, at, from, to, seconds, volume) {
  let phase = 0;
  add(out, at, seconds, (t, p) => {
    phase += (TAU * (to + (from - to) * decay(t, seconds * 0.16))) / RATE;
    return Math.sin(phase) * volume * (1 - p) ** 1.8 * attack(t, 0.002);
  });
}
export function crunch(out, at, seconds, cutoff, volume) {
  let y = 0;
  const a = 1 - Math.exp((-TAU * cutoff) / RATE);
  add(out, at, seconds, (t, p) => (y += a * (noise() - y)) * volume * decay(t, seconds * 0.25) * (1 - p));
}

/** Voix de chœur sur « ah » : harmoniques pesées par des formants, vibrato, trois chanteurs. */
const FORMANTS = [[720, 110, 1], [1150, 130, 0.5], [2700, 220, 0.16]];
export function voice(out, at, seconds, midi, volume, { rise = 0.7, fall = 0.9, dark = 1 } = {}) {
  const f0 = hz(midi);
  const harmonics = [];
  for (let n = 1; n * f0 < 5200 && n <= 22; n++) {
    const f = n * f0;
    const shape = FORMANTS.reduce((s, [c, w, g]) => s + g * Math.exp(-(((f - c * dark) / (w * 2.2)) ** 2)), 0.05);
    harmonics.push([n, (shape / n ** 0.55)]);
  }
  for (const detune of [-0.0032, 0, 0.0036]) {
    const wobble = 4.6 + random() * 0.8, offset = random() * TAU, phases = harmonics.map(() => random() * TAU);
    let turn = 0;
    add(out, at, seconds, t => {
      turn += (TAU * f0 * (1 + detune + 0.0042 * Math.sin(TAU * wobble * t + offset) * attack(t, 1))) / RATE;
      let s = 0;
      for (let k = 0; k < harmonics.length; k++) s += Math.sin(turn * harmonics[k][0] + phases[k]) * harmonics[k][1];
      return s * volume * 0.33 * Math.min(1, t / rise) * Math.min(1, (seconds - t) / fall);
    });
  }
}
/** Cordes graves frottées. */
export function string(out, at, seconds, midi, volume, { rise = 0.08, fall = 0.25 } = {}) {
  const f = hz(midi);
  let y = 0;
  const phases = [0, 1, 2].map(() => random());
  add(out, at, seconds, t => {
    let s = 0;
    [-0.003, 0, 0.0034].forEach((d, i) => { const p = (f * (1 + d) * t + phases[i]) % 1; s += p * 2 - 1; });
    y += 0.09 * (s / 3 - y);
    return y * volume * Math.min(1, t / rise) * Math.min(1, (seconds - t) / fall);
  });
}
const BELL = [[0.5, 0.5, 2.6], [1, 1, 2.1], [1.19, 0.55, 1.5], [1.56, 0.35, 1.1], [2, 0.5, 1], [2.51, 0.28, 0.6], [3.01, 0.2, 0.4], [4.1, 0.12, 0.25]];
export const bell = (out, at, midi, volume) => strike(out, at, BELL.map(([r, l, t]) => [hz(midi) * r, l, t]), volume);

/** Réverbération de nef : huit lignes à retard croisées, aigus absorbés. */
export function reverb(dry, { mix = 0.3, time = 2.6, dampen = 0.35 } = {}) {
  const sizes = [1557, 1861, 2053, 2371, 2689, 3011, 3389, 3761];
  const lines = sizes.map(n => new Float32Array(n));
  const heads = sizes.map(() => 0);
  const lows = sizes.map(() => 0);
  const gains = sizes.map(n => 10 ** ((-3 * n) / RATE / time));
  const left = new Float32Array(dry.length), right = new Float32Array(dry.length);
  for (let i = 0; i < dry.length; i++) {
    let sum = 0;
    const taps = lines.map((line, k) => {
      const y = line[heads[k]];
      lows[k] += (1 - dampen) * (y - lows[k]);
      sum += lows[k];
      return lows[k];
    });
    let l = 0, r = 0;
    for (let k = 0; k < 8; k++) {
      lines[k][heads[k]] = dry[i] + (taps[k] - sum / 4) * gains[k];
      heads[k] = (heads[k] + 1) % sizes[k];
      if (k % 2) r += taps[k]; else l += taps[k];
    }
    left[i] = dry[i] * (1 - mix * 0.5) + l * mix * 0.5;
    right[i] = dry[i] * (1 - mix * 0.5) + r * mix * 0.5;
  }
  return [left, right];
}

export function save(name, channels, { peak = 0.89, fade = 0.02, quality = 4 } = {}) {
  const length = channels[0].length;
  let max = 1e-9;
  for (const c of channels) for (const v of c) max = Math.max(max, Math.abs(v));
  const pcm = new Float32Array(length * channels.length);
  const tail = fade * RATE;
  for (let i = 0; i < length; i++) {
    const end = fade ? Math.min(1, (length - 1 - i) / tail) : 1;
    channels.forEach((c, k) => { pcm[i * channels.length + k] = (c[i] / max) * peak * end; });
  }
  const run = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'f32le', '-ar', RATE, '-ac', channels.length, '-i', 'pipe:0', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-c:a', 'libvorbis', '-q:a', quality, `${OUT}/${name}.ogg`], { input: Buffer.from(pcm.buffer) });
  if (run.status !== 0) throw new Error(`ffmpeg : ${run.stderr}`);
}
/** Son court : `draw` remplit un canal, puis passage dans la nef. */
export function sound(name, seconds, draw, { mix = 0.22, time = 1.6, peak = 0.8 } = {}) {
  const out = buffer(seconds);
  draw(out);
  save(name, reverb(out, { mix, time }), { peak });
}
