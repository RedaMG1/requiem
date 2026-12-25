import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import type { Shape } from './shape';

/** Envoie une forme à la carte graphique. `skinned` : la pièce suit les os. `wind` : ses points portent leur prise au vent. */
export function toMesh(shape: Shape, scene: Scene, name: string, { skinned = false, wind = false } = {}): Mesh {
  const mesh = new Mesh(name, scene), data = new VertexData(), count = shape.positions.length / 3;
  data.positions = new Float32Array(shape.positions);
  data.normals = new Float32Array(shape.normals);
  data.uvs = new Float32Array(shape.uvs);
  data.colors = new Float32Array(shape.colors);
  data.indices = count > 65535 ? new Uint32Array(shape.indices) : new Uint16Array(shape.indices);
  if (skinned) {
    const at = new Float32Array(count * 4), weight = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      at[i * 4] = shape.bones[i]!;
      weight[i * 4] = 1;
    }
    data.matricesIndices = at;
    data.matricesWeights = weight;
  }
  data.applyToMesh(mesh);
  if (wind) mesh.setVerticesData('sway', new Float32Array(shape.sways), false, 1);
  mesh.isPickable = false;
  mesh.receiveShadows = true;
  mesh.freezeWorldMatrix();
  mesh.doNotSyncBoundingInfo = true;
  mesh.alwaysSelectAsActiveMesh = skinned;
  if (skinned) mesh.numBoneInfluencers = 1;
  return mesh;
}
