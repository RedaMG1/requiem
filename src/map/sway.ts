// @ts-nocheck
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { smoothDamp } from './smooth';

/** Fait vivre la robe : le bas traîne derrière le mouvement, dépasse à l'arrêt, puis se calme. Calculé par la carte graphique. */
class SwayPlugin extends MaterialPluginBase {
  swing = [0, 0, 0, 0];
  constructor(material) { super(material, 'Sway', 200, { SWAY: false }); this._enable(true); }
  getClassName() { return 'SwayPlugin'; }
  prepareDefines(defines) { defines.SWAY = true; }
  getAttributes(attributes) { attributes.push('cloth'); }
  getUniforms() { return { ubo: [{ name: 'clothSwing', size: 4, type: 'vec4' }], vertex: 'uniform vec4 clothSwing;' }; }
  bindForSubMesh(ubo) { ubo.updateFloat4('clothSwing', ...this.swing); }
  getCustomCode(kind) {
    return kind !== 'vertex' ? null : {
      CUSTOM_VERTEX_DEFINITIONS: 'attribute float cloth;',
      CUSTOM_VERTEX_UPDATE_WORLDPOS: `{ float hem = cloth * cloth; float ripple = sin(clothSwing.w + worldPos.x * 3.1 + worldPos.z * 2.7 + cloth * 2.2) * clothSwing.z;
        worldPos.xz += clothSwing.xy * hem + normalize(clothSwing.yx * vec2(1.0, -1.0) + 0.0001) * ripple * hem; worldPos.y += length(clothSwing.xy) * hem * 0.22; }`,
    };
  }
}

export function createSway(mesh) {
  const bones = mesh.skeleton.bones.map(b => b.name), hips = bones.indexOf('hips');
  const p = mesh.getVerticesData('position'), w = mesh.getVerticesData('matricesWeights'), j = mesh.getVerticesData('matricesIndices'), count = p.length / 3;
  const cloth = new Float32Array(count); let low = Infinity, high = -Infinity;
  const own = i => { let sum = 0; for (let k = 0; k < 4; k++) if (j[i * 4 + k] === hips) sum += w[i * 4 + k]; return sum; };
  for (let i = 0; i < count; i++) if (own(i) > 0.9) { low = Math.min(low, p[i * 3 + 1]); high = Math.max(high, p[i * 3 + 1]); }
  // Le frère porte sa souplesse dans le rouge de ses points ; sinon elle se déduit de la hauteur.
  const red = mesh.name === 'Corps' ? mesh.getVerticesData('color') : null;
  if (red) for (let i = 0; i < count; i++) cloth[i] = red[i * (red.length / count)];
  else for (let i = 0; i < count; i++) if (own(i) > 0.9) cloth[i] = Math.max(0, (high - p[i * 3 + 1]) / (high - low) * 1.12 - 0.12);
  mesh.setVerticesData('cloth', cloth, false, 1);
  const plugin = new SwayPlugin(mesh.material), x = { value: 0, speed: 0 }, z = { value: 0, speed: 0 };
  let time = 0;
  return {
    cloth,
    update(dt, vx, vz, phase, speed) {
      time += dt * (1.6 + speed * 1.5);
      // Ressort léger : il oscille une fois, comme une étoffe lourde.
      for (const [s, v] of [[x, vx], [z, vz]]) { s.speed += (-58 * (s.value + v * 0.058) - 8.5 * s.speed) * dt; s.value += s.speed * dt; }
      plugin.swing[0] = x.value; plugin.swing[1] = z.value; plugin.swing[2] = 0.012 + 0.008 * speed; plugin.swing[3] = time;
    },
  };
}
