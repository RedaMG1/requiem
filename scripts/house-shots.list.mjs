/** Cadrages d'essai. Position et cible de la caméra, en unités du jeu. */
const duel = ['duelBrother', 'duelStranger'], table = ['tableBrother', 'tableSister', 'tableMother'];
export const SHOTS = {
  // Le matin : la pièce, la cour, la rue.
  'morning-room': { mood: 'morning', door: 1, from: [-3.6, 2.4, 1.9], to: [2.2, 1.4, -2.6], people: ['window'] },
  'morning-door': { mood: 'morning', door: 1, from: [2.4, 2.3, 1.6], to: [2.75, 1.7, -5] },
  'morning-court': { mood: 'morning', door: 1, from: [1.6, 2.5, -4.9], to: [-0.6, 1.9, -14], people: duel },
  'morning-home': { mood: 'morning', door: 1, from: [-1.4, 2.6, -17.5], to: [1.6, 2.2, -4] },
  'morning-street': { mood: 'morning', from: [2.6, 2.4, -19], to: [5, 0.6, -44], people: ['fence'] },
  'morning-fence': { mood: 'morning', from: [3.4, 1.7, -29.4], to: [-1.6, 0.4, -33.4], people: ['fence', 'neighbour'] },
  'morning-porch': { mood: 'morning', from: [7.6, 0.6, -58], to: [8.6, 3.2, -80], people: ['porch'] },
  'morning-back': { mood: 'morning', from: [8.8, 0.4, -72], to: [4, 1.6, -40] },
  'morning-well': { mood: 'morning', from: [3.6, 1.6, -34.4], to: [9.4, 0.4, -40] },
  // Le soir.
  'dusk-duel': { mood: 'dusk', from: [0.4, 2.35, -16.4], to: [1, 1.5, -8], people: duel },
  'dusk-court': { mood: 'dusk', from: [1.6, 2.5, -4.9], to: [-0.6, 1.9, -14], people: duel },
  'evening-table': { mood: 'evening', from: [-3.35, 2.2, 0.72], to: [0.55, 1.42, -0.95], candle: 1, people: table },
  'evening-window': { mood: 'evening', from: [0.6, 2.1, 0.9], to: [-1.1, 1.9, -3.6], candle: 1 },
  'evening-bed': { mood: 'evening', from: [0.6, 2.4, 0.2], to: [-3.9, 0.9, 2.2], candle: 1, shutters: 1 },
  'evening-inner': { mood: 'evening', from: [0.2, 2.1, -1.6], to: [2.6, 1.2, 3.4], candle: 1, shutters: 1, people: ['hearth'] },
  // Le feu.
  'fire-room': { mood: 'fire', from: [-2.6, 2.1, 0.4], to: [2.9, 1.3, 2.8], chamber: 1, door: 1, fires: { room: 1 } },
  'fire-door': { mood: 'fire', from: [0.2, 2.1, 1.8], to: [2.9, 1.5, -4], chamber: 1, door: 1, fires: { room: 1 } },
  'fire-home': { mood: 'fire', from: [1.2, 1.9, -18.5], to: [1.2, 3.6, -3], door: 1, fires: { house: 1, street: 1 }, glow: [1, 5, -8.5, 520] },
  'fire-street': { mood: 'fire', from: [2.6, 1.8, -22], to: [5, 0.8, -44], door: 1, fires: { house: 1, street: 1 }, glow: [7.4, 4.5, -29, 480], people: ['neighbour'] },
  'fire-neighbour': { mood: 'fire', from: [-4.2, 1.1, -29.9], to: [-6.6, 0, -32.4], fires: { soup: 1, street: 1 }, glow: [-8.6, 0, -31, 26] },
  // Les cendres.
  'dawn-ruin': { mood: 'dawn', from: [2.6, 1.7, 3.3], to: [-0.6, 1.5, -5], cut: ['south'], fires: { ashes: 1 } },
  'dawn-home': { mood: 'dawn', from: [1.4, 2.2, -14.5], to: [1, 1.8, 0], fires: { ashes: 1 } },
  'dawn-street': { mood: 'dawn', from: [2.6, 2, -24], to: [6, 0.4, -48], fires: { ashes: 1 } },
  'dawn-porch': { mood: 'dawn', from: [8.4, 0.2, -70], to: [9.3, 1.6, -80], people: ['porch'], fires: { ashes: 1 } },
  // La vieille cathédrale.
  'church-nave': { mood: 'church', from: [120.6, 2.4, 11.6], to: [120, 1.6, -7], people: ['altar'] },
  'church-altar': { mood: 'church', from: [121.4, 2.3, -2.6], to: [120, 0.9, -9.6], people: ['altar'] },
  'church-stairs': { mood: 'church', from: [120, 2.3, -7.4 - 1.2], to: [120, -2.4, -15], lantern: [120.4, 0.6, -11] },
  'church-chamber': { mood: 'church', from: [120.4, -1.9, -16.2], to: [120, -3.4, -23], lantern: [120.4, -2.6, -18.6] },
  'church-grate': { mood: 'church', from: [120, -1.9, -24], to: [120, -5.6, -30], people: ['cellMother', 'cellSister'], lantern: [120.4, -4, -27], fires: { stairs: 1 } },
  'church-cell': { mood: 'church', from: [119.9, -4.1, -29.6], to: [120, -5.4, -33], people: ['cellMother', 'cellSister'], lantern: [120.3, -4.8, -31], gate: 2 },
  'church-up': { mood: 'church', from: [120, -4, -31.4], to: [120, -3.6, -25], lantern: [120.3, -4.8, -30], gate: 2, fires: { stairs: 1 }, glow: [120, -3, -24.6, 40] },
};
