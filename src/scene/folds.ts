import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';

/** Déplace chaque point d'une pièce, puis refait ses normales. Une pièce tournée se referme sans couture. */
export function fold(mesh: Mesh, move: (point: Vector3) => void): Mesh {
  const at = mesh.getVerticesData(VertexBuffer.PositionKind)!;
  const point = new Vector3();
  for (let i = 0; i < at.length; i += 3) {
    Vector3.FromArrayToRef(at, i, point);
    move(point);
    point.toArray(at, i);
  }
  const normals = new Float32Array(at.length);
  VertexData.ComputeNormals(at, mesh.getIndices(), normals);
  // Deux points au même endroit appartiennent à la même surface : ils partagent leur normale.
  const seen = new Map<string, number[]>();
  for (let i = 0; i < at.length; i += 3) {
    const key = [at[i]!, at[i + 1]!, at[i + 2]!].map(v => Math.round(v * 1e4)).join();
    const twins = seen.get(key);
    if (twins) twins.push(i);
    else seen.set(key, [i]);
  }
  for (const twins of seen.values()) {
    if (twins.length < 2) continue;
    const sum = twins.reduce((total, i) => total.addInPlaceFromFloats(normals[i]!, normals[i + 1]!, normals[i + 2]!), new Vector3()).normalize();
    for (const i of twins) sum.toArray(normals, i);
  }
  mesh.setVerticesData(VertexBuffer.PositionKind, at);
  mesh.setVerticesData(VertexBuffer.NormalKind, normals);
  return mesh;
}
