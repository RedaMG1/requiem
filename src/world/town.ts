import { createRng } from '../core/rng';
import { PLACE, STAIRS } from '../map/plan';

/** Une maison de ville : où, quelle taille, et quelle tête. La silhouette lointaine et le décor détaillé lisent la même liste. */
export interface Home {
  readonly x: number; readonly y: number; readonly z: number;
  readonly w: number; readonly d: number;
  /** Hauteur sous le toit, et pente. */
  readonly h: number; readonly steep: number;
  readonly turn: number;
  /** Part de fenêtres éclairées. */
  readonly alive: number;
}
const home = (x: number, z: number, w: number, d: number, h: number, turn: number, alive = 0.35, steep = 0.72, y = 0): Home => ({ x, y, z, w, d, h, steep, turn, alive });
const Q = Math.PI / 2;

/** Façades du quai et de la ruelle : elles cachent la place jusqu'au dernier moment. */
export const ALLEY_HOMES: readonly Home[] = [
  home(-11.2, -3.6, 8, 8.4, 7.2, 0, 0.6, 0.6), home(3.2, -4.2, 8.6, 8.6, 3.75, 0, 0.6, 0.55), home(12, -3.8, 8, 8.4, 6.6, 0), home(21, -4.5, 8.6, 9, 8.2, 0, 0.35, 0.8), home(-20, -4.2, 8, 9, 8.6, 0, 0.35, 0.66),
  home(-10.4, -14.6, 9, 7.4, 8.8, Q, 0.35, 0.78), home(-6.6, -24.6, 9.4, 7.6, 9.2, Q, 0.5, 0.7), home(6.6, -14.4, 9, 7.6, 7.4, -Q, 0.5, 0.55), home(6.6, -24.4, 9.4, 7.6, 9.6, -Q, 0.35, 0.68),
];
/** Autour de la place. Les deux du sud sont dans le dos de la caméra, en combat. */
export const SQUARE_HOMES: readonly (Home & { readonly rear: boolean })[] = (() => {
  const rng = createRng(2024), R = (a: number, b: number) => a + (b - a) * rng.next();
  return [32, 60, 120, 148, 212, 240, 300, 328].map(deg => {
    const a = (deg * Math.PI) / 180, r = PLACE.r + 4.6;
    return { ...home(PLACE.x + Math.sin(a) * r, PLACE.z + Math.cos(a) * r, deg % 60 ? 7.4 : 6.4, 8, R(6.8, 9.8), a + Math.PI, 0.45, R(0.62, 0.85)), rear: deg === 32 || deg === 328 };
  });
})();
/** La ville plus loin, jusqu'aux pentes de la cathédrale. */
export const TOWN_HOMES: readonly Home[] = (() => {
  const rng = createRng(4111), R = (a: number, b: number) => a + (b - a) * rng.next(), out: Home[] = [];
  for (let i = 0; i < 44; i++) {
    const s = i % 2 ? 1 : -1, z = R(-100, -8), x = s * R(52, 74) + (z < -62 ? -s * R(4, 24) : 0);
    out.push(home(x, z, R(6.5, 9), R(7, 9), R(6, 11), R(-0.4, 0.4) + (rng.next() < 0.5 ? 0 : -s * Q), 0.3, R(0.62, 0.85), z < -62 ? R(0, 7) : 0));
  }
  for (const [x, z] of [[-30, -12], [-38, -22], [-28, -22], [30, -14], [38, -20], [27, -23], [-46, -14], [47, -12]] as const) out.push(home(x, z, R(7, 9), 8, R(6, 10), R(-0.2, 0.2), 0.35, R(0.62, 0.85)));
  return out;
})();

/** La cathédrale : pied de la façade, et axe. */
export const MINSTER = { y: STAIRS.top, z: -100 } as const;
