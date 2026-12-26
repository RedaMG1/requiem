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

/** Les mêmes sols en courant, dehors : le pied tombe presque à plat, puis pousse. Le combat garde `STEPS`. */
const three = <K extends string>(name: K) => [`m-${name}1`, `m-${name}2`, `m-${name}3`] as const;
export const RUNS = { stone: three('runStone'), wet: three('runWet'), wood: three('runWood'), grass: three('runGrass') } as const satisfies Record<Surface, readonly string[]>;
/** La pointe du pied qui quitte le sol. */
export const PUSHES = { stone: ['m-pushStone1', 'm-pushStone2'], wet: ['m-pushWet1', 'm-pushWet2'], wood: ['m-pushWood1', 'm-pushWood2'], grass: ['m-pushGrass1', 'm-pushGrass2'] } as const satisfies Record<Surface, readonly string[]>;
