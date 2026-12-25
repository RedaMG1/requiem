import type { ZoneId } from '../world/types';

/** Le plan de la ville, en mètres. C'est lui que suivent à la fois la carte de dev, les collisions et le décor. */
export interface Zone { x0: number; x1: number; z0: number; z1: number; name?: string }
const zone = (x0: number, x1: number, z0: number, z1: number, name?: string): Zone => ({ x0, x1, z0, z1, name });

/** Les noms qui s'affichent, quand ils sont plus précis que celui de la zone. */
export const NAMES: readonly Zone[] = [zone(-12, 12, 1, 14, 'Le quai'), zone(-16, 16, -98, -85, 'La cathédrale')];
export const PLACE = { x: 0, z: -44, r: 14, name: 'La place' };
/** Ce qu'on contourne : jardin du cloître, arbre de la place. */
export const GARDEN = zone(-39.5, -28.5, -49.5, -38.5);
export const TREE = { x: 0, z: -44, r: 1.9 };
export const GATE_Z = -61;
export const STAIRS = { z0: -65, z1: -86, top: 9 };
export const ALTARS = [{ x: -43.6, z: -44 }, { x: 41.5, z: -35 }];
/** Les rondes. `zone` : le veilleur n'existe que quand on est là, ou juste à côté. */
export const FOES: { zone: ZoneId; path: [number, number][] }[] = [
  { zone: 'alley', path: [[0, -20], [0, -30]] },
  { zone: 'cloister', path: [[-42.5, -35.5], [-25.5, -35.5], [-25.5, -52.5], [-42.5, -52.5]] },
  { zone: 'graveyard', path: [[27, -50], [40, -53], [41, -42], [29, -38]] },
  // Seul, au bord de l'eau. On le voit de loin, et le chemin est assez large pour passer dans son dos.
  { zone: 'shore', path: [[-9.5, 74], [-14.5, 90]] },
];

/** Fonds de salle où un veilleur poursuit. Au-delà, il renonce et retourne à sa ronde. */
export const HOMES: Zone[] = [zone(-6.4, 2.4, -32, -8), zone(-46, -20, -56, -32), zone(20, 46, -58, -30), zone(-24, 4, 60, 104)];
