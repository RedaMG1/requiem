import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import type { Material } from '@babylonjs/core/Materials/material';
import { BoundingInfo } from '@babylonjs/core/Culling/boundingInfo';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Geometry } from '@babylonjs/core/Meshes/geometry';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { PartData } from './types';

/** Ce que chaque point porte, dans l'ordre. Le même pour tout le monde : un seul programme par matière. */
const KINDS = [
  [VertexBuffer.PositionKind, 'positions', 3, 12, VertexBuffer.FLOAT, false],
  [VertexBuffer.NormalKind, 'normals', 3, 4, VertexBuffer.BYTE, true],
  [VertexBuffer.UVKind, 'uvs', 2, 8, VertexBuffer.FLOAT, false],
  [VertexBuffer.ColorKind, 'colors', 4, 4, VertexBuffer.UNSIGNED_BYTE, true],
] as const;

/** Bit qui met la cathédrale à part : la lune ne la touche pas, une lueur rasante la dessine. */
export const APART = 0x10000000;
const SEEN = 0x0fffffff;

function dress(mesh: Mesh, material: Material, apart: boolean): void {
  mesh.material = material;
  mesh.isPickable = false;
  mesh.receiveShadows = true;
  mesh.layerMask = apart ? SEEN | APART : SEEN;
  mesh.freezeWorldMatrix();
  mesh.doNotSyncBoundingInfo = true;
}

/** Envoie les points d'un morceau, une sorte à la fois : un gros envoi d'un coup se verrait. */
export const uploads = (scene: Scene, part: PartData, into: VertexBuffer[]): (() => void)[] =>
  KINDS.map(([kind, field, size, stride, type, normalized]) => () => { into.push(new VertexBuffer(scene.getEngine(), part[field], kind, { updatable: false, stride, size, type, normalized, useBytes: true })); });

/** Fait un maillage d'un morceau, tel quel. Une fois parti, il ne reste rien en mémoire vive. `sent` : ses points, s'ils sont déjà partis. */
export function solidify(scene: Scene, part: PartData, material: Material, apart = false, sent: VertexBuffer[] = []): Mesh {
  if (!sent.length) for (const send of uploads(scene, part, sent)) send();
  const mesh = new Mesh(part.name, scene), geometry = new Geometry(part.name, scene, undefined, false, null);
  geometry.useBoundingInfoFromGeometry = true;
  // L'étendue vient de l'atelier : inutile de relire tous les points.
  (geometry as unknown as { _boundingInfo: BoundingInfo })._boundingInfo = new BoundingInfo(Vector3.FromArray(part.low), Vector3.FromArray(part.high));
  const count = part.positions.length / 3;
  for (const buffer of sent) geometry.setVerticesBuffer(buffer, count);
  geometry.setIndices(part.indices, count);
  geometry.applyToMesh(mesh);
  geometry.clearCachedData();
  mesh.setEnabled(false);
  dress(mesh, material, apart);
  return mesh;
}

/** Le même morceau dans une autre scène, sans rien recopier : les deux lisent les mêmes points. */
export function lend(scene: Scene, from: Mesh, material: Material, apart = false): Mesh {
  const mesh = new Mesh(from.name, scene), source = from.geometry!, geometry = new Geometry(from.name, scene, undefined, false, null), engine = scene.getEngine();
  geometry.useBoundingInfoFromGeometry = true;
  (geometry as unknown as { _boundingInfo: BoundingInfo })._boundingInfo = new BoundingInfo(from.getBoundingInfo().minimum.clone(), from.getBoundingInfo().maximum.clone());
  const count = source.getTotalVertices();
  for (const [kind, , size, stride, type, normalized] of KINDS) geometry.setVerticesBuffer(new VertexBuffer(engine, source.getVertexBuffer(kind)!.getWrapperBuffer(), kind, { updatable: false, stride, size, type, normalized, useBytes: true }), count);
  const inside = geometry as unknown as { _indexBuffer: unknown; _totalIndices: number; _totalVertices: number }, indices = source.getIndexBuffer()!;
  indices.references++;
  inside._indexBuffer = indices;
  inside._totalIndices = source.getTotalIndices();
  geometry.applyToMesh(mesh);
  dress(mesh, material, apart);
  return mesh;
}
