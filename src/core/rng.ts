export interface Rng {
  /** Nombre dans [0, 1[. */
  next(): number;
  pick<T>(items: readonly T[], weights: readonly number[]): T;
}

/** mulberry32 : petit, rapide, reproductible à partir d'une graine. */
export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    pick(items, weights) {
      const total = weights.reduce((sum, w) => sum + w, 0);
      let roll = next() * total;
      for (const [i, item] of items.entries()) {
        const weight = weights[i] ?? 0;
        if (roll < weight) return item;
        roll -= weight;
      }
      const last = items.at(-1);
      if (last === undefined) throw new Error('pick : liste vide');
      return last;
    },
  };
}
