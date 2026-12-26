import type { Material } from '@babylonjs/core/Materials/material';
import type { MaterialDefines } from '@babylonjs/core/Materials/materialDefines';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { RegisterClass } from '@babylonjs/core/Misc/typeStore';

/** Le plus vif qu'un reflet de tissu ou de peau puisse être, avant la mise au point de l'image. L'acier et l'or n'ont pas de limite. */
const CEILING = 0.02;
/** « Sheen » tout court est déjà pris par Babylon. */
const NAME = 'CalmSheen';

/**
 * Une lanterne tenue contre soi éclaire mille fois plus qu'une lune : en lumière rasante, le moindre reflet devient blanc.
 * Les bras et les manches portaient alors un liseré en pointillés. Ici, un reflet monte de moins en moins vite et ne dépasse jamais `CEILING`.
 */
class CalmSheenPlugin extends MaterialPluginBase {
  constructor(material: Material) {
    // Le nom sert à distinguer ce programme de celui des matières ordinaires.
    super(material, NAME, 210, { CALM_SHEEN: false });
    this._enable(true);
  }

  override getClassName(): string {
    return 'CalmSheenPlugin';
  }

  override prepareDefines(defines: MaterialDefines): void {
    defines.CALM_SHEEN = true;
  }

  override getCustomCode(kind: string): Record<string, string> | null {
    return kind !== 'fragment' ? null : {
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
        #if defined(SPECULARTERM) && defined(METALLICWORKFLOW)
        {
          float glare = max(finalSpecularScaled.r, max(finalSpecularScaled.g, finalSpecularScaled.b));
          finalSpecularScaled *= mix(${CEILING} / (${CEILING} + glare), 1.0, reflectivityOut.metallic);
        }
        #endif`,
    };
  }
}

// Copier une matière recopie ses réglages : Babylon doit savoir retrouver celui-ci par son nom.
RegisterClass('BABYLON.CalmSheenPlugin', CalmSheenPlugin);

/** Calme les reflets d'une étoffe ou d'une peau. À appeler une fois par matière ; la seconde ne fait rien. */
export function calmSheen(material: Material): void {
  if (!material.pluginManager?.getPlugin(NAME)) new CalmSheenPlugin(material);
}
