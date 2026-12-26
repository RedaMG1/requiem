// Les coups, les parades et l'esquive, en vrai acier et en vrai choc. Dans tous les combats depuis le 26/12/2026, avec l'accord de Reda.
// Le reste du combat, dont les annonces du Veilleur, vient de `make-sounds.mjs`.
// Usage : node scripts/make-steel-sounds.mjs [noms…]   (ffmpeg doit être installé). Pour essayer sans toucher au jeu : SONS_DIR=dossier devant.
// Le jeu lance ces sons à l'instant du contact : le choc est donc tout au début du fichier. L'air fendu, lui, part 150 ms avant (`swing`, `swingHeavy`).
import { mkdirSync } from 'node:fs';
import { chime, lay, OUT, random, recipes, sound, thump } from './synth.mjs';

mkdirSync(OUT, { recursive: true });
const make = recipes('');
const nave = { wet: 0.26, time: 2 };
const three = (id, draw) => { for (const [i, k] of [[1, 1], [2, 0.94], [3, 1.06]]) make(i === 1 ? id : `${id}-${i}`, name => draw(name, i, k)); };
/** Arrondit les pointes, pour qu'un choc sonne plein sans dépasser. */
const press = (o, drive) => { for (let i = 0; i < o.length; i++) o[i] = Math.tanh(o[i] * drive) / drive; };

// La lame qu'on arrête : fer contre fer, l'acier chante, et le bras encaisse.
three('parry', (name, i, k) => sound(name, 1.7, o => {
  lay(o, 0, 'clash-sword', 0.8, { rate: 0.96 * k, from: 0.064, cut: [300, 14000] });
  lay(o, 0.004, 'sword-cut', 0.6, { rate: 0.94 * k, from: 0.088, cut: [160, 12000], fall: 0.3 });
  lay(o, 0.004, 'anvil-strike', 0.2, { rate: 0.82 * k, from: 0.008, cut: [600, 12000], fall: 0.5 });
  lay(o, 0.05, 'handleSmallLeather2', 0.12, { rate: 0.8 * k, cut: [200, 5000], rise: 0.03 });
  press(o, 2.4);
}, { ...nave, peak: 0.95, loud: -13 }));
// La rapière qui entaille : elle touche le corps et mord l'étoffe.
three('slash', (name, i, k) => sound(name, 1.2, o => { lay(o, 0, 'punch-body', 0.55, { rate: 0.95 * k, from: 0.074, cut: [60, 3500] }); lay(o, 0, i === 2 ? 'knifeSlice2' : 'knifeSlice', 0.5, { rate: 0.95 * k, cut: [500, 11000], fall: 0.15 }); }, { ...nave, wet: 0.2, peak: 0.95, loud: -18.5 }));
// La pointe : un trait, un choc sec, l'acier qui vibre.
three('stab', (name, i, k) => sound(name, 1.1, o => { lay(o, 0, 'hit-slap', 0.5, { rate: 0.9 * k, cut: [90, 6000] }); lay(o, 0.004, 'impactMetal_light_000', 0.2, { rate: 1.1 * k, cut: [900, 12000], fall: 0.2 }); lay(o, 0.02, 'knifeSlice2', 0.35, { rate: 1.2 * k, seconds: 0.2, cut: [600, 11000], fall: 0.1 }); }, { ...nave, wet: 0.2, peak: 0.95, loud: -14.5 }));
// Le grand coup : tout le poids, d'un seul bloc.
three('cleave', (name, i, k) => sound(name, 1.7, o => { lay(o, 0, 'punch-body', 0.7, { rate: 0.78 * k, from: 0.074, cut: [45, 3500] }); lay(o, 0, 'sword-cut', 0.4, { rate: 0.72 * k, from: 0.088, cut: [180, 9000], fall: 0.3 }); lay(o, 0.006, 'impactPlate_heavy_000', 0.4, { rate: 0.8 * k, cut: [45, 5000] }); thump(o, 0, 105, 38, 0.3, 0.6); press(o, 2); }, { ...nave, peak: 0.95, loud: -19.5 }));
// Il est touché : le corps, l'habit de cuir, le souffle coupé.
three('hit', (name, i, k) => sound(name, 0.9, o => { lay(o, 0, i === 2 ? 'hit-punch' : 'punch-body', 0.8, { rate: 0.9 * k, from: i === 2 ? 0 : 0.08, cut: [50, 4500] }); lay(o, 0, 'hit-slap', 0.35, { rate: 0.85 * k, cut: [200, 6000] }); lay(o, 0.02, 'handleSmallLeather2', 0.18, { rate: 0.9 * k, cut: [300, 6000], rise: 0.01, fall: 0.1 }); }, { ...nave, wet: 0.16, peak: 0.95, loud: -16.5 }));
// L'air fendu, léger puis lourd.
three('swing', (name, i, k) => sound(name, 0.7, o => lay(o, 0.05, ['swish-blade', 'swing-blade', 'sword-swing'][i - 1], 0.8, { rate: 0.98 * k, cut: [140, 9000], fall: 0.08 }), { ...nave, wet: 0.14, peak: 0.8, loud: -16 }));
three('swingHeavy', (name, i, k) => sound(name, 1.1, o => { lay(o, 0, 'swing-heavy', 0.7, { rate: 0.85 * k, cut: [50, 5000] }); lay(o, 0.03, 'whoosh_fast-heavy', 0.5, { rate: 0.9 * k, cut: [90, 6000] }); }, { ...nave, wet: 0.16, peak: 0.85, loud: -15 }));
// Elle s'écarte : l'étoffe, l'air, la semelle.
three('dodge', (name, i, k) => sound(name, 0.8, o => { lay(o, 0, 'whoosh-cloth', 0.6, { rate: 1.05 * k, cut: [150, 8000], rise: 0.01 }); lay(o, 0.03, 'whoosh-stick', 0.35, { rate: 0.95 * k, cut: [200, 7000] }); lay(o, 0.16, 'step-gravel', 0.1, { rate: 0.8 * k, cut: [400, 7000], rise: 0.02, fall: 0.12 }); }, { ...nave, wet: 0.14, peak: 0.95, loud: -14.5 }));
// La garde : la lame se met en travers.
make('guard', name => sound(name, 1.3, o => { lay(o, 0, 'drawKnife2', 0.35, { rate: 0.95, cut: [500, 11000], rise: 0.02 }); lay(o, 0.12, 'shield-block', 0.5, { rate: 0.85, cut: [150, 9000], fall: 0.3 }); lay(o, 0.12, 'handleSmallLeather2', 0.2, { cut: [200, 5000] }); }, { ...nave, peak: 0.9, loud: -19 }));
// Un poids énorme tombe sur les dalles, et elles éclatent.
make('slam', name => sound(name, 2.4, o => { lay(o, 0, 'impact-deep', 0.8, { seconds: 1.6, cut: [32, 1800], fall: 0.6 }); lay(o, 0, 'impactPlate_heavy_000', 0.5, { rate: 0.6, cut: [40, 5000] }); lay(o, 0.02, 'ice-2', 0.32, { rate: 0.7, from: 0.35, cut: [150, 6000], rise: 0.01, fall: 0.5 }); for (let n = 0; n < 8; n++) lay(o, 0.18 + n * 0.09 + random() * 0.05, `impactMining_00${n % 5}`, 0.12 * (1 - n / 10), { rate: 0.9 + random() * 0.5, seconds: 0.2, cut: [300, 6000], fall: 0.05 }); }, { ...nave, wet: 0.34, time: 2.6, peak: 0.95, loud: -21 }));
// La belle parade : le même fer, et une note claire qui reste.
make('perfect', name => sound(name, 2.2, o => { lay(o, 0, 'clash-sword', 0.6, { rate: 1.06, from: 0.064, cut: [400, 14000] }); lay(o, 0, 'anvil-strike', 0.45, { rate: 1, from: 0.008, cut: [600, 13000], fall: 0.6 }); chime(o, 0.01, 86, 0.3); chime(o, 0.06, 93, 0.16); }, { ...nave, peak: 0.9, loud: -13 }));
