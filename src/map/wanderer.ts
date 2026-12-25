// @ts-nocheck
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateLathe } from '@babylonjs/core/Meshes/Builders/latheBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { lanternHead } from '../scene/costume';
import { Builder } from './build';
import { plainMaterial } from './stone';

/** Le veilleur errant : longue robe noire, mains jointes, et une lanterne de fer à la place de la tête. */
export function createWanderer(scene) {
  const root = new TransformNode('wanderer', scene);
  const cloth = plainMaterial(scene, 'shroud', [0.035, 0.032, 0.04], 0.8);
  cloth.backFaceCulling = false; cloth.twoSidedLighting = true;
  const profile = [[0.95, 0], [0.8, 0.5], [0.62, 1.2], [0.5, 2.0], [0.56, 2.5], [0.46, 2.82], [0.24, 2.98]];
  const robe = CreateLathe('robe', { shape: profile.map(([x, y]) => new Vector3(x, y, 0)), tessellation: 26 }, scene);
  const p = robe.getVerticesData('position');
  for (let i = 0; i < p.length; i += 3) { const a = Math.atan2(p[i], p[i + 2]), k = Math.max(0, 1 - p[i + 1] / 2.4), f = 1 + k * 0.16 * Math.sin(a * 9); p[i] *= f; p[i + 2] *= f * 0.9; if (p[i + 1] < 0.1) p[i + 1] += 0.1 * Math.sin(a * 5); }
  robe.setVerticesData('position', p); const n = []; VertexData.ComputeNormals(p, robe.getIndices(), n, { useRightHandedSystem: true }); robe.setVerticesData('normal', n);
  robe.material = cloth; robe.parent = root;
  const fire = plainMaterial(scene, 'lantern-fire', [0, 0, 0], 1, 0, [3.2, 1.3, 0.35]), iron = plainMaterial(scene, 'lantern-iron', [0.16, 0.125, 0.095], 0.46, 0.85);
  iron.backFaceCulling = false; iron.twoSidedLighting = true;
  const neck = new TransformNode('neck', scene); neck.parent = root; neck.position.set(0, 3.42, 0.04); neck.scaling.setAll(1.18);
  const { meshes: head } = lanternHead(scene, iron, cloth, fire, neck);
  const b = new Builder(scene, 'sleeves'); for (const s of [-1, 1]) b.tube([[s * 0.4, 2.62, 0.02], [s * 0.66, 2.2, 0.28], [s * 0.42, 1.92, 0.62], [s * 0.06, 1.86, 0.72]], t => 0.17 + 0.07 * t, cloth, 1, 9);
  // Tout le tissu en un seul maillage : trois dessins par veilleur, pas un de plus.
  const [collar, cage, flame] = head, bare = m => { m.setParent(null); m.bakeCurrentTransformIntoVertices(); m.setVerticesData('color', new Array(m.getTotalVertices() * 4).fill(1)); if (m.isUnIndexed) m.setIndices(Array.from({ length: m.getTotalVertices() }, (_, i) => i)); m.isUnIndexed = false; return m; };
  const veil = Mesh.MergeMeshes([robe, collar, ...b.build()].map(m => { m.unfreezeWorldMatrix(); m.doNotSyncBoundingInfo = false; return bare(m); }), true, true); veil.name = 'robe'; veil.material = cloth; veil.parent = root;
  const parts = [veil, cage, flame];
  for (const m of parts) { m.unfreezeWorldMatrix?.(); m.doNotSyncBoundingInfo = false; m.isPickable = false; m.receiveShadows = false; }
  return { root, parts, fire, flame };
}
