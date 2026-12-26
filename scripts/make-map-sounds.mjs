// Fabrique les sons de la carte : les pas selon le sol, ses gestes, l'air de chaque lieu, ce qu'on y entend au loin, les veilleurs.
// Bruits du corps, de la nature et des objets : de vrais enregistrements libres de droits (`art/sounds/SOURCES.md`). Musique, voix de l'au-delà, vent : calculés.
// Usage : node scripts/make-map-sounds.mjs [noms…]   (ffmpeg doit être installé)
import { mkdirSync } from 'node:fs';
import { add, bed, bell, chime, crunch, cycle, lay, OUT, random, RATE, recipes, sound, string, TAU, thump, voice, wash, whoosh } from './synth.mjs';

mkdirSync(OUT, { recursive: true });
const make = recipes('m-');
/** Un son que le jeu place à gauche ou à droite : un seul canal, deux fois moins de mémoire. */
const spot = (name, seconds, draw, options) => sound(name, seconds, draw, { ...options, spot: true });

// --- Les pas : un sol, plusieurs versions. De vraies semelles, puis ce que le sol répond ---
/** Un passage d'enregistrement : [fichier, début, durée] en secondes. */
const WALK = [['step-concrete', 0, 0.34], ['step-stone', 0, 0.42], ['step-tile', 0, 0.36], ['step-concrete', 0.37, 0.4], ['step-heels', 0, 0.4]];
for (const [i, k] of [[1, 0.94], [2, 0.88], [3, 0.92], [4, 0.9], [5, 0.84]]) {
  const [file, from, seconds] = WALK[i - 1];
  // En marchant, le talon puis la pointe : c'est l'enregistrement qui les porte.
  make(`stone${i}`, name => spot(name, 0.6, o => {
    lay(o, 0, file, 0.8, { rate: k, from, seconds, cut: [70, i === 5 ? 3400 : 7000], fall: 0.08 });
    lay(o, 0.004, `footstep0${[0, 5, 7, 8, 5][i - 1]}`, 0.3, { rate: k, cut: [60, 1800], fall: 0.06 });
  }, { wet: 0.18, time: 0.9, peak: 0.6, loud: -33 }));
  if (i > 4) continue;
  // La pierre du quai : une pellicule d'eau claque, puis retombe.
  make(`wet${i}`, name => spot(name, 0.7, o => {
    lay(o, 0, file, 0.55, { rate: k, from, seconds, cut: [70, 4500], fall: 0.08 });
    lay(o, 0, ['step-puddle', 'step-mud', 'step-puddle', 'splash-plunge'][i - 1], 0.42, { rate: 1.05 * k + 0.02 * i, from: [0.05, 0.02, 0.17, 0.24][i - 1], seconds: 0.36, cut: [350, 9000], rise: 0.01, shape: p => (1 - p) ** 1.1 });
  }, { wet: 0.16, time: 0.8, peak: 0.6, loud: -33 }));
  // Des planches au-dessus du vide : elles sonnent creux, et l'une d'elles grince.
  make(`wood${i}`, name => spot(name, 0.7, o => {
    const plank = i % 2 ? ['step-wood', 0, 0.36] : ['step-floorboard', 0.07, 0.4];
    lay(o, 0, plank[0], 0.8, { rate: k + 0.02 * i, from: plank[1], seconds: plank[2], cut: [60, 7000], fall: 0.08 });
    if (i > 2) lay(o, 0.1, 'swing-creak', 0.1, { rate: 1.25 * k, from: i === 3 ? 0.02 : 2.75, seconds: 0.4, cut: [300, 5000], rise: 0.04, fall: 0.12 });
  }, { wet: 0.1, time: 0.5, peak: 0.6, loud: -32 }));
  // L'herbe et les feuilles mortes : presque pas de talon.
  make(`grass${i}`, name => spot(name, 0.6, o => {
    lay(o, 0, i % 2 ? 'step-grass' : 'step-leaves', 0.6, { rate: 0.8 * k + 0.05 * i, seconds: 0.45, cut: [220, 7500], rise: 0.035, shape: p => (1 - p) ** 0.9 });
    lay(o, 0.02, 'step-lawn', 0.16, { rate: 0.8 * k, seconds: 0.2, cut: [70, 900], rise: 0.01, fall: 0.1 });
    lay(o, 0.04, `leaves-${[1, 3, 5, 1][i - 1]}`, 0.16, { rate: k, from: 0.12 * i, seconds: 0.4, cut: [900, 9000], rise: 0.05, fall: 0.25 });
    if (i === 4) lay(o, 0.05, 'step-twigs', 0.16, { from: 0.4, seconds: 0.12, cut: [600, 8000] });
  }, { wet: 0.04, time: 0.3, peak: 0.6, loud: -34 }));
}
// En courant, le pied tombe presque à plat : un seul choc, plus lourd, celui d'un corps qui retombe. Puis la pointe pousse.
for (const [i, k] of [[1, 0.95], [2, 1], [3, 0.87]]) {
  const [file, from, seconds] = [['step-tile', 0.1, 0.27], ['step-concrete', 0.13, 0.22], ['step-tile', 0.68, 0.24]][i - 1];
  const flat = (o, v, bright = 7000) => { lay(o, 0, file, v, { rate: 0.92 * k, from, seconds, cut: [60, bright], fall: 0.09 }); lay(o, 0, 'land-dirt', v * 0.6, { rate: 0.8 * k, from: 0.03, seconds: 0.25, cut: [50, 1500], fall: 0.1 }); };
  make(`runStone${i}`, name => spot(name, 0.6, o => { flat(o, 0.8); lay(o, 0.01, 'step-gravel', 0.1, { rate: 1.1 * k, from: 0.06 * i, seconds: 0.14, cut: [900, 8000], rise: 0.01, fall: 0.08 }); }, { wet: 0.16, time: 0.9, peak: 0.6, loud: -29 }));
  make(`runWet${i}`, name => spot(name, 0.7, o => { flat(o, 0.6, 4000); lay(o, 0, ['step-puddle', 'splash-small', 'step-mud'][i - 1], [0.6, 0.3, 0.55][i - 1], { rate: 1.1 * k, from: [0.05, 0, 0.18][i - 1], seconds: 0.42, cut: [350, 9000], rise: 0.006, shape: p => (1 - p) ** 1.1 }); }, { wet: 0.16, time: 0.8, peak: 0.6, loud: -29 }));
  make(`runWood${i}`, name => spot(name, 0.7, o => { lay(o, 0, 'land-wood', 0.7, { rate: 0.9 * k, from: 0.02, seconds: 0.3, cut: [55, 5000], fall: 0.1 }); lay(o, 0, 'step-floorboard', 0.45, { rate: 0.95 * k, from: 0.06, seconds: 0.3, cut: [250, 7000], fall: 0.1 }); if (i === 2) lay(o, 0.1, 'swing-creak', 0.1, { rate: 1.15, from: 2.75, seconds: 0.4, cut: [250, 4500], rise: 0.04, fall: 0.12 }); }, { wet: 0.1, time: 0.6, peak: 0.6, loud: -28.5 }));
  make(`runGrass${i}`, name => spot(name, 0.6, o => { lay(o, 0, 'land-grass', 0.42, { rate: 0.85 * k, from: 0.03, seconds: 0.24, cut: [55, 1200], rise: 0.008, fall: 0.1 }); lay(o, 0, i === 2 ? 'step-leaves' : 'step-grass', 0.55, { rate: 0.95 * k, seconds: 0.36, cut: [250, 8500], rise: 0.025, fall: 0.18 }); lay(o, 0.02, `leaves-${[3, 5, 1][i - 1]}`, 0.22, { rate: k, from: 0.1 * i, seconds: 0.36, cut: [700, 9500], rise: 0.02, shape: p => (1 - p) ** 1.3 }); }, { wet: 0.04, time: 0.3, peak: 0.6, loud: -30 }));
  if (i > 2) continue;
  make(`pushStone${i}`, name => spot(name, 0.35, o => { lay(o, 0, 'step-gravel', 0.4, { rate: 1.2 * k, from: 0.13 * i - 0.1, seconds: 0.16, cut: [500, 7000], rise: 0.02, shape: p => 1 - p }); lay(o, 0, 'step-heels', 0.3, { rate: 1.1 * k, from: 0.14, seconds: 0.12, cut: [250, 3500], rise: 0.01, fall: 0.06 }); }, { wet: 0.12, time: 0.6, peak: 0.6, loud: -38 }));
  make(`pushWet${i}`, name => spot(name, 0.45, o => lay(o, 0, i === 1 ? 'step-mud' : 'step-puddle', 0.6, { rate: 1.25 * k, from: i === 1 ? 0.28 : 0.2, seconds: 0.3, cut: [500, 9000], rise: 0.03, shape: p => 1 - p }), { wet: 0.12, time: 0.6, peak: 0.6, loud: -38 }));
  make(`pushWood${i}`, name => spot(name, 0.35, o => lay(o, 0, 'step-wood', 0.5, { rate: 1.2 * k + 0.1 * i, from: 0.25, seconds: 0.12, cut: [180, 4000], rise: 0.01, fall: 0.05 }), { wet: 0.08, time: 0.4, peak: 0.6, loud: -38 }));
  make(`pushGrass${i}`, name => spot(name, 0.45, o => lay(o, 0, i === 1 ? 'step-leaves' : 'step-grass', 0.6, { rate: 1.25 * k, from: 0.12, seconds: 0.3, cut: [800, 9000], rise: 0.04, shape: p => (1 - p) ** 1.2 }), { wet: 0.03, time: 0.3, peak: 0.6, loud: -38 }));
  // La semelle qui racle quand il freine ou tourne court : du gravier entraîné, puis l'appui.
  make(`brake${i}`, name => spot(name, 0.6, o => { lay(o, 0, 'step-gravel', 0.6, { rate: 0.72 * k, cut: [250, 6500], rise: 0.03, fall: 0.2 }); lay(o, 0.06, 'leather-grab', 0.25, { rate: 0.75 * k, from: 0.08, cut: [200, 4000], rise: 0.04, fall: 0.12 }); lay(o, 0.1, 'land-soft', 0.35, { rate: 0.8 * k, cut: [80, 2200], rise: 0.02 }); }, { wet: 0.16, time: 0.7, peak: 0.6, loud: -30 }));
}
// --- Le corps en marche ---
for (const [i, k] of [[1, 1], [2, 0.92], [3, 1.07]]) {
  // L'étoffe qui suit le pas ; en course, la cape claque.
  make(`cloth${i}`, name => spot(name, 0.6, o => { lay(o, 0, 'cloth-rustle', 0.6, { rate: 0.85 * k, from: 0.06 + 0.17 * (i - 1), seconds: 0.36, cut: [250, 6000], rise: 0.05, fall: 0.18 }); lay(o, 0.04, 'leather-grab', 0.16, { rate: 0.85 * k, from: 0.08, cut: [250, 4000], rise: 0.04, fall: 0.12 }); }, { wet: 0.05, time: 0.3, peak: 0.6, loud: -27 }));
  make(`cape${i}`, name => spot(name, 0.7, o => { lay(o, 0, ['swipe-cloth', 'whoosh-cloth', 'swipe-velvet'][i - 1], 0.6, { rate: 0.9 * k, seconds: 0.5, cut: [90, 5000], rise: 0.04, fall: 0.18 }); lay(o, 0.08, 'cloth-flag', 0.35, { rate: 0.95 * k, from: 0.16 + 0.2 * i, seconds: 0.3, cut: [200, 6000], rise: 0.03, fall: 0.14 }); }, { wet: 0.08, time: 0.4, peak: 0.6, loud: -27 }));
  // L'anse de la lanterne qui grince, et son verre qui tremble.
  make(`lantern${i}`, name => spot(name, 0.8, o => {
    lay(o, 0, 'creak3', 0.2, { rate: 1.35 * k, cut: [900, 8000], rise: 0.04, fall: 0.08 });
    lay(o, 0.06 + 0.015 * i, 'metalLatch', 0.5, { rate: 0.85 * k, cut: [900, 10000] });
    lay(o, 0.09 + 0.015 * i, 'glass-tap', 0.14, { rate: 0.85 * k, seconds: 0.2, cut: [900, 8000], fall: 0.1 });
  }, { wet: 0.14, time: 0.7, peak: 0.6, loud: -31 }));
  // Il souffle, quand il a couru longtemps : il expire, puis reprend l'air.
  make(`breath${i}`, name => spot(name, 1.2, o => lay(o, 0, 'breath-pant', 1, { rate: 1.24 * k ** 0.5, from: [0, 1.38, 2.82][i - 1], seconds: 1.26, cut: [240, 6000], rise: 0.05, fall: 0.2 }), { wet: 0.05, time: 0.3, peak: 0.6, loud: -27 }));
}

// --- Ses mains, son genou : les instants de `kindling.ts` ---
for (const [i, k] of [[1, 1], [2, 0.92]]) {
  make(`kneel${i}`, name => spot(name, 1.1, o => { lay(o, 0, 'cloth-rustle', 0.55, { rate: 0.75 * k, from: 0.06, cut: [160, 5500], rise: 0.08, fall: 0.25 }); lay(o, 0.2, 'leather-grab', 0.3, { rate: 0.65 * k, from: 0.08, cut: [150, 3500], rise: 0.05, fall: 0.15 }); lay(o, 0.1, 'swipe-velvet', 0.25, { rate: 0.9 * k, seconds: 0.5, cut: [90, 2500], rise: 0.08, fall: 0.2 }); }, { wet: 0.08, time: 0.4, peak: 0.6, loud: -27 }));
  make(`knee${i}`, name => spot(name, 0.5, o => { lay(o, 0, `impactSoft_medium_00${i}`, 0.8, { rate: 0.8 * k, cut: [50, 2200] }); lay(o, 0, 'land-soft', 0.4, { rate: 0.75 * k, cut: [70, 3000] }); lay(o, 0.03, 'step-gravel', 0.12, { rate: 0.9 * k, seconds: 0.2, cut: [700, 7000], rise: 0.01, fall: 0.08 }); }, { wet: 0.14, time: 0.7, peak: 0.6, loud: -32 }));
  // La cire contre la pierre, puis dans la paume.
  make(`wax${i}`, name => spot(name, 0.6, o => { lay(o, 0, `impactGeneric_light_00${i}`, 0.45, { rate: 1.15 * k, cut: [250, 5500] }); lay(o, 0.04, 'handleSmallLeather2', 0.4, { rate: 1.1 * k, cut: [300, 6000], rise: 0.02, fall: 0.1 }); lay(o, 0.2, `cloth${i === 1 ? 4 : 1}`, 0.2, { rate: 1.1 * k, cut: [300, 5000], rise: 0.05, fall: 0.15 }); }, { wet: 0.12, time: 0.6, peak: 0.6, loud: -31 }));
  // La mèche prend à la lanterne : la flamme souffle, puis grésille.
  make(`wick${i}`, name => spot(name, 1.5, o => {
    lay(o, 0, 'fire-whoosh', 0.5, { rate: 1.35 * k, seconds: 0.9, cut: [90, 2600], rise: 0.1, fall: 0.4 });
    lay(o, 0.04, 'match-light', 0.5, { rate: 0.85 * k, from: 0.34, seconds: 0.95, cut: [200, 7500], rise: 0.2, fall: 0.6 });
    lay(o, 0.02, 'lighter-4', 0.4, { rate: 0.8 * k, cut: [60, 1800], rise: 0.03, fall: 0.2 });
    chime(o, 0.12, i === 1 ? 81 : 86, 0.07);
  }, { wet: 0.24, time: 1.4, peak: 0.6, loud: -27 }));
  make(`set${i}`, name => spot(name, 0.6, o => { lay(o, 0, `impactGeneric_light_00${i + 2}`, 0.6, { rate: 0.9 * k, cut: [120, 4000] }); lay(o, 0.004, 'porcelain-1', 0.25, { rate: 0.7 * k, cut: [300, 3500] }); lay(o, 0.07, 'handleSmallLeather', 0.14, { rate: 1.2 * k, from: 0.1, cut: [400, 5000], rise: 0.02 }); }, { wet: 0.24, time: 1.2, peak: 0.6, loud: -31 }));
}
// Interrompu, il laisse tomber la bougie : elle rebondit, puis roule.
make('drop', name => spot(name, 1.3, o => {
  for (const [t, v, r] of [[0, 1, 1], [0.17, 0.5, 1.1], [0.28, 0.3, 1.18], [0.36, 0.18, 1.22]]) lay(o, t, `impactGeneric_light_00${Math.round(t * 10)}`, v, { rate: r, cut: [180, 5000] });
  for (let n = 0; n < 9; n++) lay(o, 0.44 + n * 0.055 + n * n * 0.003, 'impactGeneric_light_001', 0.13 * (1 - n / 10), { rate: 1.3 + 0.2 * random(), cut: [350, 4000] });
}, { wet: 0.2, time: 1, peak: 0.6, loud: -29 }));
// Pousser : la paume sur le bois, puis l'effort.
make('palm', name => spot(name, 1.2, o => { lay(o, 0, 'impactSoft_heavy_001', 0.7, { rate: 0.8, cut: [60, 2500] }); lay(o, 0.004, 'impactWood_heavy_002', 0.45, { rate: 0.5, cut: [45, 900] }); lay(o, 0.09, 'impactSoft_medium_003', 0.4, { rate: 0.85, cut: [60, 2500] }); }, { wet: 0.45, time: 2.2, peak: 0.6, loud: -33 }));
for (const [i, k] of [[1, 0.86], [2, 0.8]]) make(`heave${i}`, name => spot(name, 0.9, o => { lay(o, 0, i === 1 ? 'breath-2' : 'gasp-2', 0.8, { rate: k, seconds: 0.45, cut: [140, 4200], rise: 0.05, fall: 0.2 }); lay(o, 0.05, 'cloth3', 0.25, { rate: 0.75, cut: [120, 3000], rise: 0.08, fall: 0.2 }); }, { wet: 0.14, time: 0.8, peak: 0.6, loud: -23 }));

// --- Les veilleuses, la grille, les portes de la cathédrale ---
// La rue répond : les fenêtres s'allument l'une après l'autre, sur l'accord de la nuit.
make('windows', name => sound(name, 4.6, o => {
  [62, 69, 74, 77, 81, 86, 89].forEach((m, n) => { const t = 0.12 + n * 0.32; chime(o, t, m, 0.42 - n * 0.025); lay(o, t - 0.05, 'match-light', 0.09, { rate: 1.1 + 0.05 * n, from: 0.17, seconds: 0.6, cut: [500, 6000], rise: 0.06, fall: 0.3 }); });
  for (const m of [50, 57, 62]) voice(o, 0.5, 3.6, m, 0.1, { rise: 1.4, fall: 1.8, dark: 0.75 });
}, { mix: 0.5, time: 2.8, peak: 0.42 }));
// L'autel prend feu d'un coup : cent bougies, et l'accord qu'elles gardaient.
make('altar', name => sound(name, 5, o => {
  lay(o, 0, 'match-light', 0.8, { rate: 0.55, from: 0.17, seconds: 1.1, cut: [120, 6000], rise: 0.12, fall: 0.9 });
  lay(o, 0, 'lighter-4', 0.8, { rate: 0.5, cut: [45, 1200], rise: 0.04, fall: 0.4 });
  for (let n = 0; n < 12; n++) lay(o, 0.1 + n * 0.09 + random() * 0.05, 'match-light', 0.12, { rate: 0.9 + random() * 0.5, from: 0.17, seconds: 0.5, cut: [400, 7000], rise: 0.05, fall: 0.25 });
  for (const [m, v] of [[38, 0.3], [50, 0.24], [57, 0.2], [65, 0.14], [69, 0.1]]) voice(o, 0.15, 4, m, v, { rise: 0.9, fall: 2.2, dark: 0.85 });
  [74, 81, 86].forEach((m, n) => chime(o, 0.35 + n * 0.16, m, 0.2));
}, { mix: 0.5, time: 3.2, peak: 0.5 }));
// La grille fermée : il la secoue, la chaîne répond.
make('locked', name => spot(name, 1.3, o => {
  for (const [t, v] of [[0, 1], [0.16, 0.6], [0.29, 0.35]]) { lay(o, t, `impactMetal_medium_00${Math.round(t * 10)}`, 0.6 * v, { rate: 0.6, cut: [90, 6000], fall: 0.1 }); lay(o, t + 0.015, 'chain-2', 0.35 * v, { rate: 0.6, cut: [500, 9000], fall: 0.15 }); }
  lay(o, 0, 'gate-metal', 0.45, { rate: 0.9, from: 0.46, seconds: 0.9, cut: [100, 6000], fall: 0.4 });
}, { wet: 0.3, time: 1.5, peak: 0.6, loud: -23 }));
// La grille s'ouvre en 3,2 s (`main.ts`) : le verrou, le fer qui frotte sur ses gonds, puis elle bute.
make('gate', name => sound(name, 5, o => {
  lay(o, 0, 'unlock-3', 0.5, { rate: 0.55, cut: [150, 7000] });
  lay(o, 0.05, 'impactMetal_heavy_001', 0.45, { rate: 0.6, cut: [70, 5000] });
  lay(o, 0.22, 'gate-2', 0.75, { rate: 1.05, cut: [70, 7000], rise: 0.15, fall: 0.5 });
  lay(o, 0.3, 'gate-3', 0.3, { rate: 0.8, seconds: 2.35, cut: [90, 6000], rise: 0.4, shape: p => Math.sin(Math.PI * p) ** 0.7 });
  // Les gonds : une porte qui grince, plus lente.
  lay(o, 0.35, 'door-creak', 0.4, { rate: 0.62, seconds: 1.4, cut: [160, 5000], rise: 0.15, fall: 0.5 });
  lay(o, 2.3, 'door-creak', 0.26, { rate: 0.66, from: 2.12, seconds: 0.6, cut: [160, 5000], rise: 0.12, fall: 0.3 });
  lay(o, 3.2, 'gate-metal', 0.8, { rate: 0.7, from: 0.46, seconds: 1.2, cut: [45, 5500], fall: 0.6 });
  lay(o, 3.2, 'impactMetal_heavy_003', 0.5, { rate: 0.5, cut: [45, 5500] });
  lay(o, 3.21, 'clang-3', 0.35, { rate: 0.5, seconds: 0.9, cut: [60, 3000], fall: 0.5 });
  lay(o, 3.27, 'chain-4', 0.18, { rate: 0.6, cut: [500, 9000], fall: 0.2 });
}, { wet: 0.38, time: 2.4, peak: 0.6 }));
// Les portes de la cathédrale : deux battants énormes, puis la nef qui souffle derrière et son chœur. Elles s'ouvrent en 1,9 s.
make('doors', name => sound(name, 5.6, o => {
  lay(o, 0, 'impactWood_heavy_000', 0.8, { rate: 0.42, cut: [35, 2500] });
  lay(o, 0.03, 'lever-2', 0.4, { rate: 0.45, cut: [120, 5000] });
  lay(o, 0.05, 'door-opening', 0.55, { rate: 0.72, seconds: 1.4, cut: [55, 4000], rise: 0.08, fall: 0.5 });
  // Deux battants, deux paires de gonds : le même grincement à deux tailles.
  lay(o, 0.12, 'door-creak', 0.42, { rate: 0.5, seconds: 0.92, cut: [90, 3800], rise: 0.2, fall: 0.5 });
  lay(o, 0.42, 'door-creak', 0.32, { rate: 0.4, from: 0.3, seconds: 0.6, cut: [90, 3200], rise: 0.25, fall: 0.5 });
  lay(o, 0.1, 'gate-2', 0.5, { rate: 0.75, seconds: 1.7, cut: [40, 380], rise: 0.3, fall: 0.6 });
  lay(o, 1.95, 'impactWood_heavy_003', 0.75, { rate: 0.38, cut: [35, 1600] });
  lay(o, 2.02, 'impactWood_heavy_004', 0.45, { rate: 0.42, cut: [35, 1600] });
  whoosh(o, 0.4, 3.4, 130, 420, 0.5, 0.8);
  for (const [m, v] of [[26, 0.36], [38, 0.24]]) string(o, 0.5, 4.4, m, v, { rise: 1.6, fall: 2 });
  for (const [m, v] of [[50, 0.2], [57, 0.18], [62, 0.16], [65, 0.12], [69, 0.08]]) voice(o, 0.5, 4.4, m, v, { rise: 1.7, fall: 2, dark: 0.85 });
}, { wet: 0.75, time: 3.8, peak: 0.66 }));

// --- Un veilleur errant réagit ---
// Il l'a vue : il prend une grande bouffée d'air, et sa lanterne tremble.
make('noticed', name => spot(name, 1.8, o => {
  lay(o, 0, 'gasp-1', 0.8, { rate: 0.62, cut: [90, 3800], rise: 0.12, fall: 0.3 });
  lay(o, 0.22, 'metalPot3', 0.22, { rate: 0.8, cut: [300, 5000], fall: 0.3 });
  lay(o, 0.3, 'chain-4', 0.14, { rate: 0.6, cut: [600, 8000], fall: 0.2 });
  for (const m of [38, 39]) string(o, 0.12, 1.2, m, 0.3, { rise: 0.3, fall: 0.7 });
}, { wet: 0.34, time: 1.9, peak: 0.6, loud: -21.5 }));
// Il renonce : il expire, sa robe retombe.
make('lost', name => spot(name, 1.9, o => { lay(o, 0, 'breath-3', 0.8, { rate: 0.58, from: 2.38, seconds: 0.72, cut: [110, 2600], rise: 0.25, fall: 0.6 }); lay(o, 0.5, 'cloth3', 0.4, { rate: 0.6, cut: [90, 3000], rise: 0.12, fall: 0.3 }); lay(o, 0.8, 'chain-4', 0.05, { rate: 0.6, cut: [600, 6000], rise: 0.05, fall: 0.2 }); }, { wet: 0.34, time: 1.9, peak: 0.6, loud: -23.5 }));
// Il fond : la flamme s'étouffe, la cire coule, ce qu'il portait tombe.
make('melt', name => spot(name, 3.2, o => {
  lay(o, 0, 'hiss-2', 0.45, { rate: 0.45, cut: [300, 6000], rise: 0.02, fall: 0.3 });
  lay(o, 0.05, 'match-light', 0.3, { rate: 0.5, from: 0.17, seconds: 0.7, cut: [150, 5000], rise: 0.1, fall: 0.9 });
  for (const [t, f, r, v] of [[0.35, 'bubbles-2', 0.42, 0.4], [0.9, 'bubbles-5', 0.4, 0.3], [1.35, 'bubbles-3', 0.4, 0.26], [1.8, 'pop-1', 0.45, 0.2], [2.1, 'pop-2', 0.4, 0.12]]) lay(o, t, f, v, { rate: r, cut: [60, 2600], rise: 0.02, fall: 0.08 });
  lay(o, 0.5, 'cloth3', 0.6, { rate: 0.5, cut: [60, 2500], rise: 0.15, fall: 0.4 });
  lay(o, 1.15, 'metalPot3', 0.5, { rate: 0.62, cut: [120, 6000], fall: 0.4 });
  lay(o, 1.5, 'chain-3', 0.16, { rate: 0.55, cut: [500, 8000], fall: 0.4 });
  let phase = 0;
  add(o, 0, 2.2, (t, p) => { phase += (TAU * (164 * 2 ** (-1.1 * p) * (1 + 0.006 * Math.sin(TAU * 5 * t)))) / RATE; return (Math.sin(phase) + 0.4 * Math.sin(2 * phase) + 0.25 * Math.sin(3 * phase)) * 0.14 * Math.sin(Math.PI * p ** 0.6); });
}, { wet: 0.4, time: 2.2, peak: 0.6, loud: -22 }));

// --- L'air de chaque lieu : des boucles ---
// La houle au large, puis des vagues ralenties, donc plus grosses, et l'eau qui claque sous les pierres.
make('sea', name => cycle(name, 17, (o, at) => {
  bed(o, at, 17, 'waves-sand', 0.2, { piece: 5.6, rate: 0.7, cut: [60, 1100] });
  for (const [t, n, r, v] of [[0.2, 1, 0.66, 0.75], [4.6, 3, 0.52, 0.42], [7.4, 4, 0.62, 0.8], [11.4, 2, 0.5, 0.4], [13.6, 1, 0.74, 0.6]]) lay(o, at + t, `ocean_wave-${n}`, v, { rate: r, cut: [55, 5200], rise: 0.7, fall: 1.1 });
  for (const [t, f, r, v] of [[2.6, 'bubbles-1', 0.55, 0.11], [6.3, 'swim-1', 0.6, 0.1], [9.9, 'bubbles-1', 0.62, 0.13], [13.1, 'swim-1', 0.52, 0.08], [15.2, 'splash-4', 0.6, 0.1]]) lay(o, at + t, f, v, { rate: r, seconds: 1.8, cut: [90, 2600], rise: 0.05, fall: 0.3 });
}, { peak: 0.6, loud: -22.5, wet: 0.18, time: 1.4, quality: 1 }));
// Une eau presque immobile, qui clapote contre ses murs.
make('canal', name => cycle(name, 13, (o, at) => {
  bed(o, at, 13, 'stream-brook', 0.12, { piece: 4, rate: 0.65, cut: [140, 1900] });
  for (const [t, f, r, v, s] of [[0.6, 'bubbles-1', 0.62, 0.42, 2.2], [3.1, 'pour-2', 0.55, 0.2, 1.4], [5.4, 'swim-1', 0.6, 0.26, 0.9], [7, 'bubbles-1', 0.7, 0.36, 3], [10.2, 'pour-2', 0.6, 0.18, 1.3], [11.5, 'bubbles-2', 0.6, 0.3, 0.5]]) lay(o, at + t, f, v, { rate: r, seconds: s, cut: [140, 3000], rise: 0.06, fall: 0.4 });
}, { peak: 0.6, loud: -23, wet: 0.4, time: 1.6, quality: 1 }));
// Les halles : un grand toit vide où l'air passe, une charpente qui travaille, une fuite.
make('halls', name => cycle(name, 15, (o, at) => {
  bed(o, at, 15, 'wind-window', 0.24, { piece: 5, rate: 0.8, cut: [60, 900] });
  wash(o, at, 15, p => [150 + 40 * Math.sin(TAU * p), 0.16 + 0.06 * Math.sin(TAU * p * 2)], 1.2);
  for (const [t, from, r, v] of [[1.8, 0.2, 0.36, 0.08], [7.9, 2.12, 0.45, 0.07], [12, 0.6, 0.4, 0.05]]) lay(o, at + t, 'door-creak', v, { rate: r, from, seconds: 0.6, cut: [70, 1600], rise: 0.3, fall: 0.5 });
  for (const [t, from] of [[4.4, 1.4], [10.7, 2.78]]) lay(o, at + t, 'drip-4', 0.12, { from, seconds: 0.2, rate: 0.7, cut: [200, 6000] });
}, { peak: 0.6, loud: -27, wet: 0.45, time: 2.6, quality: 1 }));
// Le vent de la nuit, dans les rues et sur la jetée.
make('wind', name => cycle(name, 14, (o, at) => { bed(o, at, 14, 'wind-window', 0.42, { piece: 5, rate: 0.9, cut: [60, 1500] }); bed(o, at, 14, 'wind-mountain', 0.16, { piece: 4.6, cut: [200, 3000] }); }, { peak: 0.6, loud: -22, wet: 0.1, time: 1.2, quality: 1 }));
// Les derniers grillons de l'automne, loin dans l'herbe.
make('crickets', name => cycle(name, 11, (o, at) => bed(o, at, 11, 'night-crickets', 0.4, { piece: 4.4, cut: [900, 7000] }), { peak: 0.5, loud: -28, wet: 0.2, time: 1, quality: 1 }));
// Le verger, le cloître : de vraies feuilles, remuées par bouffées.
make('leaves', name => cycle(name, 14, (o, at) => {
  wash(o, at, 14, p => [420 + 120 * Math.sin(TAU * p), 0.09 + 0.06 * Math.sin(TAU * p) ** 2], 0.7);
  for (let n = 0; n < 34; n++) { const p = (n + random() * 0.8) / 34, gust = 0.12 + Math.sin(TAU * p) ** 2; lay(o, at + p * 13.9, `leaves-${1 + Math.floor(random() * 5)}`, 0.2 * gust * (0.5 + 0.5 * random()), { rate: 0.7 + 0.4 * random(), cut: [500, 7000 + 4000 * gust], rise: 0.25, fall: 0.4 }); }
}, { peak: 0.6, loud: -26, wet: 0.12, time: 0.8, quality: 1 }));
// Les ruines et les tombes : le vent siffle entre les pierres, presque une voix.
make('ruins', name => cycle(name, 16, (o, at) => {
  bed(o, at, 16, 'wind-mountain', 0.26, { piece: 5.4, rate: 0.85, cut: [80, 2200] });
  wash(o, at, 16, p => [560 + 130 * Math.sin(TAU * p) + 60 * Math.sin(TAU * p * 3), 0.05 + 0.05 * Math.sin(TAU * p * 2)], 8);
  wash(o, at, 16, p => [830 + 150 * Math.sin(TAU * p + 2), 0.02 + 0.025 * Math.sin(TAU * p * 3 + 1) ** 2], 11);
  for (const [t, n, v] of [[2.4, 4, 0.05], [9.1, 2, 0.06]]) lay(o, at + t, `leaves-${n}`, v, { rate: 0.8, cut: [500, 7000], rise: 0.3, fall: 0.5 });
}, { peak: 0.6, loud: -24, wet: 0.4, time: 2.8, quality: 1 }));
// Au pied de la cathédrale : l'orgue tient une note derrière les portes, et la pierre vibre.
make('nave', name => cycle(name, 16, (o, at) => {
  for (const [t, m, v] of [[0, 26, 0.5], [0, 38, 0.32], [8, 33, 0.34], [8, 45, 0.14]]) string(o, at + t, 9, m, v, { rise: 2.2, fall: 2.4 });
  for (const [t, m] of [[1, 62], [5, 65], [9, 64], [13, 57]]) voice(o, at + t, 5, m, 0.1, { rise: 2, fall: 2.4, dark: 0.75 });
  wash(o, at, 16, () => [95, 0.4], 2);
}, { peak: 0.34, mix: 0.75, time: 4.4, quality: 1 }));
// Un veilleur, de près : sa flamme crépite, sa robe traîne sur les pavés, l'anse grince.
make('watcher', name => cycle(name, 6, (o, at) => {
  bed(o, at, 6, 'fire-small', 0.4, { piece: 3, cut: [160, 7000] });
  bed(o, at, 6, 'match-light', 0.12, { piece: 1.1, rate: 0.8, cut: [160, 2400] });
  for (const [t, f, r] of [[0, 'swipe-velvet', 0.8], [1.5, 'cloth-rustle', 0.55], [3, 'swipe-velvet', 0.72], [4.5, 'cloth-rustle', 0.6]]) {
    lay(o, at + t, f, 0.34, { rate: r, seconds: 0.62, cut: [110, 3200], rise: 0.2, fall: 0.35 });
    lay(o, at + t + 0.1, 'step-gravel', 0.09, { rate: 0.45, cut: [300, 4500], rise: 0.15, fall: 0.25 });
    lay(o, at + t + 0.62, 'creak3', 0.05, { rate: 0.95 + 0.06 * t, cut: [500, 5000], rise: 0.06, fall: 0.12 });
  }
  // Il respire, très lentement, derrière son visage de cire.
  for (const t of [0.5, 3.5]) lay(o, at + t, 'sigh-person', 0.16, { rate: 0.62, from: 0.12, seconds: 1, cut: [110, 1700], rise: 0.4, fall: 0.7 });
}, { peak: 0.6, loud: -22.5, wet: 0.16, time: 0.9, quality: 1 }));
// Il l'a vue : un cœur qui cogne, et des cordes qui ne se posent pas.
make('hunt', name => cycle(name, 60 / 104 * 16, (o, at) => {
  const beat = 60 / 104;
  for (let b = 0; b < 16; b++) { thump(o, at + b * beat, 74, 36, 0.3, 1); thump(o, at + (b + 0.34) * beat, 62, 32, 0.26, 0.62); }
  for (let b = 0; b < 64; b++) string(o, at + b * beat / 4, beat * 0.24, b < 32 ? 50 : 51, 0.2 + 0.1 * (b % 4 === 0), { rise: 0.012, fall: 0.06 });
  string(o, at, 8 * beat, 62, 0.13, { rise: 2, fall: 1 }); string(o, at + 8 * beat, 8 * beat, 63, 0.16, { rise: 2, fall: 1 });
  for (const b of [7, 15]) whoosh(o, at + b * beat, beat, 300, 1600, 0.35, 1.6, p => p ** 2);
}, { peak: 0.6, mix: 0.24, time: 1.5, quality: 2 }));

// --- Ce qu'on entend au loin, de temps en temps ---
const far = { wet: 0.24, time: 1.8 };
for (const i of [1, 2]) {
  // Un cordage qui se tend, une coque contre le quai, une charpente qui travaille.
  make(`rope${i}`, name => spot(name, 2.4, o => { lay(o, 0, 'swing-creak', 0.5, { rate: 0.72 + 0.08 * i, from: i === 1 ? 2.72 : 4.1, seconds: 0.9, cut: [140, 4000], rise: 0.06, fall: 0.2 }); lay(o, 0.1, 'leather-grab', 0.35, { rate: 0.4, cut: [120, 2600], rise: 0.15, fall: 0.3 }); }, { wet: 0.32, time: 1.2, peak: 0.6, loud: -26 }));
  make(`hull${i}`, name => spot(name, 1.8, o => { for (const [t, v] of i === 1 ? [[0, 1], [0.46, 0.5]] : [[0, 0.7], [0.27, 0.9], [0.9, 0.3]]) { lay(o, t, `impactWood_heavy_00${i}`, 0.7 * v, { rate: 0.55 + 0.04 * i, cut: [50, 1500] }); lay(o, t + 0.03, 'splash-4', 0.3 * v, { rate: 0.65, cut: [150, 2800], rise: 0.02 }); } }, { wet: 0.3, time: 1.2, peak: 0.6, loud: -32 }));
  make(`plop${i}`, name => spot(name, 1.1, o => { lay(o, 0, i === 1 ? 'splash-small' : 'water-plop', 0.8, { rate: 0.8, seconds: 0.6, cut: [150, 5000], rise: 0.004, fall: 0.2 }); if (i === 2) lay(o, 0.5, 'drip-drop', 0.3, { rate: 0.8 }); lay(o, 0.02, 'swim-1', 0.16, { rate: 0.85, from: 0.4, seconds: 0.4, cut: [400, 5000], rise: 0.03, fall: 0.2 }); }, { wet: 0.24, time: 1.3, peak: 0.6, loud: -26 }));
  make(`drip${i}`, name => spot(name, 1.8, o => { const cut = [180, 9000]; lay(o, 0, 'drip-4', 0.8, { from: i === 1 ? 1.4 : 2.78, seconds: 0.25, rate: 0.9, cut }); if (i === 1) lay(o, 0.78, 'drip-4', 0.4, { from: 4.15, seconds: 0.25, cut }); }, { wet: 0.42, time: 2.2, peak: 0.6, loud: -28 }));
  make(`beam${i}`, name => spot(name, 3, o => { lay(o, 0, 'door-creak', 0.5, { rate: i === 1 ? 0.5 : 0.42, from: i === 1 ? 2.12 : 0.25, seconds: 0.6, cut: [60, 2400], rise: 0.15, fall: 0.35 }); lay(o, 1.5, 'impactWood_heavy_001', 0.55, { rate: 0.6, cut: [50, 1800] }); lay(o, 1.52, 'twig_snap-2', 0.12, { rate: 0.6, from: 0.38, cut: [300, 5000] }); }, { wet: 0.32, time: 2, peak: 0.6, loud: -28 }));
  // Une chouette hulotte ; plus loin, une autre lui répond, plus grave.
  make(`owl${i}`, name => spot(name, 4, o => lay(o, 0, 'owl-2', 0.8, { rate: i === 1 ? 1 : 0.92, cut: [220, 2200], rise: 0.1, fall: 0.35 }), { ...far, peak: 0.6, loud: -23.5 }));
  // Un corbeau : un cri râpeux, répété.
  make(`crow${i}`, name => spot(name, 2.6, o => { if (i === 2) lay(o, 0, 'crow-caw', 0.8, { cut: [300, 7000], rise: 0.02, fall: 0.1 }); else for (const [t, r, v] of [[0, 1, 0.8], [0.7, 0.98, 0.7], [1.5, 1.02, 0.45]]) lay(o, t, 'crow-1', v, { rate: r, cut: [300, 7000], rise: 0.015, fall: 0.06 }); }, { ...far, peak: 0.6, loud: -25 }));
  // Des cailloux roulent d'un mur en ruine.
  make(`rubble${i}`, name => spot(name, 2, o => { lay(o, 0, `ice-${i === 1 ? 2 : 1}`, 0.6, { rate: 0.9, cut: [180, 5000], fall: 0.3 }); let t = 0.1; for (let n = 0; n < 7 + 3 * i; n++) { t += 0.04 + random() * 0.13; lay(o, t, `impactMining_00${n % 5}`, 0.4 * (1 - n / 18), { rate: 0.9 + random() * 0.5, seconds: 0.2, cut: [350, 6000], fall: 0.05 }); } }, { wet: 0.38, time: 1.6, peak: 0.6, loud: -28 }));
  // Une enseigne de fer qui balance.
  make(`sign${i}`, name => spot(name, 2.4, o => { lay(o, 0, 'creak2', 0.4, { rate: 0.78 + 0.08 * i, seconds: 0.42, cut: [300, 6000], rise: 0.05, fall: 0.2 }); lay(o, 1, 'gate-4', 0.3, { rate: 0.9 + 0.1 * i, from: 0.1, seconds: 0.7, cut: [400, 6000], rise: 0.1, fall: 0.3 }); lay(o, 0.68, 'metalPot2', 0.22, { rate: 0.8 + 0.08 * i, seconds: 0.35, cut: [250, 6000], fall: 0.2 }); }, { wet: 0.26, time: 1.6, peak: 0.6, loud: -26 }));
  // Une bouffée dans les feuilles mortes ; un volet mal fermé qui bat.
  make(`rustle${i}`, name => spot(name, 2.4, o => { lay(o, 0, `leaves-${i * 2}`, 0.6, { rate: 0.85, cut: [500, 9000], rise: 0.3, fall: 0.6 }); lay(o, 0.5, `leaves-${i * 2 + 1}`, 0.4, { rate: 0.8, cut: [500, 8000], rise: 0.25, fall: 0.5 }); }, { wet: 0.12, time: 0.9, peak: 0.6, loud: -28 }));
  make(`shutter${i}`, name => spot(name, 2.2, o => { lay(o, 0, 'door-creak', 0.2, { rate: 0.95, from: 2.12, seconds: 0.55, cut: [200, 4500], rise: 0.08, fall: 0.2 }); for (const [t, v] of i === 1 ? [[0.6, 1], [0.78, 0.4]] : [[0.5, 0.7], [1.2, 0.9], [1.34, 0.3]]) { lay(o, t, `impactPlank_medium_00${i}`, 0.6 * v, { rate: 0.7, cut: [80, 4000] }); lay(o, t, `impactWood_heavy_00${i}`, 0.35 * v, { rate: 0.85, cut: [60, 2500] }); } }, { wet: 0.26, time: 1.4, peak: 0.6, loud: -26 }));
  // Des voix derrière les portes : un accord, à peine.
  make(`choir${i}`, name => spot(name, 7, o => { for (const m of i === 1 ? [50, 57, 65] : [46, 53, 62]) voice(o, 0, 5.2, m, 0.3, { rise: 2, fall: 2.4, dark: 0.7 }); }, { mix: 0.85, time: 4.5, peak: 0.2 }));
}
// La mouette dort mal.
make('gull', name => spot(name, 3, o => { lay(o, 0, 'seagull-2', 0.7, { rate: 0.95, cut: [700, 8000], rise: 0.06, fall: 0.15 }); lay(o, 1.5, 'seagull-4', 0.4, { rate: 0.92, cut: [700, 8000], rise: 0.06, fall: 0.15 }); }, { ...far, peak: 0.6, loud: -28 }));
// La cloche d'une bouée, au large.
make('buoy', name => spot(name, 5, o => { for (const [t, v] of [[0, 0.5], [1.35, 0.32], [1.75, 0.2]]) bell(o, t, 74, v); }, { mix: 0.7, time: 3.4, peak: 0.13 }));

// --- L'ouverture d'un combat : on l'entend autant qu'on le voit ---
make('first', name => sound(name, 2.6, o => { for (const [m, t] of [[38, 0], [50, 0], [57, 0.03], [62, 0.06], [69, 0.09]]) string(o, t, 1.3 - t, m, 0.55, { rise: 0.02, fall: 0.9 }); thump(o, 0, 150, 32, 0.8, 1.4); crunch(o, 0, 0.1, 2400, 0.8); whoosh(o, 0, 0.7, 2600, 500, 0.4, 1.2, p => (1 - p) ** 1.4); }, { mix: 0.4, time: 2.6, peak: 0.72 }));
make('caught', name => sound(name, 2.8, o => { for (const m of [37, 38, 49, 56, 57]) string(o, 0, 1.5, m, 0.5, { rise: 0.02, fall: 1.1 }); for (const m of [61, 62]) voice(o, 0, 1.4, m, 0.3, { rise: 0.04, fall: 1, dark: 0.85 }); thump(o, 0, 120, 26, 1.1, 1.5); thump(o, 0.3, 90, 30, 0.6, 0.9); crunch(o, 0, 0.18, 1200, 1); }, { mix: 0.42, time: 2.8, peak: 0.74 }));
