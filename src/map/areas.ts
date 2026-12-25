import { CANAL, type Ground } from './plan';

/**
 * Ce qu'on dessine selon l'endroit où l'on est : seulement ce qui peut se voir de là. C'est ce qui permet d'ajouter des lieux sans rien ralentir.
 * `see` : les groupes du décor visibles, en plus de ceux qu'on voit de partout. `cast` : ceux qui font une ombre.
 */
export type Area = 'jetty' | 'alley' | 'square' | 'cloister' | 'graves' | 'steps' | 'port' | 'halls' | 'canal' | 'orchard' | 'chapel';
const EVERYWHERE = ['ground', 'town', 'cathedral', 'rose', 'square', 'stairs'];

export const AREAS: Record<Area, { see: readonly string[]; cast: readonly string[] }> = {
  jetty: { see: ['quay', 'alley', 'port', 'canal'], cast: ['quay', 'alley'] },
  alley: { see: ['quay', 'alley', 'tree', 'gate-1', 'gate1'], cast: ['alley', 'quay'] },
  square: { see: ['alley', 'tree', 'gate-1', 'gate1', 'cloister', 'graves', 'altars'], cast: ['square', 'tree', 'gate-1', 'gate1', 'stairs'] },
  cloister: { see: ['cloister', 'altars', 'tree', 'halls', 'orchard'], cast: ['cloister', 'altars'] },
  graves: { see: ['graves', 'altars', 'tree', 'canal', 'chapel'], cast: ['graves', 'altars'] },
  steps: { see: ['alley', 'graves', 'tree', 'gate-1', 'gate1'], cast: ['stairs', 'gate-1', 'gate1'] },
  port: { see: ['quay', 'alley', 'port', 'halls', 'front'], cast: ['port'] },
  halls: { see: ['port', 'halls', 'front', 'cloister'], cast: ['halls', 'front'] },
  canal: { see: ['quay', 'alley', 'canal', 'graves'], cast: ['canal'] },
  orchard: { see: ['cloister', 'orchard', 'altars'], cast: ['orchard', 'altars'] },
  chapel: { see: ['graves', 'chapel', 'altars'], cast: ['chapel', 'altars'] },
};

export function areaAt(x: number, z: number): Area {
  if (z < -61) return 'steps';
  if (z > 0) return x < -13 ? 'port' : x > 13 ? 'canal' : 'jetty';
  if (z > -29.5 && x < -17) return 'halls';
  if (z > -29.5 && x > 13) return 'canal';
  if (z > -31) return 'alley';
  if (x < -47.5) return 'orchard';
  if (x > 47.5) return 'chapel';
  return x < -17 ? 'cloister' : x > 17 ? 'graves' : 'square';
}

/** L'eau et son reflet coûtent cher : on ne les dessine que là où l'on peut les voir. `south` : on regarde vers la mer. */
export const seesWater = (x: number, z: number, south: boolean): boolean =>
  z > 1 || (z > -13 && south) || (z < -70 && south) || (x > 13 && x < 49 && z > CANAL.z0 - 8);

/** Les mêmes groupes, pour le combat : la caméra regarde presque toujours vers le nord. */
export const FIGHT_VIEW: Record<Ground, readonly string[]> = {
  // La ruelle est dans le dos de la caméra : on ne la montre que quand on regarde vers elle.
  square: ['tree', 'gate-1', 'gate1'],
  cloister: ['cloister'],
  graves: ['graves', 'rear', 'altars'],
  port: ['port', 'alley'],
  halls: ['halls', 'cloister'],
  canal: ['canal', 'graves'],
  orchard: ['orchard', 'cloister', 'altars'],
  chapel: ['chapel', 'altars'],
};
export const isSeen = (group: string, list: readonly string[]): boolean => list.includes(group) || EVERYWHERE.includes(group);
