/** Cadrages d'essai. Position et cible de la caméra, en unités du jeu. */
const lesson = ['lessonBrother', 'lessonSister'], table = ['tableBrother', 'tableSister', 'tableMother'], night = ['nightBrother', 'nightSister', 'nightMother'];
export const SHOTS = {
  'day-lesson': { mood: 'day', from: [1.9, 2.35, -5.4], to: [-0.9, 1.6, -13], people: lesson },
  'day-reverse': { mood: 'day', from: [-1.6, 1.6, -16.6], to: [0.9, 1.9, -6], people: lesson },
  'day-wide': { mood: 'day', from: [11.5, 3.6, -21.5], to: [-1, 1.8, -7], people: lesson },
  'evening-mother': { mood: 'evening', from: [0.35, 1.75, 0.55], to: [0, 1.6, -1.7], fov: 0.6, candle: 1, shutters: 1, people: table },
  'evening-window': { mood: 'evening', from: [0.9, 2.1, 0.6], to: [-1.1, 1.9, -3.6], candle: 0, shutters: 0.55 },
  'evening-snuffed': { mood: 'evening', from: [-0.9, 1.75, 0.9], to: [0.3, 1.7, -0.7], fov: 0.5, candle: 1, shutters: 1, snuff: true },
  'evening-wide': { mood: 'evening', from: [3.0, 2.1, 1.4], to: [-1.6, 1.6, -2.6], candle: 0, shutters: 0.2, people: table },
  'evening-table': { mood: 'evening', from: [0.2, 2.15, 4.3], to: [0, 1.55, -1.2], cut: ['south'], candle: 1, shutters: 0, people: table },
  'evening-sister': { mood: 'evening', from: [-1.25, 1.95, 0.05], to: [1.5, 1.55, -0.65], fov: 0.6, candle: 1, shutters: 1, people: ['tableSister', 'tableMother'] },
  'evening-brother': { mood: 'evening', from: [1.35, 1.8, 0.15], to: [-1.5, 1.75, -0.6], fov: 0.6, candle: 1, shutters: 1, people: ['tableBrother', 'tableMother'] },
  'evening-bed': { mood: 'evening', from: [0.6, 2.4, 0.2], to: [-3.9, 0.9, 2.2], candle: 1, shutters: 1 },
  'night-before': { mood: 'night', from: [1.2, 2.3, 4.6], to: [0, 2.2, -3], cut: ['south'], people: night },
  'night-fight': { mood: 'night', from: [1.5, 1.7, 5.6], to: [-0.1, 2.9, -4], cut: ['south'], tear: 1, settle: 9000, people: [...night, 'nightWatcher'] },
  'night-lens': { mood: 'night', from: [1.5, 2.1, 4.7], to: [0, 2.75, -2.8], fov: 0.95, cut: ['south'], tear: 1, settle: 14000, people: ['nightBrother', 'nightWatcher'] },
  'night-fire': { mood: 'night', from: [-1.4, 1.7, -0.6], to: [2.8, 1, 1.9], fov: 0.8, tear: 1, settle: 14000, people: ['nightMother'] },
  'night-choice': { mood: 'night', from: [0, 4.6, -4.2], to: [0, 1, 2.2], tear: 1, settle: 14000, fov: 0.95, people: night },
  'dawn-ruin': { mood: 'dawn', from: [2.6, 1.7, 3.3], to: [-0.6, 1.5, -5], cut: ['south'], people: ['dawnBrother'] },
  'dawn-mother': { mood: 'dawn', from: [0.2, 1.9, -1.4], to: [3.1, 1.5, 1.1], people: ['dawnMother'] },
  'dawn-grave': { mood: 'dawn', from: [-2.5, 1.25, -8.9], to: [-4.7, 0.95, -14], grave: true },
  'dawn-door': { mood: 'dawn', from: [-3.2, 2.2, -9.5], to: [0.8, 1.9, 0], people: ['dawnBrother', 'dawnMother'] },
  'dawn-road': { mood: 'dawn', from: [2.9, 1.9, -13.6], to: [0.2, 1.9, -30], grave: true },
  'day-gable': { mood: 'day', from: [12, 2.6, -2.5], to: [4.6, 3.2, -1] },
  'evening-hearth': { mood: 'evening', from: [1.2, 1.7, 1.9], to: [4.4, 1.2, 0.1], candle: 1, shutters: 1 },
  'close-table': { mood: 'evening', from: [0.75, 1.85, 0.35], to: [0, 1.1, -0.65], fov: 0.7, candle: 1, shutters: 1 },
  'close-hills': { mood: 'day', from: [0, 2.4, -19], to: [-6, 3, -200], fov: 0.35 },
  'cut-roof': { mood: 'evening', from: [0.6, 11, 6.5], to: [0, 0.6, -0.3], cut: ['roof', 'south'], candle: 1, shutters: 1, people: table },
  'top-day': { mood: 'day', from: [0.1, 42, -7], to: [0, 0, -9], people: lesson },
  'top-night': { mood: 'dawn', from: [0.1, 24, -2.5], to: [0, 0, -4], people: [...night, 'nightWatcher'], grave: true },
};
/** L'arrachement, vu de derrière le frère. */
export const TEAR = { steps: [0, 0.14, 0.28, 0.4, 0.5, 0.6, 0.74, 1], shot: { mood: 'night', from: [1.3, 1.9, 5.4], to: [0, 3.2, -3], cut: ['south'], fov: 0.9, people: night } };
