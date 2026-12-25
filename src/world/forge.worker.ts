import { cargo } from './kit';
import { makeNow } from './recipes';
import type { ZoneId } from './types';

/** L'atelier, sur son propre fil : fabriquer une zone ne prend aucun temps à l'image, et ne laisse rien à ramasser sur le fil du jeu. */
self.onmessage = ({ data: id }: MessageEvent<ZoneId>) => {
  const data = makeNow(id);
  (self as unknown as Worker).postMessage({ id, data }, cargo(data));
};
