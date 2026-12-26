// @ts-nocheck
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { createRng } from '../core/rng';
import { BANDS, bandV, PANES, SHEET_METRES } from './trim';

/** Rassemble des volumes simples par matière, et plaque la pierre à l'échelle réelle sur chaque face. */
export class Builder {
  groups = new Map();
  /** Pour ne jamais voir deux fois le même nœud du bois. À part : il ne change pas la disposition du lieu. */
  luck = createRng(4242);
  constructor(scene, name) { this.scene = scene; this.name = name; }
  /** `turn` : la façade suit l'orientation de la maison. `own` : le volume a déjà ses coordonnées d'image. */
  add(mesh, material, tint = 1, tile = 4, turn = 0, own = false) {
    // Les petites matières tiennent sur une seule planche (voir `trim.ts`) : la teinte est portée par les sommets.
    if (material.base) { if (!own) this.lay(mesh, material.band); own = true; const k = Array.isArray(tint) ? tint : [tint, tint, tint]; tint = material.base.map((v, i) => v * k[i]); material = material.material; }
    const cos = Math.cos(turn), sin = Math.sin(turn);
    mesh.computeWorldMatrix(true);
    mesh.bakeCurrentTransformIntoVertices();
    mesh.convertToUnIndexedMesh();
    const p = mesh.getVerticesData('position'), n = new Float32Array(p.length), uv = own ? mesh.getVerticesData('uv') : new Float32Array(p.length / 3 * 2), c = new Float32Array(p.length / 3 * 4);
    const old = mesh.getVerticesData('normal');
    const shade = Array.isArray(tint) ? tint : [tint, tint, tint];
    for (let i = 0; i < p.length; i += 9) {
      const ax = p[i + 3] - p[i], ay = p[i + 4] - p[i + 1], az = p[i + 5] - p[i + 2], bx = p[i + 6] - p[i], by = p[i + 7] - p[i + 1], bz = p[i + 8] - p[i + 2];
      const wx = ay * bz - az * by, y = Math.abs(az * bx - ax * bz), wz = ax * by - ay * bx, x = Math.abs(wx * cos - wz * sin), z = Math.abs(wx * sin + wz * cos);
      for (let k = 0; k < 3; k++) {
        const o = i + k * 3, j = o / 3;
        if (!own) {
          const px = p[o] * cos - p[o + 2] * sin, pz = p[o] * sin + p[o + 2] * cos;
          const [u, v] = y >= x && y >= z ? [px, pz] : x >= z ? [pz, p[o + 1]] : [px, p[o + 1]];
          uv[j * 2] = u / tile; uv[j * 2 + 1] = v / tile;
        }
        c.set([shade[0], shade[1], shade[2], 1], j * 4);
      }
    }
    n.set(old);
    mesh.setVerticesData('uv', uv); mesh.setVerticesData(VertexBuffer.ColorKind, c); mesh.setVerticesData('normal', n);
    mesh.material = null;
    (this.groups.get(material) ?? this.groups.set(material, []).get(material)).push(mesh);
    return mesh;
  }
  /** Couche un volume dans une bande de la planche : le fil du bois suit toujours la plus grande longueur. */
  lay(mesh, name) {
    const p = mesh.getVerticesData('position'), n = mesh.getVerticesData('normal'), uv = new Float32Array(p.length / 3 * 2), low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < p.length; i++) { low[i % 3] = Math.min(low[i % 3], p[i]); high[i % 3] = Math.max(high[i % 3], p[i]); }
    const size = high.map((v, k) => v - low[k]), shift = this.luck.next(), slip = this.luck.next();
    for (let i = 0; i < p.length; i += 3) {
      const a = [Math.abs(n[i]), Math.abs(n[i + 1]), Math.abs(n[i + 2])], face = a.indexOf(Math.max(...a)), [s, t] = [0, 1, 2].filter(k => k !== face), [long, wide] = size[s] >= size[t] ? [s, t] : [t, s];
      const share = Math.min(1, size[wide] / BANDS[name].metres), across = (p[i + wide] - low[wide]) / (size[wide] || 1) * share + slip * (1 - share);
      uv[i / 3 * 2] = p[i + long] / SHEET_METRES + shift; uv[i / 3 * 2 + 1] = bandV(name, across);
    }
    mesh.setVerticesData('uv', uv);
  }
  box(x, y, z, w, h, d, material, tint = 1, turn = 0, tilt = 0, tile = 4) {
    const m = CreateBox('b', { width: w, height: h, depth: d }, this.scene);
    if (material.base) this.lay(m, material.band);
    m.position.set(x, y + h / 2, z); m.rotation.set(0, turn, tilt);
    return this.add(m, material, tint, tile, turn, Boolean(material.base));
  }
  /** Pièce de bois ou de pierre plaquée sur une façade : sa face arrière, contre le mur, n'est pas dessinée. */
  batten(x, y, z, w, h, d, material, tint = 1, turn = 0, tilt = 0) {
    const m = CreateBox('b', { width: w, height: h, depth: d }, this.scene), n = m.getVerticesData('normal');
    m.setIndices(m.getIndices().filter((_, i, all) => n[all[i - i % 3] * 3 + 2] > -0.5));
    if (material.base) this.lay(m, material.band);
    m.position.set(x, y + h / 2, z); m.rotation.set(0, turn, tilt);
    return this.add(m, material, tint, 4, turn, Boolean(material.base));
  }
  /** Les deux pans d'un toit, avec leur épaisseur, posés sur le pignon. Les rangs d'ardoises suivent la gouttière. */
  slopes(x, y, z, w, h, d, material, tint = 1, turn = 0, thick = 0.16) {
    const W = w / 2, D = d / 2, long = Math.hypot(W, h), positions = [], normals = [], uvs = [], indices = [], luck = this.luck.next();
    const face = (corners, normal, spots) => { const k = positions.length / 3; for (const c of corners) positions.push(...c); for (let i = 0; i < 4; i++) { normals.push(...normal); uvs.push(...spots[i].map(v => v / 4 + luck)); } indices.push(k, k + 2, k + 1, k, k + 3, k + 2); };
    for (const s of [-1, 1]) {
      const n = [s * h / long, W / long, 0], up = p => p.map((v, i) => v + n[i] * thick), a = [s * W, 0, s * D], b = [s * W, 0, -s * D], c = [0, h, -s * D], e = [0, h, s * D], [A, B, C, E] = [a, b, c, e].map(up); C[0] = E[0] = 0; C[1] = E[1] = h + thick * long / W;
      face([A, B, C, E], n, [[0, 0], [d, 0], [d, long], [0, long]]);
      face([b, a, e, c], n.map(v => -v), [[0, 0], [d, 0], [d, long], [0, long]]);
      face([b, B, A, a].reverse(), [n[1] * s, -n[0] * s, 0], [[0, 0], [d, 0], [d, thick], [0, thick]]);
      face([a, A, E, e].reverse(), [0, 0, s], [[0, 0], [0, thick], [long, thick], [long, 0]]);
      face([c, C, B, b].reverse(), [0, 0, -s], [[0, 0], [0, thick], [long, thick], [long, 0]]);
    }
    const m = new Mesh('s', this.scene), data = new VertexData(); Object.assign(data, { positions, normals, indices, uvs }); data.applyToMesh(m);
    m.position.set(x, y, z); m.rotation.y = turn;
    return this.add(m, material, tint, 4, turn, true);
  }
  /** Une fenêtre éclairée : une des huit vues de `town-panes`, bord à bord sur sa grande face. */
  pane(x, y, z, w, h, d, material, view, turn = 0) {
    const m = CreateBox('p', { width: w, height: h, depth: d }, this.scene), p = m.getVerticesData('position'), uv = m.getVerticesData('uv'), column = view % PANES.columns, row = Math.floor(view / PANES.columns) % PANES.rows, n = m.getVerticesData('normal');
    m.setIndices(m.getIndices().filter((_, i, all) => n[all[i - i % 3] * 3 + 2] > 0.5)); // seule la face vers la rue se voit
    for (let i = 0; i < p.length / 3; i++) { uv[i * 2] = (column + 0.5 + p[i * 3] / w * 0.97) / PANES.columns; uv[i * 2 + 1] = 1 - (row + 0.5 - p[i * 3 + 1] / h * 0.97) / PANES.rows; }
    m.setVerticesData('uv', uv); m.position.set(x, y + h / 2, z); m.rotation.y = turn;
    m.light = { x, y: y + h / 2, z, nx: Math.sin(turn), nz: Math.cos(turn), area: w * h };
    return this.add(m, material, 1, 4, turn, true);
  }
  /** Fût ou flèche : `sides` à 4 pour une pyramide, à 8 pour un clocher. */
  cone(x, y, z, bottom, top, h, material, tint = 1, sides = 8, turn = 0) {
    const m = CreateCylinder('c', { height: h, diameterBottom: bottom, diameterTop: top, tessellation: sides }, this.scene);
    if (material.base) this.wrap(m, material.band, h, Math.PI * Math.max(bottom, top));
    m.position.set(x, y + h / 2, z); m.rotation.y = turn;
    return this.add(m, material, tint, 4, 0, Boolean(material.base));
  }
  /** Enroule une bande de la planche autour d'un fût : elle fait l'aller et le retour, donc pas de couture. */
  wrap(mesh, name, long, around, lengthwise = 1) {
    const uv = mesh.getVerticesData('uv'), shift = this.luck.next(), share = Math.min(1, around / 2 / BANDS[name].metres), slip = this.luck.next() * (1 - share);
    for (let i = 0; i < uv.length; i += 2) { const along = uv[i + lengthwise], turn = uv[i + 1 - lengthwise]; uv[i] = along * long / SHEET_METRES + shift; uv[i + 1] = bandV(name, slip + share * (1 - Math.abs(turn * 2 - 1))); }
    mesh.setVerticesData('uv', uv);
  }
  /** Toit à deux pentes, l'arête suivant la profondeur. */
  roof(x, y, z, w, h, d, material, tint = 1, turn = 0) {
    const [W, D] = [w / 2, d / 2], A = [-W, 0, D], B = [W, 0, D], C = [0, h, D], E = [-W, 0, -D], F = [W, 0, -D], G = [0, h, -D];
    const faces = [[A, B, C], [F, E, G], [B, F, G], [B, G, C], [E, A, C], [E, C, G], [A, E, F], [A, F, B]];
    const positions = [], normals = [], indices = [], uvs = [], slope = Math.hypot(W, h) / (h || 1);
    for (const [p, q, r] of faces) {
      const u = q.map((v, i) => v - p[i]), v = r.map((n, i) => n - p[i]);
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n);
      const k = positions.length / 3;
      positions.push(...p, ...q, ...r); for (let i = 0; i < 3; i++) normals.push(n[0] / l, n[1] / l, n[2] / l);
      // Les formes de Babylon tournent dans l'autre sens que leur normale.
      indices.push(k, k + 2, k + 1);
      // Les rangs suivent la gouttière, à l'échelle réelle dans la pente. Le pignon se lit de face.
      const gable = Math.abs(n[2]) > Math.abs(n[0]) && Math.abs(n[2]) > Math.abs(n[1]);
      for (const o of [p, q, r]) uvs.push(((gable ? o[0] : o[2]) + x + z) / 4, (n[1] / l < -0.5 ? o[0] : gable ? o[1] : o[1] * slope) / 4);
    }
    const m = new Mesh('r', this.scene), data = new VertexData(); Object.assign(data, { positions, normals, indices, uvs }); data.applyToMesh(m);
    m.position.set(x, y, z); m.rotation.y = turn;
    return this.add(m, material, tint, 4, turn, !material.base);
  }
  tube(points, radius, material, tint = 1, sides = 7) {
    const m = CreateTube('t', { path: points.map(p => new Vector3(...p)), radiusFunction: typeof radius === 'function' ? i => radius(i / (points.length - 1)) : undefined, radius: typeof radius === 'number' ? radius : 0.1, tessellation: sides, cap: Mesh.CAP_ALL }, this.scene);
    if (material.base) {
      let long = 0; for (let i = 1; i < points.length; i++) long += Math.hypot(...points[i].map((v, k) => v - points[i - 1][k]));
      this.wrap(m, material.band, long, 6.28 * (typeof radius === 'number' ? radius : 0.4), 0);
    }
    return this.add(m, material, tint, 4, 0, Boolean(material.base));
  }
  /** Arc brisé entre deux points de même hauteur. */
  arch(x0, z0, x1, z1, y, rise, radius, material, tint = 1) {
    for (const [ax, az, bx, bz] of [[x0, z0, x1, z1], [x1, z1, x0, z0]]) {
      const pts = Array.from({ length: 9 }, (_, i) => { const t = i / 8, k = 1 - Math.cos(t * 1.12), s = 0.5 * k / (1 - Math.cos(1.12)); return [ax + (bx - ax) * s, y + rise * Math.sin(t * 1.12) / Math.sin(1.12), az + (bz - az) * s]; });
      this.tube(pts, radius, material, tint, 6);
    }
  }
  /** Les fenêtres éteintes que l'on peut rallumer : où elles sont dans le maillage, et de quoi les faire apparaître. */
  sleepers = [];
  /** Les fenêtres éclairées dès le début : elles réchauffent la rue, voir `glow.ts`. */
  panes = [];
  build() {
    return [...this.groups].map(([material, parts]) => {
      const asleep = []; let start = 0;
      for (const part of parts) { const count = part.getTotalVertices() * 3; if (part.asleep) asleep.push({ ...part.asleep, light: part.light, start, count }); else if (part.light) this.panes.push(part.light); start += count; }
      const mesh = parts.length > 1 ? Mesh.MergeMeshes(parts, true, true) : parts[0];
      mesh.name = `${this.name}-${material.name}`; mesh.group = this.name; mesh.material = material; mesh.isPickable = false; mesh.receiveShadows = true; mesh.freezeWorldMatrix(); mesh.doNotSyncBoundingInfo = true;
      if (asleep.length) this.sleepers.push({ mesh, windows: asleep });
      return mesh;
    });
  }
}
