/**
 * Ce qui bouge dans la maison, un os par morceau. L'os 0 ne bouge jamais.
 * Toute la charpente, les murs et les meubles partagent ce squelette : rien de plus à dessiner quand tout s'effondre.
 */
export const COLUMNS = 5;
/** Morceaux du mur nord qui tombent : centre de chacun, en x et en hauteur. */
export const NORTH_CHUNKS = [[-2.9, 2.9], [-2.35, 1.5], [-1.1, 3.25], [-1.35, 0.7], [0.35, 2.6], [0.1, 0.9], [1.5, 2.2], [1.45, 0.7], [2.7, 3.35]] as const;

const names: string[] = [
  'fixed', 'shutterLeft', 'shutterRight', 'door', 'inner', 'chest',
  'table', 'chairBrother', 'chairSister', 'chairMother', 'plates',
  'tieWest', 'tieMiddleNorth', 'tieMiddleSouth', 'tieEast',
  'racksWest', 'racksSouth',
  'gableWest', 'gableEast', 'rubble', 'spill',
  ...NORTH_CHUNKS.map((_, i) => `north${i}`),
  ...['N', 'S'].flatMap(side => ['Low', 'High'].flatMap(row => Array.from({ length: COLUMNS }, (_, i) => `roof${side}${row}${i}`))),
];
export const PIECES: readonly string[] = names;
const index = new Map(names.map((name, i) => [name, i]));

export function bone(name: string): number {
  const at = index.get(name);
  if (at === undefined) throw new Error(`morceau inconnu : ${name}`);
  return at;
}
