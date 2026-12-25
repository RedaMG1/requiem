// Allège les gestes avant la compression.
const REST = { translation: 'getTranslation', rotation: 'getRotation', scale: 'getScale' };

/**
 * Retire les canaux inutiles, qui pèsent plus lourd que les mouvements eux-mêmes :
 * contrôleurs IK du logiciel d'animation, valeurs qui ne quittent jamais la pose de repos,
 * et l'échelle de la tête, fixée une fois pour toutes par ce script.
 */
export function slimAnimations(root) {
  const joints = new Set(root.listSkins().flatMap(skin => skin.listJoints()));
  for (const clip of root.listAnimations()) {
    for (const channel of clip.listChannels()) {
      const node = channel.getTargetNode();
      const path = channel.getTargetPath();
      const name = node?.getName() ?? '';
      const helper = !node || /IK|control/.test(name) || (!joints.has(node) && !name.startsWith('handslot'));
      const rest = node?.[REST[path]]?.() ?? [];
      const values = channel.getSampler().getOutput().getArray();
      const still = values.every((v, i) => Math.abs(v - rest[i % rest.length]) < 1e-3);
      if (helper || still || (path === 'scale' && name === 'head')) {
        channel.getSampler().dispose();
        channel.dispose();
      }
    }
  }
}
