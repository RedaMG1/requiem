// @ts-nocheck
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { noiseTexture } from '../scene/environment';
import { createSky, HAZE } from './nature';
import { createWorld } from './world';

/** Lumière du dehors, la nuit : la même qu'en se promenant, un peu réchauffée par les bougies du combat. */
const NIGHT = { ambient: 1.75, sky: new Color3(0.34, 0.42, 0.58), ground: new Color3(0.12, 0.09, 0.08), back: 0.85, key: 0.5, lamps: 0.8, fog: new Color3(...HAZE), density: 0.0072, clear: new Color3(...HAZE), exposure: 1.8 };

/** Où l'on se bat dans chaque quartier : le centre du combat, et ce qu'on n'y voit pas. Le nord est toujours derrière l'adversaire. */
export const GROUNDS = [
  { x: 0, z: -37.2, hide: ['cloister', 'graves', 'altars'] },
  { x: -34, z: -44.6, hide: ['graves', 'altars', 'tree', 'gate-1', 'gate1', 'stairs'] },
  { x: 34, z: -43.5, hide: ['cloister', 'tree', 'gate-1', 'gate1', 'stairs'] },
];

/** Rebâtit le lieu dans la scène du combat, et en fait trois décors qu'on allume un par un. */
export function createStages(scene, stuff) {
  const world = createWorld(scene, stuff), sky = createSky(scene, noiseTexture(scene)), place = new TransformNode('place', scene);
  for (const m of world.meshes) { m.doNotSyncBoundingInfo = false; if (!m.parent) m.parent = place; }
  for (const leaf of world.leaves) leaf.parent = place;
  const zoneOf = m => m.name.replace(/-[^-]*$/, '');
  const off = () => { sky.dome.setEnabled(false); for (const m of world.meshes) m.setEnabled(false); };
  off();
  return GROUNDS.map(({ x, z, hide }) => ({
    mood: NIGHT,
    show(on) {
      if (!on) return off();
      place.position.set(-x, 0, -z);
      sky.dome.setEnabled(true);
      for (const m of world.meshes) { const seen = !hide.includes(zoneOf(m)); m.setEnabled(seen); if (seen) { m.unfreezeWorldMatrix(); m.computeWorldMatrix(true); m.freezeWorldMatrix(); } }
    },
    update(eye, nowMs) { sky.update(eye, nowMs / 1000); },
  }));
}
