/** Petits calculs sur des triplets. */
export const v3 = {
  add: (a, b) => a.map((x, i) => x + b[i]),
  mix: (a, b, t) => a.map((x, i) => x + (b[i] - x) * t),
};
