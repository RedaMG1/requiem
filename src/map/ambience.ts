import type { ThemeId } from '../audio/themes';
import type { Surface } from '../audio/versions';
import type { Area } from './areas';
import { BRIDGES, CANAL } from './plan';

/** Ce qu'on entend dans chaque lieu. Que des données : pour un nouveau lieu, une ligne dans `PLACES`. */

/** L'air d'un lieu : des boucles, chargées seulement quand on s'en approche. */
export const LOOPS = {
  sea: ['m-sea'], canal: ['m-canal'], halls: ['m-halls'], leaves: ['m-leaves'], ruins: ['m-ruins'], nave: ['m-nave'],
  wind: ['m-wind'], crickets: ['m-crickets'],
  /** Celles-ci suivent les veilleurs, pas les lieux. */
  watcher: ['m-watcher'], hunt: ['m-hunt'],
} as const;
export type LoopId = keyof typeof LOOPS;

/** Ce qui s'entend au loin, de temps en temps, et sa force. */
export const ACCENTS = {
  rope: { files: ['m-rope1', 'm-rope2'], volume: 0.5 },
  hull: { files: ['m-hull1', 'm-hull2'], volume: 0.5 },
  plop: { files: ['m-plop1', 'm-plop2'], volume: 0.55 },
  drip: { files: ['m-drip1', 'm-drip2'], volume: 0.6 },
  beam: { files: ['m-beam1', 'm-beam2'], volume: 0.5 },
  owl: { files: ['m-owl1', 'm-owl2'], volume: 0.5 },
  crow: { files: ['m-crow1', 'm-crow2'], volume: 0.5 },
  rubble: { files: ['m-rubble1', 'm-rubble2'], volume: 0.5 },
  sign: { files: ['m-sign1', 'm-sign2'], volume: 0.45 },
  choir: { files: ['m-choir1', 'm-choir2'], volume: 0.6 },
  gull: { files: ['m-gull'], volume: 0.5 },
  buoy: { files: ['m-buoy'], volume: 0.6 },
  rustle: { files: ['m-rustle1', 'm-rustle2'], volume: 0.6 },
  shutter: { files: ['m-shutter1', 'm-shutter2'], volume: 0.4 },
} as const;
export type AccentId = keyof typeof ACCENTS;

export interface Place {
  /** La musique quand on s'y promène, et quand on s'y bat contre un veilleur errant. */
  theme: ThemeId;
  battle: ThemeId;
  loops: Partial<Record<LoopId, number>>;
  accents: readonly AccentId[];
  /** Silence entre deux accents, en secondes : au moins, au plus. */
  every: readonly [number, number];
  /** Combien les murs renvoient les pas, de 0 à 1. */
  echo: number;
}
export const PLACES: Record<Area, Place> = {
  jetty: { theme: 'quays', battle: 'blades', echo: 0.05, loops: { sea: 0.75, wind: 0.22 }, accents: ['buoy', 'plop', 'hull', 'gull'], every: [5, 12] },
  port: { theme: 'quays', battle: 'blades', echo: 0.12, loops: { sea: 0.62, wind: 0.12 }, accents: ['rope', 'hull', 'gull', 'sign', 'plop'], every: [3.5, 9] },
  canal: { theme: 'quays', battle: 'blades', echo: 0.3, loops: { canal: 0.8, wind: 0.1 }, accents: ['plop', 'drip', 'hull', 'shutter'], every: [4, 10] },
  alley: { theme: 'city', battle: 'blades', echo: 0.42, loops: { wind: 0.26, sea: 0.12 }, accents: ['sign', 'shutter', 'drip'], every: [5, 12] },
  halls: { theme: 'city', battle: 'blades', echo: 0.6, loops: { halls: 0.8 }, accents: ['beam', 'drip', 'rope', 'beam'], every: [4, 10] },
  square: { theme: 'city', battle: 'blades', echo: 0.22, loops: { wind: 0.28, leaves: 0.3 }, accents: ['sign', 'shutter', 'rustle', 'choir'], every: [6, 14] },
  cloister: { theme: 'gardens', battle: 'waltz', echo: 0.4, loops: { leaves: 0.6, crickets: 0.4 }, accents: ['owl', 'rustle', 'choir', 'drip'], every: [6, 14] },
  orchard: { theme: 'gardens', battle: 'waltz', echo: 0.04, loops: { leaves: 0.8, crickets: 0.7 }, accents: ['owl', 'rustle', 'rustle'], every: [5, 12] },
  graves: { theme: 'gardens', battle: 'waltz', echo: 0.08, loops: { ruins: 0.55, leaves: 0.3 }, accents: ['crow', 'rustle', 'owl', 'rubble'], every: [6, 13] },
  chapel: { theme: 'gardens', battle: 'waltz', echo: 0.34, loops: { ruins: 0.85 }, accents: ['rubble', 'crow', 'choir', 'rubble'], every: [5, 12] },
  steps: { theme: 'watcher', battle: 'watcher', echo: 0.3, loops: { nave: 0.75, wind: 0.3 }, accents: ['choir', 'crow'], every: [9, 18] },
};

/** Le sol sous ses pieds. Il suit ce que dessinent `world.ts` et `quarters.ts`. */
export function surfaceAt(x: number, z: number): Surface {
  // La passerelle de planches.
  if (x > CANAL.x0 - 1.4 && x < CANAL.x1 + 1.4 && z > BRIDGES[1]!.z0 && z < BRIDGES[1]!.z1) return 'wood';
  // Le verger, sauf son allée de dalles.
  if (x < -49 && x > -71 && z < -33 && z > -55) return Math.abs(z + 44) < 0.95 || (Math.abs(x + 52) < 0.95 && Math.abs(z + 40.4) < 3.6) ? 'stone' : 'grass';
  // Le cimetière.
  if (x > 22 && x < 46 && z < -30 && z > -58) return 'grass';
  // La jetée et le ponton, au ras de l'eau.
  return z > 13.5 ? 'wet' : 'stone';
}
