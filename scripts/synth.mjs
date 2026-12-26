// Les briques des sons du jeu : lames, cloches, souffles, voix, cordes, réverbération, et de vrais enregistrements libres de droits (`art/sounds/SOURCES.md`).
import { spawnSync } from 'node:child_process';

export const RATE = 44100;
/** Où vont les sons : le jeu, ou un autre dossier pour un essai qu'on écoute avant de choisir. */
export const OUT = process.env.SONS_DIR ?? 'public/audio';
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

// --- Les vrais enregistrements ---

const takes = new Map();
/** Un enregistrement de `art/sounds`, sur un seul canal. Son grondement sous 35 Hz est retiré : il ne s'entend pas et mange le volume. */
function take(file) {
  if (!takes.has(file)) {
    const run = spawnSync('ffmpeg', ['-loglevel', 'error', '-i', `art/sounds/${file}.mp3`, '-af', 'highpass=f=35', '-f', 'f32le', '-ar', RATE, '-ac', 1, 'pipe:1'], { maxBuffer: 1 << 28 });
    if (run.status !== 0) throw new Error(`${file} : ${run.stderr}`);
    takes.set(file, new Float32Array(run.stdout.buffer.slice(run.stdout.byteOffset, run.stdout.byteOffset + run.stdout.byteLength)));
  }
  return takes.get(file);
}
/** Ne garde que ce qui est entre deux hauteurs, en Hz : un son lointain ou étouffé perd ses aigus, un petit objet n'a pas de grave. */
function tame(x, [above, below]) {
  for (const [hz, high] of [[above, true], [below, false]]) {
    if (!hz || hz >= RATE / 2.2) continue;
    const w = (TAU * hz) / RATE, k = Math.cos(w), a = Math.sin(w) / Math.SQRT2, n = 1 + a;
    const b0 = (high ? 1 + k : 1 - k) / 2 / n, b1 = (high ? -(1 + k) : 1 - k) / n, a1 = (-2 * k) / n, a2 = (1 - a) / n;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) {
      const y = b0 * x[i] + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x[i]; y2 = y1; y1 = y;
      x[i] = y;
    }
  }
  return x;
}
/**
 * Pose un enregistrement dans `out`. `rate` : plus lent, donc plus grave et plus gros, sous 1. `from`, `seconds` : le passage gardé, compté dans l'enregistrement.
 * `cut` : [au-dessus de, au-dessous de] en Hz. `volume` : le sommet du passage, quel que soit l'enregistrement.
 */
export function lay(out, at, file, volume, { rate = 1, from = 0, seconds = Infinity, cut = [0, 0], rise = 0.002, fall = 0.03, shape } = {}) {
  const source = take(file), first = Math.floor(from * RATE);
  const kept = Math.min(source.length - first - 1, Math.floor(seconds * RATE));
  if (kept <= 0) throw new Error(`${file} : rien à partir de ${from} s`);
  const x = new Float32Array(Math.floor(kept / rate));
  for (let i = 0; i < x.length; i++) {
    const p = first + i * rate, k = Math.floor(p);
    x[i] = source[k] + ((source[k + 1] ?? 0) - source[k]) * (p - k);
  }
  tame(x, cut);
  let top = 1e-9;
  for (const v of x) top = Math.max(top, Math.abs(v));
  const long = x.length / RATE;
  add(out, at, long, (t, p) => (x[Math.min(x.length - 1, Math.round(t * RATE))] / top) * volume * (shape ? shape(p) : 1) * Math.min(1, t / rise) * Math.min(1, (long - t) / fall));
  return long;
}
/** Un enregistrement qui dure : des passages tirés au hasard, fondus les uns dans les autres, sans jamais s'arrêter. */
export function bed(out, at, seconds, file, volume, { piece = 4, rate = 1, ...options } = {}) {
  const count = Math.max(2, Math.round((seconds * 2) / piece)), long = (seconds / count) * 2, room = take(file).length / RATE - long * rate - 0.01;
  if (room < 0) throw new Error(`${file} : trop court pour des passages de ${long} s`);
  for (let i = 0; i < count; i++) lay(out, at + (i * long) / 2, file, volume, { ...options, rate, from: random() * room, seconds: long * rate, shape: p => Math.sin(Math.PI * p) });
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
export function string(out, at, seconds, midi, volume, { rise = 0.08, fall = 0.25, bright = 0.09 } = {}) {
  const f = hz(midi);
  let y = 0;
  const phases = [0, 1, 2].map(() => random());
  add(out, at, seconds, t => {
    let s = 0;
    [-0.003, 0, 0.0034].forEach((d, i) => { const p = (f * (1 + d) * t + phases[i]) % 1; s += p * 2 - 1; });
    y += bright * (s / 3 - y);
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

/** Transformée de Fourier sur place, taille puissance de deux. */
function fft(re, im, back) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2, turn = ((back ? 1 : -1) * TAU) / size;
    for (let k = 0; k < half; k++) {
      const c = Math.cos(turn * k), s = Math.sin(turn * k);
      for (let a = k; a < n; a += size) {
        const b = a + half, x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c;
        re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
      }
    }
  }
  if (back) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
/**
 * L'écho d'un vrai lieu : des milliers de retours serrés qui s'éteignent et s'assombrissent. Pour les bruits : la nef de `reverb` chante, et fait d'une chouette une flûte.
 * `wet` : la force de l'écho face au son direct, de 0 à 1.
 */
export function echo(dry, { wet = 0.2, time = 1.2, dark = 4200 } = {}) {
  const tail = Math.ceil(time * RATE), size = 2 ** Math.ceil(Math.log2(dry.length + tail));
  const re = new Float64Array(size), im = new Float64Array(size), drawn = drawFrom();
  re.set(dry);
  fft(re, im, false);
  const sides = [0, 1].map(side => {
    redraw(4099 + side);
    const hr = new Float64Array(size), hi = new Float64Array(size);
    let y = 0, energy = 0;
    for (let i = 0; i < tail; i++) {
      const t = i / RATE, p = i / tail, a = 1 - Math.exp((-TAU * dark * (1 - 0.8 * p)) / RATE);
      y += a * (noise() - y);
      hr[i] = t < 0.007 ? 0 : (y / Math.sqrt(a)) * Math.exp((-6.9 * t) / time) * Math.min(1, (t - 0.007) / 0.02);
      energy += hr[i] ** 2;
    }
    fft(hr, hi, false);
    const r = new Float64Array(size), j = new Float64Array(size), gain = wet / Math.sqrt(energy);
    for (let i = 0; i < size; i++) { r[i] = (re[i] * hr[i] - im[i] * hi[i]) * gain; j[i] = (re[i] * hi[i] + im[i] * hr[i]) * gain; }
    fft(r, j, true);
    return Float32Array.from(dry, (v, i) => v + r[i]);
  });
  redraw(drawn);
  return sides;
}

/** Force ressentie d'un son, en dB : son dixième de seconde le plus fort, pesé comme l'oreille, qui entend mal les graves (courbe A). */
function strength(channels) {
  const length = channels[0].length, size = 2 ** Math.ceil(Math.log2(length)), re = new Float64Array(size), im = new Float64Array(size);
  for (const c of channels) for (let i = 0; i < length; i++) re[i] += c[i] / channels.length;
  fft(re, im, false);
  for (let i = 0; i < size; i++) {
    const f2 = ((Math.min(i, size - i) * RATE) / size) ** 2;
    const weight = (1.2589 * 12194 ** 2 * f2 * f2) / ((f2 + 20.6 ** 2) * Math.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2));
    re[i] *= weight; im[i] *= weight;
  }
  fft(re, im, true);
  const span = Math.round(RATE / 10);
  let top = 1e-12;
  for (let at = 0; at < Math.max(1, length - span / 2); at += span >> 2) {
    let sum = 0;
    for (let i = at; i < Math.min(length, at + span); i++) sum += re[i] ** 2;
    top = Math.max(top, sum / span);
  }
  return 10 * Math.log10(top);
}
/** `peak` : le sommet du son. `loud` : plutôt sa force ressentie, en dB, pour que toutes les versions d'un même bruit s'entendent pareil ; `peak` reste alors un plafond. */
export function save(name, channels, { peak = 0.89, loud, fade = 0.02, quality = 4 } = {}) {
  const length = channels[0].length;
  let max = 1e-9;
  for (const c of channels) for (const v of c) max = Math.max(max, Math.abs(v));
  if (loud !== undefined) peak = Math.min(peak, max * 10 ** ((loud - strength(channels)) / 20));
  const pcm = new Float32Array(length * channels.length);
  const tail = fade * RATE;
  for (let i = 0; i < length; i++) {
    const end = fade ? Math.min(1, (length - 1 - i) / tail) : 1;
    channels.forEach((c, k) => { pcm[i * channels.length + k] = (c[i] / max) * peak * end; });
  }
  const run = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'f32le', '-ar', RATE, '-ac', channels.length, '-i', 'pipe:0', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-c:a', 'libvorbis', '-q:a', quality, `${OUT}/${name}.ogg`], { input: Buffer.from(pcm.buffer) });
  if (run.status !== 0) throw new Error(`ffmpeg : ${run.stderr}`);
}
/** Son court : `draw` remplit un canal, puis passage dans la nef, ou dans un vrai lieu si `wet` est donné. `spot` : un seul canal, pour un son que le jeu place à gauche ou à droite. */
export function sound(name, seconds, draw, { mix = 0.22, wet, time = 1.6, peak = 0.8, loud, spot = false } = {}) {
  const out = buffer(seconds);
  draw(out);
  const [left, right] = wet === undefined ? reverb(out, { mix, time }) : echo(out, { wet, time });
  save(name, spot ? [left.map((v, i) => (v + right[i]) / 2)] : [left, right], { peak, loud });
}

/** Une recette par nom. Chaque son part du même tirage : on peut en refaire un seul sans changer les autres. */
export const recipes = prefix => {
  const wanted = process.argv.slice(2);
  return (name, draw) => {
    if (wanted.length > 0 && !wanted.includes(name)) return;
    redraw([...name].reduce((sum, c) => (Math.imul(sum, 31) + c.charCodeAt(0)) >>> 0, 7));
    draw(`${prefix}${name}`);
  };
};

// --- Instruments et boucles ---

/**
 * Une voix qui fredonne, bouche fermée : un son rond, presque sans aigus, qui glisse d'une note à l'autre.
 * `size` : longueur de la gorge, 1 pour un adulte. `events` : [hauteur, durée en s, force].
 */
export function hum(out, at, events, { size = 1, volume = 0.7, vibrato = 0.004, breath = 0.03, glide = 0.055, shake = 0 } = {}) {
  let start = at;
  const notes = events.map(([midi, seconds, force = 1]) => { const note = { from: start, to: start + seconds, midi, force }; start += seconds; return note; });
  const total = start - at;
  const lines = [[250, 95, 1], [560, 120, 0.2], [980, 160, 0.13], [2250, 320, 0.045]].map(([c, w, g]) => [c / size, w / size, g]);
  const wander = Array.from({ length: 5 }, (_, i) => [0.7 + i * 1.13 + random(), random() * TAU]);
  let phase = 0, pitch = notes[0].midi, level = 0, low = 0, band = 0;
  add(out, at, total, t => {
    const now = at + t;
    const note = notes.find(n => now < n.to) ?? notes.at(-1);
    const since = now - note.from, left = note.to - now;
    const silent = note.force === 0;
    pitch += (note.midi - pitch) * (1 - Math.exp(-1 / (RATE * glide * 0.5)));
    const drift = wander.reduce((s, [f, p]) => s + Math.sin(TAU * f * t + p), 0) * 0.0011;
    const wave = vibrato * Math.sin(TAU * 5.3 * t) * attack(Math.max(0, since - 0.18), 0.3);
    const f0 = hz(pitch) * (1 + drift + wave + shake * noise() * 0.02);
    phase += (TAU * f0) / RATE;
    // Chaque note repart d'un petit coup de lèvres.
    const want = silent ? 0 : note.force * (0.35 + 0.65 * Math.min(1, since / 0.07)) * Math.min(1, left / 0.05 + 0.45);
    level += (want - level) * 0.0012;
    let s = 0;
    for (let n = 1; n <= 9; n++) {
      const f = n * f0;
      if (f > 4200) break;
      let shape = 0.012;
      for (const [c, w, g] of lines) shape += g * Math.exp(-(((f - c) / (w * 1.9)) ** 2));
      s += Math.sin(phase * n) * shape / n ** 0.35;
    }
    const filter = 0.09;
    low += filter * band;
    band += filter * (noise() - low - band * 0.6);
    return (s * 0.8 + band * breath * 6) * level * volume;
  });
  return total;
}
/** Corde de guitare pincée : une boucle de bruit qui s'adoucit à chaque tour. */
export function pluck(out, at, midi, volume, { ring = 0.9965, soft = 0.45, seconds = 3.2 } = {}) {
  const period = RATE / hz(midi);
  const size = Math.floor(period - 0.5);
  const tune = period - 0.5 - size;
  const line = new Float32Array(size + 2);
  let y = 0;
  for (let i = 0; i < size; i++) line[i] = y += soft * (noise() - y);
  // Pincée au quart de la corde : certaines harmoniques manquent, comme sous un doigt.
  const pinch = Math.floor(size * 0.23);
  const plucked = line.map((v, i) => v - line[(i + pinch) % size]);
  let head = 0, before = 0, body = 0, body2 = 0;
  add(out, at, seconds, (t, p) => {
    const a = plucked[head], b = plucked[(head + 1) % size];
    const now = a * (1 - tune) + b * tune;
    plucked[head] = (now + before) * 0.5 * ring;
    before = now;
    head = (head + 1) % size;
    // La caisse : un peu de grave rond autour de 100 et 200 Hz.
    body += 0.014 * (now - body);
    body2 += 0.05 * (now - body2);
    return (now * 0.7 + body * 1.9 + body2 * 0.8) * volume * Math.min(1, (1 - p) * 8);
  });
}
/** Une boucle rendue deux fois : on garde la seconde, qui contient déjà la fin de la première. */
export function cycle(name, seconds, draw, { peak = 0.7, loud, mix = 0.3, wet, time = 1.8, quality = 3 } = {}) {
  const length = Math.round(seconds * RATE) / RATE;
  const out = buffer(length * 2 + 0.01);
  const drawn = drawFrom();
  for (const pass of [0, 1]) {
    redraw(drawn);
    draw(out, pass * length);
  }
  const start = Math.round(length * RATE);
  save(name, (wet === undefined ? reverb(out, { mix, time }) : echo(out, { wet, time })).map(c => c.slice(start, start + Math.round(length * RATE))), { peak, loud, fade: 0, quality });
}
/** Bruit continu, dont la couleur bouge lentement et retombe sur ses pieds : `f(p)` rend [fréquence, volume]. */
export function wash(out, at, seconds, f, q = 0.8) {
  const grains = Math.ceil(seconds / 0.5);
  // Des vagues qui se chevauchent : la fin de la boucle rejoint son début sans couture.
  for (let i = 0; i < grains; i++) {
    const [freq, volume] = f((i + 0.5) / grains);
    whoosh(out, at + i * 0.5, 1, freq * (0.9 + random() * 0.2), freq * (0.9 + random() * 0.2), volume, q, p => Math.sin(Math.PI * p) ** 2);
  }
}

/** Piano feutré : des cordes doublées qui s'éteignent en deux temps, et un marteau qu'on entend à peine. */
export function piano(out, at, midi, volume, seconds = 4) {
  const f = hz(midi), long = 1.5 * 2 ** ((60 - midi) / 26);
  for (let n = 1; n <= 9 && n * f < 5200; n++) {
    const pitch = n * f * Math.sqrt(1 + 0.0005 * n * n), level = (n === 1 ? 0.8 : 1) * Math.exp(-0.62 * (n - 1)), time = long / (0.55 + 0.45 * n);
    for (const detune of [-0.0007, 0.0006]) {
      const phase = random() * TAU, turn = TAU * pitch * (1 + detune);
      add(out, at, Math.min(seconds, time * 6), (t, p) => Math.sin(turn * t + phase) * level * volume * 0.5 * (0.72 * decay(t, time * 0.45) + 0.28 * decay(t, time * 1.7)) * attack(t, 0.005) * Math.min(1, (1 - p) * 10));
    }
  }
  thump(out, at, 150, 90, 0.05, volume * 0.22);
  crunch(out, at, 0.022, 1100, volume * 0.14);
}
/** Une mélodie tenue par un seul souffle ou un seul archet : elle glisse d'une note à l'autre. `notes` : [hauteur, durée en s, force], hauteur nulle pour un silence. */
function line(out, at, notes, tone, { vibrato, glide, rise, breath }) {
  let start = 0;
  const spans = notes.map(([midi, seconds, force = 1]) => { const span = { from: start, to: start + seconds, midi, force: midi === null ? 0 : force }; start += seconds; return span; });
  let k = 0, pitch = spans.find(s => s.midi !== null).midi, level = 0, phase = 0, low = 0, band = 0;
  add(out, at, start + 0.4, t => {
    while (k < spans.length - 1 && t >= spans[k].to) k++;
    const { from, to, midi, force } = spans[k], since = t - from;
    if (midi !== null) pitch += (midi - pitch) * (level < 0.02 ? 1 : 1 - Math.exp(-1 / (RATE * glide)));
    const want = t > to ? 0 : force * (0.72 + 0.28 * Math.sin(Math.PI * Math.min(1, since / (to - from))));
    level += (want - level) * (1 - Math.exp(-1 / (RATE * (want > level ? rise : 0.09))));
    const f = hz(pitch) * (1 + vibrato * Math.sin(TAU * 5.1 * t) * Math.min(1, since / 0.7));
    phase += (TAU * f) / RATE;
    const cut = 2 * Math.sin((Math.PI * Math.min(5000, f * 2)) / RATE);
    low += cut * band;
    band += cut * (noise() - low - band * 0.7);
    return (tone(phase, f, level) + band * breath) * level;
  });
}
/** Viole : des harmoniques pesées par la caisse, plus claires quand l'archet appuie. */
export function viol(out, at, notes, volume, { vibrato = 0.0045 } = {}) {
  const body = f => 0.35 + Math.exp(-(((f - 300) / 130) ** 2)) + 0.8 * Math.exp(-(((f - 520) / 170) ** 2)) + 0.55 * Math.exp(-(((f - 1250) / 420) ** 2)) + 0.3 * Math.exp(-(((f - 2600) / 700) ** 2));
  line(out, at, notes, (phase, f, level) => {
    let s = 0;
    for (let n = 1; n <= 12 && n * f < 6000; n++) s += (Math.sin(phase * n) * body(n * f)) / n ** (1.5 - 0.45 * level);
    return s * volume * 0.5;
  }, { vibrato, glide: 0.028, rise: 0.11, breath: 0.012 * volume });
}
/** Flûte de bois : presque une onde pure, et beaucoup d'air. */
export function flute(out, at, notes, volume) {
  line(out, at, notes, (phase, _, level) => (Math.sin(phase) + 0.26 * level * Math.sin(2 * phase) + 0.1 * Math.sin(3 * phase)) * volume * 0.6, { vibrato: 0.005, glide: 0.018, rise: 0.07, breath: 0.09 * volume });
}
/** Clochette de verre, comme une boîte à musique. */
export const chime = (out, at, midi, volume) => strike(out, at, [[hz(midi), 0.8, 0.75], [hz(midi) * 2.76, 0.22, 0.22], [hz(midi) * 5.4, 0.1, 0.08]], volume);
/** Grand tambour de peau. */
export function drum(out, at, volume, size = 1) {
  thump(out, at, 122 / size, 50 / size, 0.46 * size, volume);
  thump(out, at, 205 / size, 96 / size, 0.09, volume * 0.45);
  crunch(out, at, 0.05, 1000 / size, volume * 0.5);
}
