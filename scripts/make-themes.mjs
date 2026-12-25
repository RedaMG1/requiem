// Compose les musiques de la carte : trois promenades, deux combats. Aucun fichier externe, aucune licence.
// Toutes sont en ré mineur, comme la musique du Veilleur : on passe de l'une à l'autre sans fausse note.
// Usage : node scripts/make-themes.mjs [noms…]   (ffmpeg doit être installé)
import { mkdirSync } from 'node:fs';
import { bell, chime, crunch, cycle, drum, flute, hum, OUT, piano, pluck, random, recipes, string, strike, viol, voice, whoosh } from './synth.mjs';

mkdirSync(OUT, { recursive: true });
const make = recipes('t-');
/** Durées en temps, vers des secondes. */
const timed = (notes, beat, shift = 0) => notes.map(([midi, beats, force]) => [midi === null ? null : midi + shift, beats * beat, force]);
/** Personne ne joue exactement sur le temps. */
const human = (s = 0.012) => (random() - 0.5) * 2 * s;

// --- Les quais : l'air de la petite, à trois temps, devenu mineur. La même phrase, après ---
{
  const beat = 60 / 76, bar = 3 * beat, bars = 16;
  const CHORDS = [
    [38, 57, 62, 65], [34, 53, 58, 62], [41, 53, 57, 60], [45, 57, 62, 65], [43, 55, 58, 62], [46, 55, 62, 67], [36, 55, 60, 64], [38, 57, 62, 65],
    [38, 53, 57, 62], [34, 53, 58, 62], [41, 53, 57, 60], [36, 55, 60, 64], [43, 55, 58, 62], [45, 57, 62, 65], [33, 52, 57, 61], [38, 50, 57, 62],
  ];
  // Des arpèges qui vont et viennent comme l'eau, jamais tout à fait les mêmes.
  const WAVES = [[1, 2, 3, 2, 1], [2, 3, 2, 1, 2], [1, 3, 2, 3, null], [2, 1, 2, 3, 2]];
  make('quays', name => cycle(name, bars * bar, (o, at) => CHORDS.forEach((chord, i) => {
    const t = at + i * bar;
    pluck(o, t, chord[0], 0.62, { soft: 0.24, seconds: 2.4 });
    WAVES[(i * 3) % 4].forEach((k, n) => k !== null && pluck(o, t + (n + 1) * beat / 2 + human(), chord[k], 0.24 + 0.08 * random(), { soft: 0.34, seconds: 1.9 }));
    string(o, t, bar + 0.5, chord[0] < 38 ? chord[0] + 12 : chord[0], 0.17, { rise: 1.1, fall: 1.1 });
    if (i % 4 === 2) chime(o, t + beat * 2, chord[3] + 12, 0.09);
  }), { mix: 0.34, time: 2.4, peak: 0.62, quality: 2 }));
  const SONG = [[65, 2], [64, 1], [65, 2], [62, 1], [60, 1], [62, 1], [65, 1], [69, 3], [67, 2], [69, 1], [70, 1], [69, 1], [67, 1], [65, 2], [64, 1], [62, 3, 0.8],
    [69, 3], [65, 2], [62, 1], [60, 2], [65, 1], [64, 3], [62, 1], [67, 1], [70, 1], [69, 2], [65, 1], [64, 2], [61, 1], [62, 2.6, 0.7], [null, 0.4]];
  make('quays-song', name => cycle(name, bars * bar, (o, at) => {
    viol(o, at, timed(SONG, beat, -12), 0.8);
    // Quelqu'un fredonne avec la viole, sur la première phrase.
    hum(o, at, timed(SONG.slice(0, 16), beat, -12).map(([m, s, f = 1]) => [m, s, f]), { size: 1.05, volume: 0.34, breath: 0.04, glide: 0.08 });
  }, { mix: 0.46, time: 3, peak: 0.6, quality: 2 }));
}

// --- La ville : un piano derrière une fenêtre fermée ---
{
  const beat = 60 / 66, bar = 4 * beat, bars = 12;
  const CHORDS = [[38, 57, 64, 65], [36, 57, 62, 65], [34, 57, 62, 65], [33, 57, 60, 65], [31, 58, 62, 69], [29, 57, 62, 65], [40, 58, 62, 67], [33, 55, 61, 64], [34, 58, 62, 65], [36, 55, 60, 64], [38, 57, 62, 65], [33, 57, 62, 64]];
  make('city', name => cycle(name, bars * bar, (o, at) => CHORDS.forEach(([root, a, b, c], i) => {
    const t = at + i * bar;
    piano(o, t + human(), root, 0.62, 5); piano(o, t + beat + human(), root + (i === 6 ? 6 : 7), 0.26, 4);
    piano(o, t + 1.5 * beat + human(), a, 0.3); piano(o, t + 2 * beat + human(), b, 0.34); piano(o, t + 2.5 * beat + human(), c, 0.3);
    if (i % 2) piano(o, t + 3 * beat + human(), i === 11 ? 61 : b, 0.24); else if (i % 4 === 0) piano(o, t + 3.5 * beat + human(), c + 12, 0.17);
    string(o, t, bar + 0.6, root < 36 ? root + 12 : root, 0.13, { rise: 1.4, fall: 1.4 });
  }), { mix: 0.4, time: 2.8, peak: 0.6, quality: 2 }));
  const SONG = [[65, 2], [64, 1], [65, 1], [62, 3.5], [null, 0.5], [null, 1], [62, 1], [65, 1], [69, 1], [72, 3], [69, 1], [70, 2], [69, 1], [67, 1], [69, 3], [65, 1], [67, 2], [64, 1], [62, 1], [61, 3], [null, 1],
    [62, 2], [65, 2], [64, 2], [67, 2], [65, 3], [64, 1], [62, 2], [61, 1.7, 0.7], [null, 0.3]];
  make('city-song', name => cycle(name, bars * bar, (o, at) => {
    viol(o, at, timed(SONG, beat), 0.7, { vibrato: 0.0055 });
    // La fin de la phrase, reprise plus bas par une voix, comme un écho dans la rue.
    [[50, 4], [53, 6], [57, 8], [52, 9], [53, 10]].forEach(([m, b]) => voice(o, at + b * bar, bar * 1.2, m, 0.17, { rise: 1.4, fall: 1.6, dark: 0.85 }));
  }, { mix: 0.52, time: 3.4, peak: 0.56, quality: 2 }));
}

// --- Les jardins des morts : un ré qui ne bouge jamais, des clochettes, une flûte ---
{
  const beat = 60 / 60, bar = 4 * beat, bars = 8;
  const CHORDS = [[57, 62, 65], [57, 62, 64], [58, 63, 67], [55, 63, 70], [58, 62, 67], [55, 62, 65], [58, 61, 64], [57, 62, 65]];
  make('gardens', name => cycle(name, bars * bar, (o, at) => {
    CHORDS.forEach((chord, i) => {
      const t = at + i * bar;
      string(o, t, bar + 0.8, 38, 0.36, { rise: 1.4, fall: 1.4 });
      chord.forEach((m, k) => voice(o, t, bar + 1.2, m, 0.16 - 0.02 * k, { rise: 1.7, fall: 1.7, dark: 0.82 }));
      // Un motif de sept notes sur huit : il se décale à chaque mesure et ne retombe jamais pareil.
      for (let n = 0; n < 8; n++) { const step = (i * 8 + n) % 7; if ([0, 2, 3, 5].includes(step)) chime(o, t + n * beat / 2 + human(0.02), chord[step % 3] + (step === 3 ? 24 : 12), 0.15 + 0.07 * random()); }
    });
    bell(o, at, 50, 0.16); bell(o, at + 4 * bar, 45, 0.13);
  }, { mix: 0.58, time: 3.8, peak: 0.56, quality: 2 }));
  const SONG = [[69, 3], [70, 1], [69, 3.2], [null, 0.8], [67, 2], [70, 2], [75, 3], [74, 1], [74, 2], [72, 1], [70, 1], [67, 3], [null, 1], [70, 1], [69, 1], [67, 1], [64, 1], [65, 1.5], [62, 2, 0.8], [null, 0.5]];
  make('gardens-song', name => cycle(name, bars * bar, (o, at) => flute(o, at, timed(SONG, beat), 0.6), { mix: 0.6, time: 3.8, peak: 0.42, quality: 2 }));
}

// --- Se battre en ville : trois, trois, deux. Des tambours et des archets courts ---
{
  const beat = 60 / 138, bar = 4 * beat, bars = 16, half = beat / 2;
  // [basse, tierce] : ré, ré, si bémol, do, ré, fa, sol, la, puis la même marche, qui finit plus haut.
  const ROOTS = [[38, 3], [38, 3], [34, 4], [36, 4], [38, 3], [41, 4], [43, 3], [45, 4], [38, 3], [38, 3], [46, 4], [48, 4], [43, 3], [41, 4], [39, 4], [45, 4]];
  const RUN = [0, 0, 12, 0, 0, 7, 0, 'third'];
  make('blades', name => cycle(name, bars * bar, (o, at) => ROOTS.forEach(([root, third], i) => {
    const t = at + i * bar;
    RUN.forEach((step, n) => string(o, t + n * half, half * 0.8, root + (step === 'third' ? 12 + third : step), n % 3 === 0 && n < 7 ? 0.95 : 0.55, { rise: 0.008, fall: 0.07, bright: 0.17 }));
    for (const [n, v] of [[0, 1], [3, 0.72], [6, 0.85], ...(i % 4 === 3 ? [[5, 0.5], [7, 0.75]] : [])]) drum(o, t + n * half, v);
    for (const [n, v] of [[2, 0.35], [4, 0.75], [5, 0.25]]) drum(o, t + n * half + human(0.004), v * 0.7, 0.55);
    for (let n = 0; n < 8; n++) strike(o, t + n * half, [[2100, 0.4, 0.012], [3400, 0.3, 0.008]], n % 3 === 0 ? 0.16 : 0.07);
    if (i >= 8 || i % 2) for (const n of [3, 6]) pluck(o, t + n * half, root + 24 + third, 0.34, { soft: 0.6, seconds: 0.7 });
    string(o, t, bar, root + (root < 38 ? 12 : 0), 0.3, { rise: 0.02, fall: 0.3, bright: 0.12 });
  }), { mix: 0.2, time: 1.3, peak: 0.78, quality: 2 }));
  // Les quatre notes du Dies irae, lancées comme un appel, puis poussées vers le haut.
  const CALL = [[65, 3], [64, 1], [65, 2], [62, 2], [65, 2], [70, 2], [67, 3], [null, 1], [69, 3], [65, 1], [72, 3], [69, 1], [70, 2], [74, 2], [73, 3], [null, 1],
    [77, 3], [76, 1], [77, 2], [74, 2], [74, 2], [70, 2], [72, 2], [76, 2], [74, 3], [70, 1], [72, 2], [69, 2], [70, 2], [67, 2], [73, 3.4], [null, 0.6]];
  make('blades-high', name => cycle(name, bars * bar, (o, at) => {
    viol(o, at, timed(CALL, beat), 0.95, { vibrato: 0.006 });
    ROOTS.forEach(([root, third], i) => {
      const t = at + i * bar, top = root + (root < 40 ? 24 : 12), chord = [top, top + third, top + 7, top + 12];
      for (let n = 0; n < 16; n++) string(o, t + n * half / 2, half * 0.4, chord[[0, 1, 2, 3, 2, 1][(n + i) % 6]], n % 6 === 0 ? 0.42 : 0.26, { rise: 0.005, fall: 0.04, bright: 0.3 });
      if (i % 4 === 0) { for (const m of [50, 57, 62]) voice(o, t, bar * 1.6, m, 0.3, { rise: 0.04, fall: 1.2 }); bell(o, t, 50, 0.3); }
      if (i % 4 === 3) for (let n = 0; n < 6; n++) drum(o, t + bar * 0.625 + n * half / 2, 0.35 + n * 0.1, 0.75);
    });
  }, { mix: 0.3, time: 1.9, peak: 0.72, quality: 2 }));
}

// --- Se battre parmi les tombes : une valse à qui il manque un temps ---
{
  const beat = 60 / 170, phrase = 11 * beat;
  // Quatre mesures par phrase : trois temps, trois temps, trois temps, deux temps.
  const BARS = [[0, 3], [3, 3], [6, 3], [9, 2]];
  const CHORDS = [[38, 57, 62, 65], [43, 55, 58, 62], [33, 55, 61, 64], [38, 57, 62, 65], [34, 53, 58, 62], [41, 53, 57, 60], [39, 55, 58, 63], [33, 55, 61, 64]];
  make('waltz', name => cycle(name, CHORDS.length * phrase, (o, at) => CHORDS.forEach(([root, ...chord], i) => BARS.forEach(([from, count], k) => {
    const t = at + i * phrase + from * beat, low = k % 2 ? root + 7 : root;
    string(o, t, beat * 1.5, low < 36 ? low + 12 : low, 0.95, { rise: 0.012, fall: 0.2, bright: 0.14 });
    drum(o, t, k === 0 ? 1 : 0.7);
    for (let n = 1; n < count; n++) {
      chord.forEach((m, c) => pluck(o, t + n * beat + c * 0.007, m, 0.3, { soft: 0.55, seconds: 0.55 }));
      string(o, t + n * beat, beat * 0.4, chord[1], 0.3, { rise: 0.008, fall: 0.06, bright: 0.2 });
      drum(o, t + n * beat, 0.32, 0.5);
    }
    // Le pas qui manque : un raclement, et la danse repart trop tôt.
    if (count === 2) { crunch(o, t + beat * 1.5, 0.08, 2600, 0.35); drum(o, t + beat * 1.5, 0.4, 0.62); }
  })), { mix: 0.26, time: 1.7, peak: 0.76, quality: 2 }));
  const DANCE = [
    [[74, 2], [77, 1], [76, 1], [74, 1], [73, 1], [74, 2], [69, 1], [65, 1], [69, 1]],
    [[70, 2], [74, 1], [79, 2], [77, 1], [75, 1], [74, 1], [72, 1], [70, 2]],
    [[69, 2], [73, 1], [76, 2], [79, 1], [77, 1], [76, 1], [73, 1], [69, 2]],
    [[74, 3], [77, 1], [76, 1], [74, 1], [69, 3], [62, 1], [65, 1]],
    [[70, 2], [74, 1], [77, 2], [82, 1], [81, 1], [79, 1], [77, 1], [74, 2]],
    [[72, 2], [77, 1], [81, 3], [79, 1], [77, 1], [76, 1], [72, 2]],
    [[75, 2], [79, 1], [82, 2], [79, 1], [75, 1], [74, 1], [75, 1], [70, 2]],
    [[69, 1], [73, 1], [76, 1], [79, 1], [77, 1], [76, 1], [73, 3], [69, 1], [73, 1]],
  ];
  make('waltz-high', name => cycle(name, CHORDS.length * phrase, (o, at) => {
    viol(o, at, timed(DANCE.flat(), beat), 0.9, { vibrato: 0.006 });
    CHORDS.forEach(([root, ...chord], i) => {
      const t = at + i * phrase;
      bell(o, t, root + 24, 0.24);
      for (const m of chord) voice(o, t, phrase * 0.62, m, 0.24, { rise: 0.05, fall: 1.1, dark: 0.95 });
      for (const b of [3, 6]) chime(o, t + b * beat, chord[2] + 24, 0.16);
      whoosh(o, t + 9 * beat, 2 * beat, 400, 1900, 0.3, 1.4, p => p ** 2);
      for (const b of [1, 2, 4, 5, 7, 8, 10]) drum(o, t + b * beat, 0.4, 0.8);
    });
  }, { mix: 0.36, time: 2.3, peak: 0.72, quality: 2 }));
}
