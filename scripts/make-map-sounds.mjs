// Fabrique les sons de la carte : les pas selon le sol, l'air de chaque lieu, ce qu'on y entend au loin, les veilleurs. Aucun fichier externe, aucune licence.
// Usage : node scripts/make-map-sounds.mjs [noms…]   (ffmpeg doit être installé)
import { mkdirSync } from 'node:fs';
import { add, bell, crunch, cycle, OUT, random, RATE, recipes, sound, string, strike, TAU, thump, voice, wash, whoosh } from './synth.mjs';

mkdirSync(OUT, { recursive: true });
const make = recipes('m-');
/** Un son que le jeu place à gauche ou à droite : un seul canal, deux fois moins de mémoire. */
const spot = (name, seconds, draw, options) => sound(name, seconds, draw, { ...options, spot: true });
/** Une goutte : une bulle dont la note monte en éclatant. */
const drop = (o, at, f, v) => { let phase = 0; add(o, at, 0.07, (t, p) => { phase += (TAU * f * (1 + 0.9 * p * p)) / RATE; return Math.sin(phase) * v * (1 - p) ** 1.6 * Math.min(1, t / 0.002); }); };
/** Du bois ou du fer qui travaille sous une charge : des à-coups, plus ou moins serrés. */
const groan = (o, at, seconds, from, to, v, { grip = 26, edge = 0.35 } = {}) => {
  let phase = 0;
  add(o, at, seconds, (t, p) => { phase += (TAU * (from + (to - from) * p + from * 0.09 * Math.sin(t * 17))) / RATE; const s = Math.sin(phase); return Math.sign(s) * Math.abs(s) ** edge * v * Math.sin(Math.PI * p) * (0.25 + 0.75 * Math.abs(Math.sin(t * grip + 4 * p))); });
};

// --- Les pas : un sol, plusieurs versions. Le talon, la semelle, puis ce que le sol répond ---
const step = (o, heel, sole, v) => { thump(o, 0, heel, heel * 0.55, 0.07, v); crunch(o, 0.004, 0.03, sole, v * 0.7); };
for (const [i, k] of [[1, 1], [2, 0.9], [3, 1.1], [4, 0.96]]) {
  make(`stone${i}`, name => spot(name, 0.55, o => { step(o, 112 * k, 1900 * k, 0.9); crunch(o, 0.05 + 0.006 * i, 0.06, 2900 * k, 0.26); if (i % 2) strike(o, 0.012, [[2300 * k, 0.3, 0.012]], 0.12); }, { mix: 0.22, time: 0.9, peak: 0.24 }));
  // La pierre du quai : une pellicule d'eau claque, puis retombe.
  make(`wet${i}`, name => spot(name, 0.6, o => { step(o, 104 * k, 1500 * k, 0.75); whoosh(o, 0.006, 0.13, 2600 * k, 1200 * k, 0.55, 0.8, p => p ** 0.2 * (1 - p) ** 1.8); for (let n = 0; n < 5; n++) drop(o, 0.04 + random() * 0.17, 900 + random() * 1500, 0.14 * random()); }, { mix: 0.2, time: 0.8, peak: 0.24 }));
  // Des planches au-dessus du vide : elles sonnent creux, et l'une d'elles grince.
  make(`wood${i}`, name => spot(name, 0.6, o => { thump(o, 0, 168 * k, 92 * k, 0.13, 1); strike(o, 0, [[214 * k, 0.8, 0.045], [398 * k, 0.5, 0.03], [655 * k, 0.3, 0.018]], 0.6); crunch(o, 0.002, 0.03, 1300, 0.5); if (i > 2) groan(o, 0.07, 0.24, 190 * k, 240 * k, 0.07, { grip: 60 }); }, { mix: 0.12, time: 0.5, peak: 0.27 }));
  // L'herbe et les feuilles mortes : presque pas de talon.
  make(`grass${i}`, name => spot(name, 0.5, o => { thump(o, 0, 78 * k, 46, 0.09, 0.6); crunch(o, 0, 0.1, 1900 * k, 0.55); for (let n = 0; n < 9; n++) crunch(o, 0.015 + random() * 0.17, 0.012 + random() * 0.018, 3200 + random() * 3600, 0.34 * random()); }, { mix: 0.05, time: 0.3, peak: 0.22 }));
}
// --- Le corps qui court ---
for (const [i, k] of [[1, 1], [2, 0.9], [3, 1.08]]) {
  // La cape claque dans la course.
  make(`cape${i}`, name => spot(name, 0.6, o => { whoosh(o, 0, 0.32, 620 * k, 1250 * k, 0.8, 0.7, p => p ** 0.5 * (1 - p) ** 1.1); crunch(o, 0.13, 0.05, 1700 * k, 0.3); whoosh(o, 0.12, 0.24, 2600 * k, 1500 * k, 0.24, 0.8); }, { mix: 0.08, time: 0.4, peak: 0.2 }));
  // L'anse de la lanterne, et son verre.
  make(`lantern${i}`, name => spot(name, 0.7, o => { groan(o, 0, 0.16, 900 * k, 1150 * k, 0.05, { grip: 90, edge: 0.6 }); strike(o, 0.05 + 0.02 * i, [[1730 * k, 0.5, 0.06], [3120 * k, 0.4, 0.05], [4870 * k, 0.2, 0.03]], 0.22); }, { mix: 0.16, time: 0.7, peak: 0.12 }));
  // Il souffle, quand il a couru longtemps.
  make(`breath${i}`, name => spot(name, 0.7, o => { whoosh(o, 0, 0.36, 1250 * k, 640 * k, 0.9, 0.8, p => p ** 0.25 * (1 - p) ** 1.4); whoosh(o, 0.4, 0.22, 900 * k, 1400 * k, 0.3, 0.9, p => p ** 0.8 * (1 - p) ** 0.6); }, { mix: 0.06, time: 0.3, peak: 0.16 }));
}
// La semelle qui dérape quand il s'arrête net.
make('skid', name => spot(name, 0.6, o => { whoosh(o, 0, 0.26, 2100, 1100, 0.8, 0.8, p => p ** 0.15 * (1 - p) ** 1.2); for (let n = 0; n < 8; n++) crunch(o, 0.05 + random() * 0.25, 0.015, 2400 + random() * 2500, 0.3 * random()); thump(o, 0.2, 105, 60, 0.07, 0.5); }, { mix: 0.18, time: 0.7, peak: 0.22 }));

// --- L'air de chaque lieu : des boucles ---
/** Une vague : elle monte, casse en écume, et se retire. */
const wave = (o, at, seconds, v) => { whoosh(o, at, seconds, 210, 420, v, 0.7, p => Math.sin(Math.PI * p ** 0.7) ** 2); whoosh(o, at + seconds * 0.3, seconds * 0.55, 1900, 900, v * 0.2, 0.6, p => p ** 0.4 * (1 - p) ** 1.6); };
make('sea', name => cycle(name, 17, (o, at) => {
  wash(o, at, 17, p => [240 + 60 * Math.sin(TAU * p * 2), 0.16], 0.7);
  for (const [t, s, v] of [[0.4, 4.2, 0.75], [4.1, 3.6, 0.5], [7.3, 4.8, 0.9], [11.6, 3.4, 0.55], [14.2, 4, 0.7]]) wave(o, at + t, s, v);
  // L'eau tape sous les pierres.
  for (let n = 0; n < 26; n++) drop(o, at + random() * 16.8, 240 + random() * 420, 0.05 + 0.13 * random() ** 2);
}, { peak: 0.42, mix: 0.22, time: 1.4, quality: 1 }));
make('canal', name => cycle(name, 13, (o, at) => {
  wash(o, at, 13, p => [420 + 90 * Math.sin(TAU * p * 3), 0.07], 0.9);
  for (let n = 0; n < 64; n++) drop(o, at + random() * 12.9, 300 + random() * 900, 0.03 + 0.16 * random() ** 3);
  for (const t of [1.2, 4.9, 6.1, 10.3]) wave(o, at + t, 2.4, 0.24);
}, { peak: 0.34, mix: 0.4, time: 1.6, quality: 1 }));
// Les halles : un grand toit vide qui respire, et la charpente qui travaille.
make('halls', name => cycle(name, 15, (o, at) => {
  wash(o, at, 15, p => [118 + 22 * Math.sin(TAU * p), 0.5 + 0.18 * Math.sin(TAU * p * 2)], 3.2);
  wash(o, at, 15, p => [560 + 120 * Math.sin(TAU * p * 2 + 1), 0.045], 2.6);
  for (const [t, f, v] of [[2.1, 96, 0.05], [8.4, 74, 0.06], [12.2, 118, 0.035]]) groan(o, at + t, 1.3, f, f * 1.25, v);
}, { peak: 0.4, mix: 0.5, time: 2.6, quality: 1 }));
// Le verger, le cloître : le vent dans les feuilles, par bouffées.
make('leaves', name => cycle(name, 14, (o, at) => {
  wash(o, at, 14, p => [2300 + 500 * Math.sin(TAU * p * 2), 0.05 + 0.045 * Math.sin(TAU * p) ** 2], 0.6);
  wash(o, at, 14, p => [430 + 90 * Math.sin(TAU * p), 0.1 + 0.07 * Math.sin(TAU * p) ** 2], 1);
  for (let n = 0; n < 90; n++) { const p = random(); crunch(o, at + p * 13.8, 0.015 + random() * 0.03, 3600 + random() * 3600, 0.1 * random() * (0.25 + Math.sin(TAU * p) ** 2)); }
}, { peak: 0.3, mix: 0.16, time: 0.8, quality: 1 }));
// Les ruines et les tombes : le vent siffle entre les pierres, presque une voix.
make('ruins', name => cycle(name, 16, (o, at) => {
  wash(o, at, 16, p => [300 + 80 * Math.sin(TAU * p * 2), 0.12], 1.4);
  wash(o, at, 16, p => [587 + 70 * Math.sin(TAU * p), 0.05 + 0.05 * Math.sin(TAU * p * 2)], 14);
  wash(o, at, 16, p => [440 + 40 * Math.sin(TAU * p + 2), 0.04 + 0.04 * Math.sin(TAU * p * 3 + 1)], 16);
}, { peak: 0.34, mix: 0.45, time: 2.8, quality: 1 }));
// Au pied de la cathédrale : l'orgue tient une note derrière les portes, et la pierre vibre.
make('nave', name => cycle(name, 16, (o, at) => {
  for (const [t, m, v] of [[0, 26, 0.5], [0, 38, 0.32], [8, 33, 0.34], [8, 45, 0.14]]) string(o, at + t, 9, m, v, { rise: 2.2, fall: 2.4 });
  for (const [t, m] of [[1, 62], [5, 65], [9, 64], [13, 57]]) voice(o, at + t, 5, m, 0.1, { rise: 2, fall: 2.4, dark: 0.75 });
  wash(o, at, 16, () => [95, 0.4], 2);
}, { peak: 0.34, mix: 0.75, time: 4.4, quality: 1 }));
// Un veilleur, de près : sa flamme souffle, sa robe traîne, l'anse grince.
make('watcher', name => cycle(name, 6, (o, at) => {
  wash(o, at, 6, p => [310 + 70 * Math.sin(TAU * p * 3), 0.3 + 0.1 * Math.sin(TAU * p * 2)], 1.1);
  for (const t of [0, 1.5, 3, 4.5]) { whoosh(o, at + t, 1.1, 700, 1500, 0.55, 0.7); groan(o, at + t + 0.62, 0.3, 610, 760, 0.045, { grip: 70, edge: 0.6 }); }
  for (let n = 0; n < 18; n++) crunch(o, at + random() * 5.9, 0.02, 2600 + random() * 3800, 0.4 * random() ** 2);
}, { peak: 0.36, mix: 0.18, time: 0.9, quality: 1 }));
// Il l'a vue : un cœur qui cogne, et des cordes qui ne se posent pas.
make('hunt', name => cycle(name, 60 / 104 * 16, (o, at) => {
  const beat = 60 / 104;
  for (let b = 0; b < 16; b++) { thump(o, at + b * beat, 74, 36, 0.3, 1); thump(o, at + (b + 0.34) * beat, 62, 32, 0.26, 0.62); }
  for (let b = 0; b < 64; b++) string(o, at + b * beat / 4, beat * 0.24, b < 32 ? 50 : 51, 0.2 + 0.1 * (b % 4 === 0), { rise: 0.012, fall: 0.06 });
  string(o, at, 8 * beat, 62, 0.13, { rise: 2, fall: 1 }); string(o, at + 8 * beat, 8 * beat, 63, 0.16, { rise: 2, fall: 1 });
  for (const b of [7, 15]) whoosh(o, at + b * beat, beat, 300, 1600, 0.35, 1.6, p => p ** 2);
}, { peak: 0.6, mix: 0.24, time: 1.5, quality: 2 }));

// --- Ce qu'on entend au loin, de temps en temps ---
const far = { mix: 0.62, time: 2.8 };
for (const i of [1, 2]) {
  make(`rope${i}`, name => spot(name, 2.2, o => { groan(o, 0, 0.9, 130 + 40 * i, 210, 0.16, { grip: 38 }); groan(o, 1.0, 0.6, 210, 150 + 20 * i, 0.09, { grip: 46 }); }, { mix: 0.35, time: 1.2, peak: 0.24 }));
  make(`hull${i}`, name => spot(name, 1.4, o => { for (const [t, v] of i === 1 ? [[0, 1], [0.42, 0.5]] : [[0, 0.7], [0.23, 0.9], [0.8, 0.3]]) { thump(o, t, 128, 62, 0.22, v); strike(o, t, [[176, 0.7, 0.07], [311, 0.4, 0.05]], v * 0.5); } }, { mix: 0.34, time: 1.2, peak: 0.3 }));
  make(`plop${i}`, name => spot(name, 0.9, o => { drop(o, 0, 310 + 110 * i, 0.9); drop(o, 0.09, 520, 0.4); if (i === 2) drop(o, 0.23, 640, 0.25); whoosh(o, 0, 0.3, 900, 500, 0.12, 0.8); }, { mix: 0.42, time: 1.4, peak: 0.24 }));
  make(`drip${i}`, name => spot(name, 1.6, o => { drop(o, 0, 1150 + 260 * i, 0.8); drop(o, 0.06, 1900, 0.25); if (i === 1) drop(o, 0.7, 1320, 0.35); }, { mix: 0.7, time: 2.4, peak: 0.16 }));
  make(`beam${i}`, name => spot(name, 2.4, o => { groan(o, 0, 1.2, 70 + 14 * i, 96, 0.2, { grip: 19 }); crunch(o, 1.05, 0.05, 1500, 0.6); thump(o, 1.05, 150, 80, 0.1, 0.5); }, { mix: 0.5, time: 2.2, peak: 0.28 }));
  // Une chouette : deux notes creuses, puis une longue qui tremble.
  make(`owl${i}`, name => spot(name, 3.6, o => {
    const hoot = (t, s, f, v, shake = 0) => { let phase = 0; add(o, t, s, (u, p) => { phase += (TAU * f * (1 - 0.05 * p + 0.012 * shake * Math.sin(TAU * 11 * u))) / RATE; return (Math.sin(phase) + 0.16 * Math.sin(2 * phase)) * v * Math.sin(Math.PI * p ** 0.7) ** 1.2 * (1 - 0.45 * shake * (0.5 + 0.5 * Math.sin(TAU * 11 * u))); }); whoosh(o, t, s, f * 1.2, f, v * 0.1, 3); };
    const f = 392 - 34 * i; hoot(0, 0.24, f, 0.5); if (i === 1) hoot(0.42, 0.16, f * 0.98, 0.35); hoot(0.95, 0.95, f * 1.02, 0.6, 1);
  }, { ...far, peak: 0.24 }));
  // Un corbeau : un cri râpeux, répété.
  make(`crow${i}`, name => spot(name, 2.6, o => {
    for (let n = 0; n < 1 + i; n++) { let phase = 0; add(o, n * 0.46, 0.3, (t, p) => { phase += (TAU * (520 + 60 * i - 150 * p + 90 * Math.sin(TAU * 74 * t))) / RATE; const s = Math.sin(phase); return Math.sign(s) * Math.abs(s) ** 0.5 * 0.4 * Math.sin(Math.PI * p ** 0.6) * (0.55 + 0.45 * random()); }); }
  }, { ...far, peak: 0.17 }));
  // Des cailloux roulent d'un mur en ruine.
  make(`rubble${i}`, name => spot(name, 2, o => { let t = 0; for (let n = 0; n < 9 + 3 * i; n++) { t += 0.03 + random() * 0.12; strike(o, t, [[900 + random() * 1800, 0.6, 0.012], [2600 + random() * 1600, 0.3, 0.008]], 0.7 * (1 - n / 20)); crunch(o, t, 0.02, 2200, 0.4); } }, { mix: 0.4, time: 1.6, peak: 0.2 }));
  // Une enseigne de fer qui balance.
  make(`sign${i}`, name => spot(name, 2.4, o => { groan(o, 0, 0.7, 560 + 90 * i, 720, 0.1, { grip: 33, edge: 0.55 }); groan(o, 1.0, 0.75, 700, 540 + 40 * i, 0.08, { grip: 29, edge: 0.55 }); strike(o, 0.72, [[610, 0.4, 0.12], [1370, 0.3, 0.09]], 0.14); }, { mix: 0.44, time: 1.8, peak: 0.16 }));
  // Des voix derrière les portes : un accord, à peine.
  make(`choir${i}`, name => spot(name, 7, o => { for (const m of i === 1 ? [50, 57, 65] : [46, 53, 62]) voice(o, 0, 5.2, m, 0.3, { rise: 2, fall: 2.4, dark: 0.7 }); }, { mix: 0.85, time: 4.5, peak: 0.2 }));
}
// La mouette dort mal.
make('gull', name => spot(name, 3, o => { for (const [t, f, s] of [[0, 1250, 0.42], [0.5, 1120, 0.3], [0.86, 1040, 0.26], [1.18, 980, 0.2]]) { let phase = 0; add(o, t, s, (u, p) => { phase += (TAU * f * (1 + 0.28 * Math.sin(Math.PI * p ** 0.6) - 0.12 * p)) / RATE; return (Math.sin(phase) + 0.5 * Math.sin(2 * phase) + 0.3 * Math.sin(3 * phase)) * 0.3 * Math.sin(Math.PI * p) ** 0.8; }); } }, { ...far, peak: 0.13 }));
// La cloche d'une bouée, au large.
make('buoy', name => spot(name, 5, o => { for (const [t, v] of [[0, 0.5], [1.35, 0.32], [1.75, 0.2]]) bell(o, t, 74, v); }, { mix: 0.7, time: 3.4, peak: 0.13 }));

// --- L'ouverture d'un combat : on l'entend autant qu'on le voit ---
make('first', name => sound(name, 2.6, o => { for (const [m, t] of [[38, 0], [50, 0], [57, 0.03], [62, 0.06], [69, 0.09]]) string(o, t, 1.3 - t, m, 0.55, { rise: 0.02, fall: 0.9 }); thump(o, 0, 150, 32, 0.8, 1.4); crunch(o, 0, 0.1, 2400, 0.8); whoosh(o, 0, 0.7, 2600, 500, 0.4, 1.2, p => (1 - p) ** 1.4); }, { mix: 0.4, time: 2.6, peak: 0.72 }));
make('caught', name => sound(name, 2.8, o => { for (const m of [37, 38, 49, 56, 57]) string(o, 0, 1.5, m, 0.5, { rise: 0.02, fall: 1.1 }); for (const m of [61, 62]) voice(o, 0, 1.4, m, 0.3, { rise: 0.04, fall: 1, dark: 0.85 }); thump(o, 0, 120, 26, 1.1, 1.5); thump(o, 0.3, 90, 30, 0.6, 0.9); crunch(o, 0, 0.18, 1200, 1); }, { mix: 0.42, time: 2.8, peak: 0.74 }));
