import type { Recipe } from './kit';
import { Kit } from './kit';
import { alley, cloister, forecourt, graveyard, jetty, minster, square, town } from './recipes/city';
import { hollow, orchard, shore } from './recipes/valley';
import { ZONE_IDS, type ZoneData, type ZoneId } from './types';

/** La recette de chaque zone. Ajouter un lieu, c'est ajouter une ligne ici et une dans `zones.ts`. */
const RECIPES: Readonly<Record<ZoneId, Recipe>> = { orchard, hollow, shore, jetty, alley, square, cloister, graveyard, forecourt, minster, town };

/** Fabrique une zone, en s'arrêtant de temps en temps. La même recette donne toujours le même lieu. */
export function* make(id: ZoneId): Generator<void, ZoneData> {
  const kit = new Kit(101 + ZONE_IDS.indexOf(id) * 1000);
  yield* RECIPES[id](kit);
  return yield* kit.finish(id);
}

/** D'une traite, là où rien n'attend. */
export function makeNow(id: ZoneId): ZoneData {
  const work = make(id);
  for (;;) { const step = work.next(); if (step.done) return step.value; }
}
