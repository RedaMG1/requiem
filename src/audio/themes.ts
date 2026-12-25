/**
 * Les morceaux du jeu. Chacun est fait de couches jouées ensemble ; `mix` donne leur volume à chaque intensité.
 * Pour un nouveau morceau : ses fichiers (`scripts/make-themes.mjs`) et une ligne ici.
 */
interface Theme {
  layers: readonly string[];
  /** 0 : calme. 1 : combat, ou poursuite pour une musique de promenade. 2 : fin de combat. */
  mix: readonly [readonly number[], readonly number[], readonly number[]];
}
/** Promenade : le fond et son chant. Poursuivi, le chant se tait et le fond s'efface. Par moments, le fond seul, pour laisser entendre le lieu. */
const walk = (bed: number, song: number): Theme['mix'] => [[bed, song], [bed * 0.4, 0], [bed * 0.8, 0]];
/** Combat contre un veilleur errant : tout de suite, puis plus fort quand il faiblit. */
const battle = (base: number, high: number): Theme['mix'] => [[0, 0], [base, 0], [base * 0.95, high]];

export const THEMES = {
  /** Le Veilleur, et le parvis de la cathédrale qui l'annonce. */
  watcher: { layers: ['music0', 'music1', 'music2'], mix: [[0.75, 0, 0], [0.6, 0.6, 0], [0.55, 0.75, 0.7]] },
  /** La jetée, le port, le canal : l'air de la petite, en mineur, à la guitare. */
  quays: { layers: ['t-quays', 't-quays-song'], mix: walk(0.72, 0.52) },
  /** La ruelle, la place, les halles : un piano feutré. */
  city: { layers: ['t-city', 't-city-song'], mix: walk(1, 0.52) },
  /** Le cloître, le verger, les tombes, la chapelle : des clochettes et un chœur lointain. */
  gardens: { layers: ['t-gardens', 't-gardens-song'], mix: walk(0.72, 0.55) },
  /** Se battre en ville : rapide, tambours et cordes. */
  blades: { layers: ['t-blades', 't-blades-high'], mix: battle(0.85, 0.75) },
  /** Se battre parmi les tombes : une valse qui boite. */
  waltz: { layers: ['t-waltz', 't-waltz-high'], mix: battle(0.95, 0.72) },
} as const satisfies Record<string, Theme>;
export type ThemeId = keyof typeof THEMES;
