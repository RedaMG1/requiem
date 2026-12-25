/** Choisit parmi plusieurs versions d'un même son, sans jamais donner deux fois de suite la même. */
export function createShuffle(random: () => number = Math.random) {
  const last = new Map<string, number>();
  return (key: string, count: number): number => {
    if (count < 2) return 0;
    const before = last.get(key);
    let next = Math.floor(random() * (before === undefined ? count : count - 1));
    if (before !== undefined && next >= before) next++;
    last.set(key, next);
    return next;
  };
}

/** Les sols. Chacun a ses pas, les mêmes en marchant sur la carte et en combat. */
export const STEPS = {
  stone: ['p-stone1', 'p-stone2', 'p-stone3', 'm-stone1', 'm-stone2', 'm-stone3', 'm-stone4'],
  wet: ['m-wet1', 'm-wet2', 'm-wet3', 'm-wet4'],
  wood: ['m-wood1', 'm-wood2', 'm-wood3', 'm-wood4'],
  grass: ['m-grass1', 'm-grass2', 'm-grass3', 'm-grass4'],
} as const;
export type Surface = keyof typeof STEPS;
