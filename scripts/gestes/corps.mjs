// Les corps que la forge anime, tels que le jeu les montre.
import { BROTHER } from './frere.mjs';
import { SISTER } from './petite.mjs';
import { BLOWS, REACTIONS } from './veilleur.mjs';

export const BODIES = {
  boss: {
    // Les mêmes réglages que `ACTORS.boss`, dans `src/scene/engine.ts` : bras deux fois plus longs, corps rehaussé sous la robe.
    options: { stretch: { 'lowerarm.l': 2, 'lowerarm.r': 2, 'wrist.l': 2, 'wrist.r': 2 }, scales: { 'upperarm.l': 0.85, 'upperarm.r': 0.85 }, lift: 1.35 },
    moves: [...BLOWS, ...REACTIONS],
    // Les gestes de figurine qu'ils remplacent.
    drops: ['Idle_Combat', '2H_Melee_Attack_Slice', '1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Slice_Horizontal', '2H_Melee_Attack_Chop', '1H_Melee_Attack_Jump_Chop', '2H_Melee_Attack_Spin',
      '2H_Melee_Attack_Stab', 'Throw', 'Unarmed_Melee_Attack_Punch_A', 'Taunt_Longer', 'Death_C_Skeletons', 'Hit_A', 'Hit_B', 'Sit_Floor_Down', 'Sit_Floor_StandUp'],
    // De la main à la pointe, et là où se tient un héros, dans les mesures du modèle.
    blade: { from: 0.45, tip: 2.9 }, prey: { far: 2.1, low: 0.3, high: 1.1 },
  },
  brother: {
    options: { size: 1.362, elbowOut: 0.42 },
    moves: BROTHER,
    drops: [],
    // Avec la lame brisée. Le Veilleur, face à lui, commence au bord de sa robe.
    blade: { from: 0.15, tip: 0.75 }, prey: { far: 1.95, low: 0.8, high: 2 },
  },
  sister: {
    options: { size: 0.957, elbowOut: 0.45 },
    moves: SISTER,
    drops: ['1H_Melee_Attack_Chop', '1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Slice_Horizontal', '1H_Melee_Attack_Stab', '2H_Melee_Attack_Spin'],
    blade: { from: 0.2, tip: 0.91 }, prey: { far: 1.4, low: 0.3, high: 1.7 },
  },
};
