// Fabrique tous les sons et la musique du jeu, par synthèse. Aucun fichier externe, aucune licence.
// Usage : node scripts/make-sounds.mjs   (ffmpeg doit être installé). Les autres ont leur recette : make-prologue-sounds.mjs, make-map-sounds.mjs, et make-themes.mjs pour la musique
import { spawnSync } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import { add, bell, buffer, crunch, drawFrom, OUT, random, RATE, redraw, reverb, save, sound, strike, string, TAU, thump, voice, whoosh } from './synth.mjs';

mkdirSync(OUT, { recursive: true });

// --- Défenses ---
sound('parry', 1.5, o => {
  strike(o, 0, [[1870, 0.8, 0.16], [2954, 1, 0.22], [4127, 0.8, 0.19], [5390, 0.55, 0.13], [7210, 0.35, 0.08], [9480, 0.2, 0.05]], 0.5);
  crunch(o, 0, 0.05, 9000, 1.1);
  thump(o, 0, 320, 120, 0.12, 0.5);
}, { mix: 0.34, time: 2.2, peak: 0.9 });
sound('dodge', 0.6, o => { whoosh(o, 0, 0.36, 500, 2600, 0.9, 1.2); whoosh(o, 0.05, 0.4, 250, 700, 0.5); }, { peak: 0.5 });
sound('jump', 0.7, o => { whoosh(o, 0, 0.42, 320, 1500, 0.8, 1.1); crunch(o, 0, 0.08, 900, 0.7); }, { peak: 0.5 });
sound('hit', 0.9, o => { thump(o, 0, 170, 42, 0.42, 1.1); crunch(o, 0, 0.16, 1800, 1.4); strike(o, 0.005, [[410, 0.3, 0.05], [655, 0.2, 0.04]], 0.6); }, { mix: 0.2, peak: 0.92 });
sound('down', 1.8, o => { thump(o, 0, 120, 34, 0.7, 1); crunch(o, 0, 0.3, 700, 1); crunch(o, 0.24, 0.25, 1400, 0.6); bell(o, 0.1, 38, 0.32); }, { mix: 0.42, time: 3, peak: 0.85 });
sound('snuff', 0.5, o => whoosh(o, 0, 0.3, 1800, 420, 0.8, 0.9, p => (1 - p) ** 2), { peak: 0.35 });

// --- Le Veilleur ---
sound('windupSlash', 1.1, o => {
  // Lame traînée sur la pierre.
  whoosh(o, 0, 0.75, 900, 3300, 0.8, 6, p => p ** 1.5 * (1 - p) ** 0.3);
  strike(o, 0.42, [[1240, 0.4, 0.2], [2230, 0.5, 0.25], [3380, 0.35, 0.2]], 0.35);
}, { mix: 0.3, peak: 0.55 });
sound('windupChain', 0.9, o => {
  // Trois tintements secs : le joueur sait qu'il y aura trois coups.
  [0, 0.15, 0.3].forEach((t, i) => strike(o, t, [[1650 + i * 170, 0.6, 0.07], [2870 + i * 260, 0.8, 0.09], [4460, 0.4, 0.05]], 0.5));
  whoosh(o, 0.1, 0.5, 400, 1300, 0.35, 2);
}, { mix: 0.28, peak: 0.55 });
sound('windupWave', 1.3, o => {
  add(o, 0, 0.95, (t, p) => (Math.sin(TAU * (38 + 26 * p) * t) + 0.5 * Math.sin(TAU * (57 + 39 * p) * t)) * 0.8 * p ** 1.4 * Math.min(1, (1 - p) * 12));
  whoosh(o, 0, 0.95, 90, 480, 1.1, 1.4, p => p ** 2);
}, { mix: 0.3, peak: 0.8 });
sound('windupFury', 1.2, o => {
  for (let i = 0; i < 5; i++) strike(o, i * 0.085, [[1510 + i * 120, 0.6, 0.06], [2790 + i * 190, 0.8, 0.08], [4300, 0.4, 0.05]], 0.5);
  voice(o, 0, 1, 50, 0.5, { rise: 0.05, fall: 0.5, dark: 0.8 });
  voice(o, 0, 1, 51, 0.4, { rise: 0.05, fall: 0.5, dark: 0.8 });
}, { mix: 0.36, peak: 0.7 });
sound('swing', 0.5, o => whoosh(o, 0, 0.3, 380, 2200, 1, 1.5), { mix: 0.14, peak: 0.55 });
sound('swingHeavy', 0.7, o => { whoosh(o, 0, 0.42, 160, 1100, 1, 1.4); whoosh(o, 0.03, 0.4, 700, 2600, 0.3, 1.4); }, { mix: 0.16, peak: 0.66 });
sound('slam', 2, o => { thump(o, 0, 130, 30, 0.95, 1.2); crunch(o, 0, 0.45, 1100, 1.4); for (let i = 0; i < 12; i++) crunch(o, 0.06 + random() * 0.5, 0.05, 1500 + random() * 2500, 0.35 * random()); }, { mix: 0.36, time: 2.8, peak: 0.95 });
sound('crack', 1.4, o => { for (let i = 0; i < 9; i++) { const t = i * 0.028 + random() * 0.03; strike(o, t, [[2100 + random() * 2600, 0.7, 0.025], [4800 + random() * 2500, 0.6, 0.02]], 0.6); crunch(o, t, 0.03, 7000, 0.8); } thump(o, 0, 220, 60, 0.3, 0.8); }, { mix: 0.38, time: 2.6, peak: 0.9 });
sound('enrage', 3.2, o => { [38, 45, 50, 51, 57].forEach((m, i) => voice(o, 0, 2.8, m, 0.6 - i * 0.05, { rise: 0.5, fall: 0.9, dark: 0.85 })); thump(o, 0.86, 90, 28, 1.2, 1.4); }, { mix: 0.5, time: 3.6, peak: 0.85 });

// --- Les héros ---
sound('slash', 0.9, o => { crunch(o, 0, 0.09, 5200, 1.2); strike(o, 0, [[1420, 0.5, 0.07], [2660, 0.5, 0.08], [3970, 0.3, 0.05]], 0.5); thump(o, 0, 210, 80, 0.16, 0.7); }, { peak: 0.75 });
sound('stab', 1.1, o => { [0, 0.07].forEach(t => { crunch(o, t, 0.07, 6500, 1.1); strike(o, t, [[1980, 0.6, 0.12], [3260, 0.6, 0.13], [5010, 0.4, 0.08]], 0.55); }); thump(o, 0.07, 240, 60, 0.28, 1); }, { mix: 0.3, peak: 0.86 });
sound('cleave', 1.1, o => { thump(o, 0, 160, 48, 0.4, 1.1); crunch(o, 0, 0.16, 2600, 1.4); strike(o, 0, [[720, 0.4, 0.1], [1190, 0.4, 0.1]], 0.5); }, { peak: 0.86 });
sound('ram', 1.5, o => { thump(o, 0, 190, 36, 0.7, 1.3); crunch(o, 0, 0.26, 2000, 1.5); strike(o, 0, [[310, 0.6, 0.3], [492, 0.5, 0.26], [811, 0.4, 0.2]], 0.6); }, { mix: 0.34, time: 2.4, peak: 0.93 });
const shimmer = (o, at, count, low, high, step, volume) => { for (let i = 0; i < count; i++) strike(o, at + i * step, [[low * (high / low) ** (i / count) * (1 + random() * 0.03), 0.5, 0.16]], volume); };
sound('cast', 1, o => { shimmer(o, 0, 12, 620, 2300, 0.026, 0.4); whoosh(o, 0, 0.42, 300, 1900, 0.4, 2, p => p ** 1.6); }, { mix: 0.34, peak: 0.5 });
sound('castBig', 1.7, o => { shimmer(o, 0, 26, 310, 2900, 0.033, 0.4); whoosh(o, 0, 0.88, 160, 2600, 0.7, 2, p => p ** 2); voice(o, 0, 1, 62, 0.35, { rise: 0.6, fall: 0.2 }); }, { mix: 0.4, time: 2.4, peak: 0.62 });
sound('spark', 0.9, o => { crunch(o, 0, 0.12, 3600, 1); thump(o, 0, 330, 90, 0.18, 0.7); shimmer(o, 0.01, 8, 2600, 900, 0.018, 0.35); }, { mix: 0.3, peak: 0.7 });
sound('shatter', 2.2, o => { thump(o, 0, 240, 36, 0.8, 1.2); crunch(o, 0, 0.32, 5200, 1.4); shimmer(o, 0.01, 30, 5200, 1200, 0.014, 0.35); bell(o, 0, 62, 0.35); }, { mix: 0.42, time: 2.8, peak: 0.93 });
sound('guard', 1, o => { strike(o, 0, [[286, 0.7, 0.24], [451, 0.6, 0.2], [742, 0.5, 0.16], [1330, 0.3, 0.09]], 0.6); thump(o, 0, 140, 60, 0.2, 0.7); }, { mix: 0.3, peak: 0.7 });
sound('heal', 2, o => { [74, 77, 81].forEach((m, i) => bell(o, i * 0.09, m, 0.3)); }, { mix: 0.45, time: 2.6, peak: 0.5 });
sound('revive', 2.8, o => { [62, 69, 74, 77].forEach((m, i) => bell(o, i * 0.13, m, 0.3)); [50, 57, 62].forEach(m => voice(o, 0, 2.2, m, 0.32, { rise: 0.7, fall: 0.9 })); }, { mix: 0.5, time: 3, peak: 0.62 });
sound('counterStart', 1.2, o => { strike(o, 0, [[2380, 0.7, 0.3], [3570, 0.8, 0.34], [4990, 0.5, 0.22]], 0.45); whoosh(o, 0, 0.8, 1600, 260, 0.6, 1.6, p => p ** 1.3 * (1 - p) ** 0.4 * 1.6); }, { mix: 0.4, time: 2.4, peak: 0.66 });
sound('counter', 1.9, o => { thump(o, 0, 220, 34, 0.75, 1.3); crunch(o, 0, 0.18, 6800, 1.5); strike(o, 0, [[1130, 0.6, 0.2], [2180, 0.8, 0.28], [3490, 0.6, 0.2], [5260, 0.4, 0.12]], 0.55); }, { mix: 0.38, time: 2.6, peak: 0.96 });

// --- Fin et interface ---
sound('victory', 6, o => { [[38, 0], [50, 0], [57, 0.1], [62, 0.2], [66, 0.35], [69, 0.5]].forEach(([m, t]) => voice(o, t, 4.8 - t, m, 0.4, { rise: 1, fall: 1.8 })); bell(o, 0, 50, 0.4); bell(o, 1.6, 57, 0.28); bell(o, 3, 62, 0.24); }, { mix: 0.55, time: 4, peak: 0.75 });
sound('defeat', 6, o => { bell(o, 0, 38, 0.6); bell(o, 2, 37, 0.55); [38, 45, 53].forEach(m => voice(o, 0.4, 4.6, m, 0.35, { rise: 1.4, fall: 2, dark: 0.8 })); }, { mix: 0.55, time: 4, peak: 0.75 });
sound('move', 0.16, o => { strike(o, 0, [[880, 0.5, 0.02], [1430, 0.3, 0.014]], 0.6); crunch(o, 0, 0.02, 3000, 0.4); }, { mix: 0.12, time: 0.6, peak: 0.24 });
sound('confirm', 0.7, o => bell(o, 0, 69, 0.4), { mix: 0.3, peak: 0.34 });
sound('refuse', 0.3, o => { strike(o, 0, [[185, 0.8, 0.05], [262, 0.5, 0.04]], 0.7); }, { mix: 0.12, peak: 0.36 });

// --- Musique : huit mesures en ré mineur, sur le motif médiéval du Dies irae (fa mi fa ré) ---
const BEAT = 60 / 66;
const BAR = 4 * BEAT;
const BARS = 8;
// Nombre entier d'échantillons, pour une boucle exacte.
const LENGTH = Math.round(BAR * BARS * RATE) / RATE;
const CHORDS = [
  [38, [50, 57, 62, 65]], [38, [50, 57, 60, 65]], [34, [50, 53, 58, 65]], [31, [50, 55, 58, 62]],
  [38, [50, 57, 62, 65]], [41, [48, 57, 60, 65]], [43, [50, 55, 58, 64]], [33, [49, 52, 57, 64]],
];
/** La boucle est rendue deux fois : on garde la seconde, qui contient déjà la fin de la réverbération. */
function loop(name, draw, options) {
  const out = buffer(LENGTH * 2);
  // Même tirage aux deux passages, sinon la fin de la boucle ne retomberait pas sur son début.
  const drawn = drawFrom();
  for (const pass of [0, 1]) {
    redraw(drawn);
    draw(at => ({ at: at + pass * LENGTH }), out);
  }
  const start = Math.round(LENGTH * RATE);
  save(name, reverb(out, options).map(c => c.slice(start, start + Math.round(LENGTH * RATE))), { peak: 0.8, fade: 0, quality: 3 });
}
loop('music0', (when, o) => CHORDS.forEach(([root, notes], i) => {
  const { at } = when(i * BAR);
  string(o, at, BAR + 0.4, root, 0.7, { rise: 0.9, fall: 0.8 });
  notes.forEach((m, k) => voice(o, at, BAR + 0.7, m, 0.24 - k * 0.02, { rise: 1.1, fall: 1.1, dark: 0.92 }));
  if (i % 4 === 0) bell(o, at, 50, 0.3);
}), { mix: 0.6, time: 4.2 });
loop('music1', (when, o) => CHORDS.forEach(([root, notes], i) => {
  for (let b = 0; b < 8; b++) {
    const { at } = when(i * BAR + (b * BEAT) / 2);
    string(o, at, BEAT * 0.42, root + (b % 4 === 3 ? 7 : 0) + 12, b % 4 === 0 ? 0.85 : 0.5, { rise: 0.012, fall: 0.12 });
  }
  for (const [b, v] of [[0, 1], [0.5, 0.55], [2, 0.85]]) thump(o, when(i * BAR + b * BEAT).at, 95, 40, 0.5, v);
  string(o, when(i * BAR).at, BAR, notes[1] - 12, 0.32, { rise: 0.5, fall: 0.5 });
}), { mix: 0.24, time: 1.8 });
const DIES_IRAE = [77, 76, 77, 74, 76, 72, 74, 74];
loop('music2', (when, o) => {
  DIES_IRAE.forEach((m, i) => {
    const { at } = when(i * BAR);
    voice(o, at, BAR + 0.3, m, 0.42, { rise: 0.35, fall: 0.6 });
    voice(o, at, BAR + 0.3, m - 12, 0.42, { rise: 0.35, fall: 0.6 });
    bell(o, at, m, 0.26);
    for (const [b, v] of [[1, 0.5], [1.5, 0.5], [3, 0.7], [3.5, 0.9]]) thump(o, when(i * BAR + b * BEAT).at, 120, 46, 0.34, v);
    for (let b = 0; b < 16; b++) string(o, when(i * BAR + (b * BEAT) / 4).at, BEAT * 0.2, CHORDS[i][1][b % 4] + 12, 0.24, { rise: 0.008, fall: 0.06 });
  });
}, { mix: 0.44, time: 3 });

// --- Seconde passe : parade parfaite, frappe juste, rupture, ultimes et nouveaux coups du boss ---
sound('ready', 0.3, o => { strike(o, 0, [[2640, 0.5, 0.02], [3960, 0.4, 0.016]], 0.6); crunch(o, 0, 0.015, 8000, 0.5); }, { mix: 0.1, time: 0.6, peak: 0.3 });
sound('perfect', 1.9, o => {
  strike(o, 0, [[1870, 0.8, 0.24], [2954, 1, 0.32], [4127, 0.8, 0.28], [5390, 0.6, 0.2], [7210, 0.45, 0.14], [9480, 0.3, 0.09]], 0.5);
  crunch(o, 0, 0.06, 9500, 1.2);
  thump(o, 0, 360, 70, 0.26, 0.9);
  [74, 81, 86].forEach((m, i) => bell(o, 0.015 + i * 0.02, m, 0.13));
}, { mix: 0.34, time: 2.2, peak: 0.86 });
sound('strike', 1.1, o => { [81, 86].forEach((m, i) => bell(o, i * 0.03, m, 0.4)); crunch(o, 0, 0.05, 8000, 0.8); }, { mix: 0.34, time: 1.8, peak: 0.55 });
sound('windupSweep', 1.6, o => {
  // Un grand souffle qui tourne, deux fois, de plus en plus près.
  whoosh(o, 0, 0.6, 120, 520, 0.7, 1.5);
  whoosh(o, 0.5, 0.75, 160, 900, 1, 1.5, p => p ** 1.4 * (1 - p) ** 0.4 * 1.8);
  string(o, 0, 1.35, 33, 0.5, { rise: 0.5, fall: 0.15 });
}, { mix: 0.3, peak: 0.66 });
sound('windupPierce', 1.6, o => {
  // Une note qui monte et grince : danger, pas de parade.
  let phase = 0;
  add(o, 0, 1.25, (t, p) => {
    phase += (TAU * (196 + 330 * p * p)) / RATE;
    return (Math.sin(phase) + 0.6 * Math.sin(phase * 1.06) + 0.4 * Math.sin(phase * 2.02)) * 0.32 * p ** 0.8 * Math.min(1, (1 - p) * 14);
  });
  for (const t of [0, 0.42, 0.76, 1]) thump(o, t, 90, 44, 0.24, 0.9);
}, { mix: 0.34, time: 2.2, peak: 0.66 });
sound('ultimate', 2.6, o => {
  [50, 57, 62, 65].forEach(m => voice(o, 0, 1.9, m, 0.4, { rise: 0.12, fall: 1.2 }));
  bell(o, 0, 62, 0.4);
  thump(o, 0, 130, 40, 0.5, 0.8);
  whoosh(o, 0, 0.8, 200, 2400, 0.5, 1.6, p => p ** 1.5);
}, { mix: 0.46, time: 2.8, peak: 0.72 });
sound('quake', 2.8, o => {
  thump(o, 0, 150, 24, 1.4, 1.5);
  crunch(o, 0, 0.7, 900, 1.6);
  strike(o, 0, [[210, 0.6, 0.4], [333, 0.5, 0.35], [612, 0.3, 0.2]], 0.6);
  for (let i = 0; i < 26; i++) crunch(o, 0.08 + random() * 1.1, 0.06, 900 + random() * 2600, 0.5 * random());
}, { mix: 0.4, time: 3, peak: 0.97 });
sound('requiem', 4, o => {
  [38, 50, 57, 62, 65, 69, 74].forEach((m, i) => voice(o, 0, 3.1, m, 0.42 - i * 0.03, { rise: 0.05, fall: 2.2 }));
  bell(o, 0, 50, 0.5);
  bell(o, 0.02, 62, 0.4);
  thump(o, 0, 170, 28, 1, 1.3);
  shimmer(o, 0, 34, 5600, 900, 0.022, 0.3);
}, { mix: 0.55, time: 3.8, peak: 0.95 });
sound('broken', 3, o => {
  for (let i = 0; i < 14; i++) { const t = i * 0.03 + random() * 0.05; strike(o, t, [[1500 + random() * 2600, 0.7, 0.04], [3600 + random() * 2500, 0.6, 0.03]], 0.6); crunch(o, t, 0.05, 6000, 0.8); }
  thump(o, 0, 200, 30, 0.9, 1.3);
  bell(o, 0, 38, 0.7);
  bell(o, 0.05, 45, 0.4);
  thump(o, 0.62, 110, 32, 0.7, 1.1);
}, { mix: 0.45, time: 3.2, peak: 0.95 });

// --- Plusieurs versions des coups qu'on entend le plus. La première est l'originale, plus haut ; les autres gardent le geste et changent la matière ---
// Les annonces du boss n'ont qu'une version : c'est à elles qu'on reconnaît le coup.
for (const [i, k] of [[2, 0.94], [3, 1.07]]) {
  redraw(4100 + i);
  sound(`parry-${i}`, 1.5, o => {
    strike(o, 0, [[1870 * k, 0.8, 0.15], [2954 / k, 1, 0.2], [4127 * k, 0.8, 0.2], [5390, 0.5, 0.13], [7210 * k, 0.35, 0.08], [9480 / k, 0.2, 0.05]], 0.5);
    crunch(o, 0, 0.05, 9000 * k, 1.1);
    thump(o, 0, 320 * k, 120, 0.12, 0.5);
    // Les lames se séparent : un second contact, à peine.
    strike(o, 0.045 + 0.02 * i, [[2480 * k, 0.4, 0.06], [3920 * k, 0.4, 0.05]], 0.2);
  }, { mix: 0.34, time: 2.2, peak: 0.9 });
  sound(`dodge-${i}`, 0.6, o => { whoosh(o, 0, 0.34 + 0.02 * i, 480 * k, 2500 * k, 0.9, 1.2); whoosh(o, 0.06, 0.38, 250 * k, 720, 0.5); crunch(o, 0.24, 0.05, 1500, 0.2); }, { peak: 0.5 });
  sound(`jump-${i}`, 0.7, o => { whoosh(o, 0, 0.42, 320 * k, 1500 * k, 0.8, 1.1); crunch(o, 0, 0.08, 900 * k, 0.7); }, { peak: 0.5 });
  sound(`hit-${i}`, 0.9, o => { thump(o, 0, 170 * k, 42, 0.42, 1.1); crunch(o, 0, 0.16, 1800 / k, 1.4); crunch(o, 0.05, 0.07, 3400, 0.4); strike(o, 0.005, [[410 * k, 0.3, 0.05], [655 / k, 0.2, 0.04]], 0.6); }, { mix: 0.2, peak: 0.92 });
  sound(`swing-${i}`, 0.5, o => { whoosh(o, 0, 0.28 + 0.015 * i, 360 * k, 2200 * k, 1, 1.5); whoosh(o, 0.05, 0.16, 3200 * k, 4600, 0.16, 2.4); }, { mix: 0.14, peak: 0.55 });
  sound(`swingHeavy-${i}`, 0.7, o => { whoosh(o, 0, 0.42, 160 * k, 1100 * k, 1, 1.4); whoosh(o, 0.05, 0.4, 700 / k, 2600 * k, 0.3, 1.4); }, { mix: 0.16, peak: 0.66 });
  // La lame mord : tantôt l'étoffe, tantôt le fer de la lanterne.
  sound(`slash-${i}`, 0.9, o => { crunch(o, 0, 0.09, 5200 * k, 1.2); strike(o, 0, [[1420 * k, 0.5, 0.07], [2660 / k, 0.5, 0.08], [3970 * k, 0.3, 0.05]], i === 2 ? 0.3 : 0.6); if (i === 2) whoosh(o, 0.02, 0.2, 2600, 1200, 0.7, 0.8, p => (1 - p) ** 1.5); thump(o, 0, 210 * k, 80, 0.16, 0.8); }, { peak: 0.75 });
  sound(`stab-${i}`, 1.1, o => { [0, 0.06 + 0.01 * i].forEach(t => { crunch(o, t, 0.07, 6500 * k, 1.1); strike(o, t, [[1980 * k, 0.6, 0.12], [3260 / k, 0.6, 0.13], [5010 * k, 0.4, 0.08]], 0.5); }); thump(o, 0.07, 240 * k, 60, 0.28, 1); }, { mix: 0.3, peak: 0.86 });
  sound(`cleave-${i}`, 1.1, o => { thump(o, 0, 160 * k, 48, 0.4, 1.1); crunch(o, 0, 0.16, 2600 / k, 1.4); strike(o, 0, [[720 * k, 0.4, 0.1], [1190 / k, 0.4, 0.1]], 0.5); for (let n = 0; n < 4; n++) crunch(o, 0.05 + random() * 0.15, 0.03, 2000 + random() * 2000, 0.3); }, { peak: 0.86 });
  sound(`spark-${i}`, 0.9, o => { crunch(o, 0, 0.12, 3600 * k, 1); thump(o, 0, 330 * k, 90, 0.18, 0.7); shimmer(o, 0.01, 6 + i, 2600 * k, 900 * k, 0.018, 0.35); for (let n = 0; n < 5; n++) crunch(o, 0.08 + random() * 0.25, 0.012, 5000, 0.4 * random()); }, { mix: 0.3, peak: 0.7 });
  sound(`cast-${i}`, 1, o => { shimmer(o, 0, 12, 620 * k, 2300 * k, 0.024 + 0.002 * i, 0.4); whoosh(o, 0, 0.42, 300, 1900 * k, 0.4, 2, p => p ** 1.6); }, { mix: 0.34, peak: 0.5 });
}

const total = spawnSync('sh', ['-c', `du -ck ${OUT}/*.ogg | tail -1 | cut -f1`]).stdout.toString().trim();
console.log(`Sons prêts : ${total} Ko, boucle de ${LENGTH.toFixed(1)} s (${(statSync(`${OUT}/music0.ogg`).size / 1024).toFixed(0)} Ko par couche)`);
