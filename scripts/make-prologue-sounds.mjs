// Fabrique les sons du prologue : l'air de la petite, la guitare, les grillons, le toit arraché. Aucun fichier externe, aucune licence.
// Usage : node scripts/make-prologue-sounds.mjs [noms…]   (ffmpeg doit être installé)
import { mkdirSync } from 'node:fs';
import { add, attack, bell, buffer, crunch, decay, drawFrom, hz, noise, OUT, random, RATE, redraw, reverb, save, sound, strike, string, TAU, thump, voice, whoosh } from './synth.mjs';

mkdirSync(OUT, { recursive: true });
const wanted = process.argv.slice(2);
/** Chaque son part du même tirage : on peut en refaire un seul sans changer les autres. */
const make = (name, draw) => {
  if (wanted.length > 0 && !wanted.includes(name)) return;
  redraw([...name].reduce((sum, c) => (Math.imul(sum, 31) + c.charCodeAt(0)) >>> 0, 7));
  draw(`p-${name}`);
};

// --- L'air de la petite ---
// Il commence par fa mi fa ré, les quatre notes du Dies irae que chante déjà la musique du Veilleur, mais en majeur et à trois temps :
// la même phrase, avant et après.
const TUNE = [[65, 2], [64, 1], [65, 2], [62, 1], [60, 1], [62, 1], [65, 1], [69, 3], [67, 2], [69, 1], [70, 1], [69, 1], [67, 1], [65, 2], [64, 1], [65, 3]];

/**
 * Une voix qui fredonne, bouche fermée : un son rond, presque sans aigus, qui glisse d'une note à l'autre.
 * `size` : longueur de la gorge, 1 pour un adulte. `events` : [hauteur, durée en s, force].
 */
function hum(out, at, events, { size = 1, volume = 0.7, vibrato = 0.004, breath = 0.03, glide = 0.055, shake = 0 } = {}) {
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
const sung = (notes, beat, shift = 0) => notes.map(([midi, beats]) => [midi + shift, beats * beat]);

/** Corde de guitare pincée : une boucle de bruit qui s'adoucit à chaque tour. */
function pluck(out, at, midi, volume, { ring = 0.9965, soft = 0.45, seconds = 3.2 } = {}) {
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
function cycle(name, seconds, draw, { peak = 0.7, mix = 0.3, time = 1.8, quality = 3 } = {}) {
  const length = Math.round(seconds * RATE) / RATE;
  const out = buffer(length * 2 + 0.01);
  const drawn = drawFrom();
  for (const pass of [0, 1]) {
    redraw(drawn);
    draw(out, pass * length);
  }
  const start = Math.round(length * RATE);
  save(name, reverb(out, { mix, time }).map(c => c.slice(start, start + Math.round(length * RATE))), { peak, fade: 0, quality });
}
/** Bruit continu, dont la couleur bouge lentement et retombe sur ses pieds : `f(p)` rend [fréquence, volume]. */
function wash(out, at, seconds, f, q = 0.8) {
  const grains = Math.ceil(seconds / 0.5);
  // Des vagues qui se chevauchent : la fin de la boucle rejoint son début sans couture.
  for (let i = 0; i < grains; i++) {
    const [freq, volume] = f((i + 0.5) / grains);
    whoosh(out, at + i * 0.5, 1, freq * (0.9 + random() * 0.2), freq * (0.9 + random() * 0.2), volume, q, p => Math.sin(Math.PI * p) ** 2);
  }
}

// Fredonné le matin : elle s'éloigne en sautillant. À l'aube, son frère le reprend, plus bas, et sa voix lâche.
make('humGirl', name => {
  const out = buffer(9.2);
  hum(out, 0.05, sung(TUNE, 0.335), { size: 0.74, volume: 0.8, vibrato: 0.003, breath: 0.035 });
  save(name, reverb(out, { mix: 0.16, time: 0.9 }), { peak: 0.62, fade: 0.2 });
});
make('humBrother', name => {
  const beat = 0.62;
  const out = buffer(13);
  // Les sept premières notes, puis la plus haute casse : elle tremble, monte d'un souffle, et s'éteint.
  let at = 0.1;
  at += hum(out, at, sung(TUNE.slice(0, 7), beat, -12), { size: 1.12, volume: 0.8, vibrato: 0.002, breath: 0.05, glide: 0.08 });
  at += hum(out, at, [[57, 0.5, 0.8], [56.4, 0.35, 0.5], [59.2, 0.12, 0.35], [55.2, 0.5, 0.28]], { size: 1.12, volume: 0.72, vibrato: 0.012, breath: 0.16, glide: 0.04, shake: 1 });
  // Il reprend son souffle, deux fois, et ne reprend pas l'air.
  for (const [t, v, s] of [[at + 0.25, 0.55, 0.55], [at + 1.0, 0.4, 0.42], [at + 1.28, 0.32, 0.3]]) whoosh(out, t, s, 700, 1500, v * 0.16, 0.9, p => p ** 0.7 * (1 - p) ** 0.6);
  hum(out, at + 1.75, [[53, 0.55, 0.34], [52, 0.4, 0.16]], { size: 1.12, volume: 0.55, vibrato: 0.01, breath: 0.2, shake: 1 });
  save(name, reverb(out, { mix: 0.12, time: 0.8 }), { peak: 0.6, fade: 0.3 });
});

// Guitare du matin : l'air de la petite, sur des arpèges à trois temps.
const DAY = 0.56;
const HARMONY = [[53, 57, 60], [50, 53, 57], [48, 52, 58], [53, 57, 60], [48, 52, 58], [46, 53, 58], [48, 52, 58], [53, 57, 60]];
make('day', name => cycle(name, 16 * 3 * DAY, (o, at) => {
  for (let round = 0; round < 2; round++) {
    const from = at + round * 8 * 3 * DAY;
    HARMONY.forEach(([root, third, fifth], bar) => {
      const t = from + bar * 3 * DAY;
      pluck(o, t, root - 12 < 40 ? root : root - 12, 0.62, { soft: 0.3, seconds: 2.2 });
      [third, fifth, third, fifth, third].forEach((m, i) => pluck(o, t + (i + 1) * DAY * 0.5 + (random() - 0.5) * 0.012, m, 0.26 + 0.06 * random(), { soft: 0.38, seconds: 1.6 }));
    });
    let beat = 0;
    // Au second tour, l'air se cache : quelques notes seulement.
    TUNE.forEach(([m, beats], i) => {
      if (round === 0 || i % 3 === 0) pluck(o, from + beat * DAY + 0.008, m, round === 0 ? 0.62 : 0.42, { soft: 0.6, seconds: 2.6 });
      beat += beats;
    });
  }
}, { mix: 0.24, time: 1.5, peak: 0.62 }));

// Le soir : la même guitare, rare et plus basse, avec une corde frottée.
make('evening', name => cycle(name, 8 * 3 * 0.8, (o, at) => {
  const bars = [[41, 48, 57], [38, 45, 53], [36, 43, 52], [41, 48, 57], [34, 46, 53], [38, 45, 53], [36, 43, 52], [41, 48, 53]];
  bars.forEach(([root, a, b], bar) => {
    const t = at + bar * 3 * 0.8;
    pluck(o, t, root, 0.55, { soft: 0.22, seconds: 3 });
    pluck(o, t + 0.8, a, 0.3, { soft: 0.3 });
    pluck(o, t + 1.6, b, 0.34, { soft: 0.34 });
    string(o, t, 2.7, root + 12, 0.1, { rise: 0.9, fall: 0.9 });
  });
  [[0, 65], [2, 64], [3, 65], [5, 62]].forEach(([beat, m]) => pluck(o, at + (beat + 12) * 0.8, m, 0.4, { soft: 0.5 }));
}, { mix: 0.3, time: 1.8, peak: 0.5 }));

// L'aube : les quatre notes, lentes, devenues mineures.
make('dawn', name => {
  const beat = 0.98, out = buffer(34);
  [[38, 0], [36, 6], [34, 12], [33, 18], [38, 24]].forEach(([m, b]) => {
    string(out, b * beat, 6.4 * beat, m, 0.34, { rise: 1.8, fall: 1.8 });
    string(out, b * beat, 6.4 * beat, m + 19, 0.13, { rise: 2.4, fall: 2 });
  });
  let b = 0.5;
  TUNE.forEach(([m, beats]) => { if (b < 30) pluck(out, b * beat, m === 64 && b > 3 ? 64 : m, 0.6, { soft: 0.42, ring: 0.9978, seconds: 5 }); b += beats * 1.25; });
  save(name, reverb(out, { mix: 0.42, time: 3.2 }), { peak: 0.6, fade: 2.5, quality: 3 });
});
// Le titre : ces quatre notes, à la cloche.
make('title', name => sound(name, 9, o => {
  [[65, 0], [64, 0.95], [65, 1.7], [62, 2.65]].forEach(([m, t]) => { bell(o, t, m, 0.5); bell(o, t, m - 12, 0.32); });
  thump(o, 2.65, 120, 26, 1.6, 1.2);
  bell(o, 2.65, 38, 0.9);
  [38, 45, 50, 53, 57].forEach((m, i) => voice(o, 2.55, 5, m, 0.36 - i * 0.03, { rise: 0.5, fall: 3.2, dark: 0.9 }));
}, { mix: 0.55, time: 4, peak: 0.82 }));

// --- Lieux ---
make('birds', name => cycle(name, 14, (o, at) => {
  wash(o, at, 14, p => [620 + 260 * Math.sin(TAU * p * 2), 0.05 + 0.03 * Math.sin(TAU * p * 3)]);
  const chirp = (t, f, turn, v) => { let phase = 0; add(o, t, 0.075, (s, p) => { phase += (TAU * f * (1 + turn * Math.sin(Math.PI * p * 1.4))) / RATE; return Math.sin(phase) * v * Math.sin(Math.PI * p) ** 1.4; }); };
  for (const [t, f, n, gap, v] of [[0.9, 3900, 5, 0.13, 0.11], [3.1, 2850, 3, 0.2, 0.07], [5.4, 4300, 7, 0.095, 0.08], [8.2, 3100, 4, 0.17, 0.1], [10.3, 3850, 5, 0.13, 0.05], [12.2, 2500, 2, 0.31, 0.08]])
    for (let i = 0; i < n; i++) chirp(at + t + i * gap, f * (1 + 0.07 * Math.sin(i * 2.1)), 0.16 - 0.3 * (i % 2), v);
}, { peak: 0.4, mix: 0.35, time: 1.2 }));
make('crickets', name => cycle(name, 8, (o, at) => {
  for (const [f, gap, v, shift] of [[4350, 0.8, 0.1, 0], [4710, 1, 0.075, 0.37], [3980, 1.6, 0.06, 0.61]])
    for (let t = shift; t < 8; t += gap)
      for (let k = 0; k < 3; k++) add(o, at + t + k * 0.062, 0.05, (s, p) => Math.sin(TAU * f * s) * v * Math.sin(Math.PI * p) ** 2 * (0.6 + 0.4 * Math.sin(TAU * 180 * s)));
  wash(o, at, 8, () => [260, 0.035]);
}, { peak: 0.26, mix: 0.3, time: 1 }));
make('hearth', name => cycle(name, 9, (o, at) => {
  wash(o, at, 9, p => [190 + 60 * Math.sin(TAU * p * 2), 0.22]);
  for (let i = 0; i < 34; i++) { const t = at + random() * 8.8, v = random() ** 3; crunch(o, t, 0.012 + random() * 0.03, 3200 + random() * 5200, 0.25 + 1.5 * v); }
}, { peak: 0.3, mix: 0.12, time: 0.6 }));
make('wind', name => cycle(name, 12, (o, at) => {
  wash(o, at, 12, p => [330 + 170 * Math.sin(TAU * p) + 60 * Math.sin(TAU * p * 3), 0.32 + 0.16 * Math.sin(TAU * p * 2)], 2.4);
  wash(o, at, 12, p => [900 + 300 * Math.sin(TAU * p * 2 + 1), 0.05], 3);
}, { peak: 0.4, mix: 0.3, time: 2 }));

// --- La cour ---
/** Deux bâtons de bois sec. */
const wood = (o, t, pitch, v) => { strike(o, t, [[620 * pitch, 1, 0.022], [1180 * pitch, 0.8, 0.016], [1930 * pitch, 0.5, 0.01], [2870 * pitch, 0.25, 0.007]], v); crunch(o, t, 0.02, 5200, v * 1.2); thump(o, t, 210 * pitch, 120, 0.05, v * 0.5); };
make('stick1', name => sound(name, 0.6, o => wood(o, 0, 1, 0.9), { mix: 0.12, time: 0.5, peak: 0.72 }));
make('stick2', name => sound(name, 0.6, o => { wood(o, 0, 1.14, 0.9); wood(o, 0.045, 1.05, 0.25); }, { mix: 0.12, time: 0.5, peak: 0.72 }));
make('stick3', name => sound(name, 0.6, o => wood(o, 0, 0.9, 0.9), { mix: 0.12, time: 0.5, peak: 0.72 }));
make('tap', name => sound(name, 0.5, o => { thump(o, 0, 180, 80, 0.12, 0.9); crunch(o, 0, 0.05, 1100, 0.8); }, { mix: 0.1, time: 0.4, peak: 0.5 }));
make('whip', name => sound(name, 0.4, o => whoosh(o, 0, 0.22, 700, 2300, 0.7, 1.5), { mix: 0.08, time: 0.4, peak: 0.34 }));
make('stepGrass', name => sound(name, 0.3, o => { crunch(o, 0, 0.09, 2400, 0.7); thump(o, 0, 95, 55, 0.07, 0.6); }, { mix: 0.05, time: 0.3, peak: 0.2 }));

// --- La maison ---
make('shutter', name => sound(name, 1.5, o => {
  let phase = 0;
  add(o, 0, 0.62, (t, p) => { phase += (TAU * (240 + 150 * p + 40 * Math.sin(t * 46))) / RATE; return Math.sin(phase + 1.4 * Math.sin(phase * 0.51)) * 0.14 * Math.sin(Math.PI * p) * (0.4 + 0.6 * Math.abs(Math.sin(t * 60))); });
  for (const [t, v] of [[0.66, 1], [0.74, 0.35], [1.02, 0.6]]) { thump(o, t, 170, 75, 0.11, v); strike(o, t, [[430, 0.7, 0.03], [890, 0.5, 0.02]], v * 0.6); crunch(o, t, 0.03, 3000, v * 0.6); }
}, { mix: 0.18, time: 0.7, peak: 0.6 }));
make('light', name => sound(name, 1.1, o => { crunch(o, 0, 0.1, 7000, 0.7); whoosh(o, 0.07, 0.6, 500, 1500, 0.6, 0.9, p => p ** 0.4 * (1 - p) ** 1.8); }, { mix: 0.12, time: 0.6, peak: 0.36 }));

// --- La nuit ---
make('step', name => sound(name, 2.6, o => {
  thump(o, 0, 74, 22, 1.1, 1.4);
  thump(o, 0.02, 140, 38, 0.3, 0.6);
  crunch(o, 0.01, 0.22, 500, 0.8);
  for (let i = 0; i < 9; i++) crunch(o, 0.12 + random() * 0.8, 0.03, 1800 + random() * 2400, 0.16 * random());
  strike(o, 0.05, [[112, 0.3, 0.3], [167, 0.2, 0.2]], 0.5);
}, { mix: 0.3, time: 1.6, peak: 0.9 }));
make('creak', name => sound(name, 1.8, o => {
  let phase = 0;
  add(o, 0, 1.5, (t, p) => { phase += (TAU * (88 + 60 * p * p + 14 * Math.sin(t * 21))) / RATE; const s = Math.sin(phase); return Math.sign(s) * Math.abs(s) ** 0.3 * 0.1 * Math.sin(Math.PI * p) * (0.35 + 0.65 * Math.abs(Math.sin(t * 34 + 3 * p))); });
}, { mix: 0.3, time: 1.2, peak: 0.42 }));
make('roof', name => sound(name, 5.2, o => {
  let phase = 0;
  add(o, 0, 1.1, (t, p) => { phase += (TAU * (70 + 190 * p * p + 20 * Math.sin(t * 40))) / RATE; const s = Math.sin(phase); return Math.sign(s) * Math.abs(s) ** 0.35 * 0.34 * p ** 0.8 * Math.min(1, (1 - p) * 12); });
  for (let i = 0; i < 46; i++) {
    const t = 0.25 + random() ** 0.7 * 2.7, v = 0.35 + 0.9 * random();
    strike(o, t, [[300 + random() * 500, 0.8, 0.02], [900 + random() * 900, 0.6, 0.012], [1900 + random() * 1300, 0.35, 0.008]], v * 0.7);
    crunch(o, t, 0.03 + random() * 0.09, 1800 + random() * 4200, v);
  }
  for (const [t, v] of [[1.08, 1.4], [1.62, 0.9], [2.4, 1.1], [3.1, 0.7]]) { thump(o, t, 150, 26, 0.9, v); crunch(o, t, 0.4, 900, v); }
  whoosh(o, 0.9, 3.4, 260, 90, 1.5, 0.8, p => p ** 0.25 * (1 - p) ** 1.2);
  for (let i = 0; i < 30; i++) crunch(o, 2.6 + random() * 2, 0.02, 2600 + random() * 3000, 0.25 * random());
}, { mix: 0.32, time: 2, peak: 0.97 }));
make('break', name => sound(name, 3.2, o => {
  strike(o, 0, [[1240, 1, 0.09], [2110, 1, 0.13], [3370, 0.9, 0.16], [5120, 0.7, 0.1], [7480, 0.4, 0.06]], 0.8);
  crunch(o, 0, 0.07, 9000, 1.6);
  thump(o, 0, 260, 60, 0.4, 1);
  // Le bout de lame tournoie, puis tombe.
  for (let i = 0; i < 6; i++) whoosh(o, 0.18 + i * 0.13, 0.12, 1500 + i * 60, 2500, 0.26 * (1 - i / 9), 3);
  for (const [t, v] of [[1.15, 0.7], [1.38, 0.4], [1.52, 0.22], [1.6, 0.12]]) strike(o, t, [[2650, 0.8, 0.12], [4180, 0.7, 0.1], [6300, 0.4, 0.05]], v * 0.5);
}, { mix: 0.34, time: 2.2, peak: 0.95 }));
make('grab', name => sound(name, 1.6, o => { whoosh(o, 0, 0.5, 120, 420, 1.2, 1); thump(o, 0.36, 110, 34, 0.5, 1.2); crunch(o, 0.36, 0.14, 700, 0.8); whoosh(o, 0.42, 0.8, 900, 260, 0.35, 0.8, p => (1 - p) ** 1.6); }, { mix: 0.24, time: 1.4, peak: 0.84 }));
make('fall', name => sound(name, 3.4, o => { thump(o, 0, 90, 20, 1.8, 1.5); thump(o, 0, 170, 34, 0.5, 0.9); crunch(o, 0, 0.3, 420, 1.1); }, { mix: 0.45, time: 3, peak: 0.95 }));
// Le son se coupe : tout est aspiré, puis il ne reste qu'un cœur.
make('hush', name => sound(name, 1.2, o => { whoosh(o, 0, 0.8, 3000, 120, 1, 1, p => p ** 2.2 * Math.min(1, (1 - p) * 30)); thump(o, 0.8, 60, 30, 0.35, 0.9); }, { mix: 0.05, time: 0.4, peak: 0.6 }));
make('heart', name => cycle(name, 1.35, (o, at) => { thump(o, at + 0.02, 66, 36, 0.2, 1); thump(o, at + 0.3, 58, 32, 0.24, 0.7); }, { mix: 0.05, time: 0.3, peak: 0.62 }));
// Sa voix : un souffle grave, sous les mots.
make('whisper', name => sound(name, 3.4, o => {
  for (const [c, q, v] of [[420, 5, 0.8], [980, 7, 0.5], [2350, 8, 0.26]]) for (let i = 0; i < 9; i++) whoosh(o, i * 0.3 + random() * 0.05, 0.42, c * (0.85 + random() * 0.3), c * (0.85 + random() * 0.3), v * (1 - i / 12), q, p => Math.sin(Math.PI * p) ** 1.2);
  voice(o, 0, 3, 38, 0.34, { rise: 0.6, fall: 1.6, dark: 0.6 });
  voice(o, 0, 3, 33, 0.3, { rise: 0.8, fall: 1.6, dark: 0.55 });
}, { mix: 0.5, time: 3.4, peak: 0.5 }));
// Ses doigts glissent : une corde qui se tend.
make('slip', name => sound(name, 5, o => {
  let y = 0, turn = 0;
  add(o, 0, 4.6, (t, p) => { turn += (hz(50 + 12 * p * p) * (1 + 0.006 * Math.sin(TAU * 7 * t))) / RATE; y += 0.16 * ((turn % 1) * 2 - 1 - y); return y * 0.5 * p ** 0.7 * Math.min(1, (1 - p) * 40); });
  for (let i = 0; i < 9; i++) thump(o, i * 0.5 - i * i * 0.004, 70, 38, 0.18, 0.5 + i * 0.07);
}, { mix: 0.3, time: 1.6, peak: 0.66 }));

// --- Les petits sons : ceux qu'on ne remarque que s'ils manquent ---
/** Un pas : le talon, puis la semelle. */
const footfall = (o, heel, sole, grit, v) => { thump(o, 0, heel, heel * 0.55, 0.07, v); crunch(o, 0.004, 0.03, sole, v * 0.7); crunch(o, 0.055, 0.05, sole * 1.4, v * grit); };
for (const [i, k] of [[1, 1], [2, 0.88], [3, 1.12]]) {
  make(`stone${i}`, name => sound(name, 0.5, o => footfall(o, 118 * k, 2100 * k, 0.32, 0.9), { mix: 0.2, time: 0.7, peak: 0.24 }));
  make(`earth${i}`, name => sound(name, 0.4, o => { footfall(o, 88 * k, 900 * k, 0.5, 0.8); for (let n = 0; n < 4; n++) crunch(o, 0.03 + random() * 0.08, 0.014, 2600 + random() * 1800, 0.22 * random()); }, { mix: 0.06, time: 0.3, peak: 0.22 }));
  make(`cloth${i}`, name => sound(name, 0.6, o => { whoosh(o, 0, 0.3 + 0.08 * i, 1900 * k, 900 * k, 0.5, 0.7); whoosh(o, 0.07, 0.22, 3600 * k, 2400 * k, 0.24, 0.8); }, { mix: 0.06, time: 0.3, peak: 0.2 }));
}
make('chair', name => sound(name, 0.9, o => {
  let phase = 0;
  add(o, 0, 0.34, (t, p) => { phase += (TAU * (190 + 70 * Math.sin(t * 19))) / RATE; const s = Math.sin(phase); return Math.sign(s) * Math.abs(s) ** 0.4 * 0.12 * Math.sin(Math.PI * p) * (0.5 + 0.5 * Math.abs(Math.sin(t * 90))); });
  thump(o, 0.36, 150, 80, 0.09, 0.7);
  crunch(o, 0.36, 0.03, 1500, 0.4);
}, { mix: 0.16, time: 0.6, peak: 0.26 }));
// Une cuillère contre un bol, un gobelet qu'on repose.
make('table', name => cycle(name, 11, (o, at) => {
  const clink = (t, f, v) => strike(o, at + t, [[f, 0.7, 0.07], [f * 2.31, 0.5, 0.04], [f * 3.9, 0.25, 0.02]], v);
  for (const [t, f, v] of [[1.2, 1480, 0.5], [1.52, 1390, 0.3], [3.9, 1610, 0.4], [6.3, 1450, 0.5], [6.6, 1520, 0.25], [6.86, 1400, 0.3], [9.4, 1570, 0.35]]) clink(t, f, v);
  for (const t of [2.7, 7.9]) { thump(o, at + t, 210, 120, 0.06, 0.6); crunch(o, at + t, 0.02, 1700, 0.35); }
}, { peak: 0.2, mix: 0.16, time: 0.5 }));
/** Un souffle, inspiré puis relâché. */
const breath = (o, t, inS, outS, high, v) => { whoosh(o, t, inS, high * 0.8, high * 1.25, v * 0.6, 0.9, p => p ** 0.8 * (1 - p) ** 0.5); whoosh(o, t + inS + 0.05, outS, high, high * 0.55, v, 0.8, p => p ** 0.3 * (1 - p) ** 1.3); };
make('sigh', name => sound(name, 1.9, o => breath(o, 0, 0.5, 1.1, 1100, 0.8), { mix: 0.08, time: 0.4, peak: 0.2 }));
make('gasp', name => sound(name, 0.9, o => { whoosh(o, 0, 0.32, 900, 2300, 0.9, 0.9, p => p ** 0.6 * (1 - p) ** 0.35); whoosh(o, 0.42, 0.3, 1300, 800, 0.3, 0.8, p => (1 - p) ** 1.5); }, { mix: 0.1, time: 0.5, peak: 0.3 }));
make('panting', name => cycle(name, 2.6, (o, at) => { breath(o, at, 0.42, 0.62, 1250, 0.8); breath(o, at + 1.3, 0.4, 0.66, 1180, 0.72); }, { peak: 0.2, mix: 0.08, time: 0.3 }));
// Il tire l'épée ; plus tard, il ramasse le bâton.
make('draw', name => sound(name, 1.4, o => { whoosh(o, 0, 0.4, 1400, 4600, 0.7, 7, p => p ** 1.2 * (1 - p) ** 0.3); strike(o, 0.3, [[2140, 0.6, 0.3], [3310, 0.7, 0.36], [5230, 0.35, 0.2]], 0.35); }, { mix: 0.3, time: 1.4, peak: 0.4 }));
make('pick', name => sound(name, 0.7, o => { crunch(o, 0, 0.09, 1500, 0.6); wood(o, 0.16, 0.86, 0.35); whoosh(o, 0.2, 0.3, 1500, 900, 0.2, 0.7); }, { mix: 0.1, time: 0.4, peak: 0.3 }));
// Les bougies de sa couronne, quand il bouge.
make('crown', name => sound(name, 1.6, o => { for (let i = 0; i < 7; i++) strike(o, random() * 0.7, [[2600 + random() * 2400, 0.4, 0.14], [5200 + random() * 2500, 0.25, 0.08]], 0.12 + 0.12 * random()); }, { mix: 0.45, time: 2, peak: 0.16 }));
// Les combats : une armure qui bouge, un effort, un coup reçu, la grande robe, une lame qui râpe la pierre, une goutte de cire.
for (const [i, k] of [[1, 1], [2, 0.9]]) {
  make(`mail${i}`, name => sound(name, 0.8, o => { for (let n = 0; n < 9; n++) strike(o, random() ** 1.4 * 0.32, [[(1500 + random() * 1700) * k, 0.5, 0.05], [(3600 + random() * 2600) * k, 0.35, 0.035]], 0.1 + 0.16 * random()); thump(o, 0.02, 170 * k, 110 * k, 0.05, 0.3); whoosh(o, 0, 0.3, 1500, 800, 0.2, 0.7); }, { mix: 0.18, time: 0.7, peak: 0.24 }));
  make(`heave${i}`, name => sound(name, 0.5, o => { whoosh(o, 0, 0.26, 1150 * k, 620 * k, 1, 0.8, p => p ** 0.18 * (1 - p) ** 1.5); whoosh(o, 0, 0.2, 2700 * k, 1500 * k, 0.3, 1.1, p => p ** 0.15 * (1 - p) ** 2); }, { mix: 0.1, time: 0.4, peak: 0.24 }));
}
make('wince', name => sound(name, 0.8, o => { whoosh(o, 0, 0.1, 1500, 900, 0.9, 0.8, p => p ** 0.2 * (1 - p)); whoosh(o, 0.17, 0.4, 1300, 560, 0.55, 0.8, p => p ** 0.4 * (1 - p) ** 1.4); }, { mix: 0.1, time: 0.4, peak: 0.26 }));
make('robe', name => sound(name, 1.5, o => { whoosh(o, 0, 0.95, 420, 900, 1, 0.6, p => Math.sin(Math.PI * p) ** 1.3); whoosh(o, 0.12, 0.8, 1700, 1100, 0.3, 0.7); for (let i = 0; i < 6; i++) crunch(o, 0.15 + random() * 0.8, 0.03, 1100, 0.09 * random()); }, { mix: 0.3, time: 1.4, peak: 0.3 }));
make('scrape', name => sound(name, 1.2, o => {
  let phase = 0;
  add(o, 0, 0.5, (t, p) => { phase += (TAU * (1900 + 500 * Math.sin(t * 31) + 300 * noise())) / RATE; return Math.sin(phase) * 0.16 * Math.sin(Math.PI * p) * (0.5 + 0.5 * Math.abs(Math.sin(t * 140))); });
  whoosh(o, 0, 0.5, 3200, 2300, 0.45, 2);
  thump(o, 0, 95, 55, 0.12, 0.6);
}, { mix: 0.34, time: 1.4, peak: 0.28 }));
make('wax', name => sound(name, 0.5, o => { thump(o, 0, 420, 250, 0.03, 0.5); crunch(o, 0.002, 0.012, 1600, 0.3); }, { mix: 0.4, time: 1.2, peak: 0.14 }));
make('ember', name => sound(name, 1.1, o => { for (let i = 0; i < 12; i++) crunch(o, random() ** 1.6 * 0.8, 0.012 + random() * 0.03, 3000 + random() * 5000, 0.3 + random()); }, { mix: 0.1, time: 0.5, peak: 0.26 }));
make('leaves', name => sound(name, 2.4, o => { for (let i = 0; i < 26; i++) crunch(o, Math.sin(Math.PI * i / 26) * random() * 1.9, 0.02 + random() * 0.05, 3500 + random() * 3500, 0.16 * random()); whoosh(o, 0, 2.1, 1700, 2600, 0.2, 0.8); }, { mix: 0.1, time: 0.5, peak: 0.16 }));
