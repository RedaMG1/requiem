// @ts-nocheck
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';

/** Rassemble des volumes simples par matière, et plaque la pierre à l'échelle réelle sur chaque face. */
export class Builder {
  groups = new Map();
  constructor(scene, name) { this.scene = scene; this.name = name; }
  add(mesh, material, tint = 1, tile = 4) {
    // Une couleur unie partage la même matière que les autres : la teinte est portée par les sommets.
    if (material.base) { const k = Array.isArray(tint) ? tint : [tint, tint, tint]; tint = material.base.map((v, i) => v * k[i]); material = material.material; }
    mesh.computeWorldMatrix(true);
    mesh.bakeCurrentTransformIntoVertices();
    mesh.convertToUnIndexedMesh();
    const p = mesh.getVerticesData('position'), n = new Float32Array(p.length), uv = new Float32Array(p.length / 3 * 2), c = new Float32Array(p.length / 3 * 4);
    const old = mesh.getVerticesData('normal');
    const shade = Array.isArray(tint) ? tint : [tint, tint, tint];
    for (let i = 0; i < p.length; i += 9) {
      const ax = p[i + 3] - p[i], ay = p[i + 4] - p[i + 1], az = p[i + 5] - p[i + 2], bx = p[i + 6] - p[i], by = p[i + 7] - p[i + 1], bz = p[i + 8] - p[i + 2];
      const x = Math.abs(ay * bz - az * by), y = Math.abs(az * bx - ax * bz), z = Math.abs(ax * by - ay * bx);
      for (let k = 0; k < 3; k++) {
        const o = i + k * 3, j = o / 3;
        const [u, v] = y >= x && y >= z ? [p[o], p[o + 2]] : x >= z ? [p[o + 2], p[o + 1]] : [p[o], p[o + 1]];
        uv[j * 2] = u / tile; uv[j * 2 + 1] = v / tile;
        c.set([shade[0], shade[1], shade[2], 1], j * 4);
      }
    }
    n.set(old);
    mesh.setVerticesData('uv', uv); mesh.setVerticesData(VertexBuffer.ColorKind, c); mesh.setVerticesData('normal', n);
    mesh.material = null;
    (this.groups.get(material) ?? this.groups.set(material, []).get(material)).push(mesh);
    return mesh;
  }
  tube(points, radius, material, tint = 1, sides = 7) {
    const m = CreateTube('t', { path: points.map(p => new Vector3(...p)), radiusFunction: typeof radius === 'function' ? i => radius(i / (points.length - 1)) : undefined, radius: typeof radius === 'number' ? radius : 0.1, tessellation: sides, cap: Mesh.CAP_ALL }, this.scene);
    return this.add(m, material, tint);
  }
  build() {
    return [...this.groups].map(([material, parts]) => {
      const mesh = parts.length > 1 ? Mesh.MergeMeshes(parts, true, true) : parts[0];
      mesh.name = `${this.name}-${material.name}`; mesh.material = material; mesh.isPickable = false; mesh.receiveShadows = true; mesh.freezeWorldMatrix(); mesh.doNotSyncBoundingInfo = true;
      return mesh;
    });
  }
}
