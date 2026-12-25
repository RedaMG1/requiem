// @ts-nocheck
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { noiseTexture } from '../scene/environment';
import { FIGHT_VIEW, isSeen } from './areas';
import { createSky, HAZE } from './nature';
import { GROUNDS } from './plan';
import { createWorld } from './world';

/** Lumière du dehors, la nuit : la même qu'en se promenant, un peu réchauffée par les bougies du combat. */
const NIGHT = { ambient: 1.75, sky: new Color3(0.34, 0.42, 0.58), ground: new Color3(0.12, 0.09, 0.08), back: 0.62, key: 0.5, lamps: 0.8, fog: new Color3(...HAZE), density: 0.0072, clear: new Color3(...HAZE), exposure: 1.8 };

/** Vers où regarde une caméra, dans ce repère droitier. */
const AHEAD = new Vector3(0, 0, -1);

/** Rebâtit le lieu dans la scène du combat, et en fait un décor par quartier, allumés un par un. Rend `quartier → décor`. */
export function createStages(scene, stuff) {
  const world = createWorld(scene, stuff, true), sky = createSky(scene, noiseTexture(scene)), place = new TransformNode('place', scene);
  for (const m of world.meshes) { m.doNotSyncBoundingInfo = false; if (!m.parent) m.parent = place; }
  for (const leaf of world.leaves) leaf.parent = place;
  const off = () => { sky.dome.setEnabled(false); for (const m of world.meshes) m.setEnabled(false); };
  off();
  const zoned = world.meshes.map(m => [m, m.group]), alley = zoned.filter(([, zone]) => zone === 'alley').map(([m]) => m);
  const forward = new Vector3();
  /** Sur la place, la ruelle n'apparaît que quand la caméra regarde vers elle. */
  return Object.fromEntries(Object.entries(GROUNDS).map(([name, { x, z }]) => [name, {
    mood: NIGHT,
    show(on) {
      if (!on) return off();
      place.position.set(-x, 0, -z);
      sky.dome.setEnabled(true);
      for (const [m, zone] of zoned) { const seen = isSeen(zone, FIGHT_VIEW[name]); m.setEnabled(seen); if (seen || zone === 'alley') { m.unfreezeWorldMatrix(); m.computeWorldMatrix(true); m.freezeWorldMatrix(); } }
    },
    update(eye, nowMs) {
      sky.update(eye, nowMs / 1000); if (name !== 'square') return;
      scene.activeCamera.getDirectionToRef(AHEAD, forward); const seen = forward.z > 0.1 && eye.z < 5.4;
      for (const m of alley) if (m.isEnabled() !== seen) m.setEnabled(seen);
    },
  }]));
}
