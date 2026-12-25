// @ts-nocheck
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';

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
  box(x, y, z, w, h, d, material, tint = 1, turn = 0, tilt = 0, tile = 4) {
    const m = CreateBox('b', { width: w, height: h, depth: d }, this.scene);
    m.position.set(x, y + h / 2, z); m.rotation.set(0, turn, tilt);
    return this.add(m, material, tint, tile);
  }
  /** Fût ou flèche : `sides` à 4 pour une pyramide, à 8 pour un clocher. */
  cone(x, y, z, bottom, top, h, material, tint = 1, sides = 8, turn = 0) {
    const m = CreateCylinder('c', { height: h, diameterBottom: bottom, diameterTop: top, tessellation: sides }, this.scene);
    m.position.set(x, y + h / 2, z); m.rotation.y = turn;
    return this.add(m, material, tint);
  }
  /** Toit à deux pentes, l'arête suivant la profondeur. */
  roof(x, y, z, w, h, d, material, tint = 1, turn = 0) {
    const [W, D] = [w / 2, d / 2], A = [-W, 0, D], B = [W, 0, D], C = [0, h, D], E = [-W, 0, -D], F = [W, 0, -D], G = [0, h, -D];
    const faces = [[A, B, C], [F, E, G], [B, F, G], [B, G, C], [E, A, C], [E, C, G], [A, E, F], [A, F, B]];
    const positions = [], normals = [], indices = [];
    for (const [p, q, r] of faces) {
      const u = q.map((v, i) => v - p[i]), v = r.map((n, i) => n - p[i]);
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n);
      const k = positions.length / 3;
      positions.push(...p, ...q, ...r); for (let i = 0; i < 3; i++) normals.push(n[0] / l, n[1] / l, n[2] / l);
      // Les formes de Babylon tournent dans l'autre sens que leur normale.
      indices.push(k, k + 2, k + 1);
    }
    const m = new Mesh('r', this.scene), data = new VertexData(); Object.assign(data, { positions, normals, indices, uvs: new Array(positions.length / 3 * 2).fill(0) }); data.applyToMesh(m);
    m.position.set(x, y, z); m.rotation.y = turn;
    return this.add(m, material, tint);
  }
  tube(points, radius, material, tint = 1, sides = 7) {
    const m = CreateTube('t', { path: points.map(p => new Vector3(...p)), radiusFunction: typeof radius === 'function' ? i => radius(i / (points.length - 1)) : undefined, radius: typeof radius === 'number' ? radius : 0.1, tessellation: sides, cap: Mesh.CAP_ALL }, this.scene);
    return this.add(m, material, tint);
  }
  /** Arc brisé entre deux points de même hauteur. */
  arch(x0, z0, x1, z1, y, rise, radius, material, tint = 1) {
    for (const [ax, az, bx, bz] of [[x0, z0, x1, z1], [x1, z1, x0, z0]]) {
      const pts = Array.from({ length: 9 }, (_, i) => { const t = i / 8, k = 1 - Math.cos(t * 1.12), s = 0.5 * k / (1 - Math.cos(1.12)); return [ax + (bx - ax) * s, y + rise * Math.sin(t * 1.12) / Math.sin(1.12), az + (bz - az) * s]; });
      this.tube(pts, radius, material, tint, 6);
    }
  }
  build() {
    return [...this.groups].map(([material, parts]) => {
      const mesh = parts.length > 1 ? Mesh.MergeMeshes(parts, true, true) : parts[0];
      mesh.name = `${this.name}-${material.name}`; mesh.group = this.name; mesh.material = material; mesh.isPickable = false; mesh.receiveShadows = true; mesh.freezeWorldMatrix(); mesh.doNotSyncBoundingInfo = true;
      return mesh;
    });
  }
}
