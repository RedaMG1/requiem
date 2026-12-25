import { type Body, Field } from './ground';
import { ZONES } from './zones';
import type { ZoneId } from './types';

/** Le sol du jeu. Au départ, le monde entier ; en jeu, la zone où l'on est et ses voisines. */
const field = new Field(Object.values(ZONES));
let near: readonly ZoneId[] = Object.keys(ZONES) as ZoneId[];

/** On vient d'entrer ici. `null` : le monde entier, pour les essais. */
export function focus(id: ZoneId | null): void {
  near = id ? [id, ...ZONES[id].neighbours] : (Object.keys(ZONES) as ZoneId[]);
  field.focus(near.map(n => ZONES[n]));
}
/** Vrai si l'on est dans cette zone, ou juste à côté. */
export const isNear = (id: ZoneId) => near.includes(id);

export const room = (x: number, z: number, gateOpen: boolean) => field.room(x, z, gateOpen);
export const walkable = (x: number, z: number, r: number, gateOpen: boolean) => field.walkable(x, z, r, gateOpen);
export const sightline = (x0: number, z0: number, x1: number, z1: number, gateOpen: boolean) => field.sightline(x0, z0, x1, z1, gateOpen);
export const slide = (body: Body, radius: number, gateOpen: boolean) => field.slide(body, radius, gateOpen);
export const open = (x: number, z: number) => field.open(x, z);
