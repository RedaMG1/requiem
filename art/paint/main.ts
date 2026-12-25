import { paintCloth } from './cloth';
import { colorImage, normalImage, surfaceImage } from './picture';
import { paintIron, paintWax, paintWeave } from './surfaces';

/** Toutes les images du jeu, en PNG. `scripts/textures.mjs` les compresse. */
export function paintAll(): Record<string, string> {
  const cloth = paintCloth(), iron = paintIron(), wax = paintWax(), weave = paintWeave();
  return {
    'cloth-color': colorImage(cloth), 'cloth-normal': normalImage(cloth, 2, 0.6), 'cloth-surface': surfaceImage(cloth, 2),
    'iron-color': colorImage(iron), 'iron-normal': normalImage(iron, 1, 0.7), 'iron-surface': surfaceImage(iron),
    'wax-color': colorImage(wax), 'wax-normal': normalImage(wax, 1, 0.5), 'wax-surface': surfaceImage(wax),
    'weave-color': colorImage(weave), 'weave-normal': normalImage(weave, 1, 1),
  };
}
