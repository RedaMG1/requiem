import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Scene } from '@babylonjs/core/scene';
import { floorAt } from './stroll';

/** Ce qui pose son ombre au sol : un pied, ou le bas du corps entier. `reach` : son rayon. `rest` : sa hauteur quand il est posé. `dark` : sa force. */
export interface Pad { readonly node: TransformNode; readonly reach: number; readonly rest: number; readonly dark: number }

/** Un centre, un anneau à mi-chemin, un bord invisible. `HALF` : ce qui reste de l'ombre à mi-chemin. */
const SIDES = 14, POINTS = 1 + 2 * SIDES, HALF = 0.62;
/** Au-dessus du sol, pour ne pas se battre avec lui, et hauteur où l'ombre a tout à fait disparu. */
const LIFT = 0.022, GONE = 0.42;
const COS = Float32Array.from({ length: SIDES }, (_, i) => Math.cos((i / SIDES) * Math.PI * 2)), SIN = Float32Array.from({ length: SIDES }, (_, i) => Math.sin((i / SIDES) * Math.PI * 2));

/** Force de l'ombre selon la hauteur du pied : pleine au sol, nulle quand il est en l'air ou sur un lit. */
export const pressed = (height: number, rest: number): number => {
  const k = Math.min(1, Math.max(0, (height - rest) / GONE));
  return (1 - k) * (1 - k);
};

/**
 * L'ombre courte sous les pieds. Les bougies, le feu et la lanterne n'en projettent pas : sans elle, on flotte au-dessus des dalles.
 * Tout le monde tient dans un seul maillage, donc un seul dessin.
 */
export function createFooting(scene: Scene, pads: readonly Pad[]): { readonly mesh: Mesh; update(): void } {
  const positions = new Float32Array(pads.length * POINTS * 3), colors = new Float32Array(pads.length * POINTS * 4);
  const indices: number[] = [];
  for (let p = 0; p < pads.length; p++) {
    const first = p * POINTS, inner = first + 1, outer = inner + SIDES;
    for (let i = 0; i < SIDES; i++) {
      const next = (i + 1) % SIDES;
      indices.push(first, inner + i, inner + next, inner + i, outer + i, outer + next, inner + i, outer + next, inner + next);
    }
  }
  const mesh = new Mesh('footing', scene), data = new VertexData();
  Object.assign(data, { positions, colors, indices });
  data.applyToMesh(mesh, true);
  const place = mesh.getVertexBuffer(VertexBuffer.PositionKind)!, shade = mesh.getVertexBuffer(VertexBuffer.ColorKind)!;
  mesh.hasVertexAlpha = true;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.freezeWorldMatrix();
  const material = new StandardMaterial('footing', scene);
  material.disableLighting = true;
  material.diffuseColor = material.specularColor = material.emissiveColor = Color3.Black();
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.zOffset = -1;
  mesh.material = material;
  return {
    mesh,
    update() {
      // Écrit sans rien créer : ce code passe à chaque image.
      for (let p = 0; p < pads.length; p++) {
        const { node, reach, rest, dark } = pads[p]!, { x, y, z } = node.getAbsolutePosition(), first = p * POINTS;
        const ground = node.isEnabled() ? floorAt(x, z) : 0, strength = node.isEnabled() ? dark * pressed(y - ground, rest) : 0;
        colors[first * 4 + 3] = strength;
        for (let i = 0; i < SIDES; i++) colors[(first + 1 + i) * 4 + 3] = strength * HALF;
        // En l'air, elle ne se voit pas : inutile de la placer.
        if (strength === 0) continue;
        // Une ombre large suit la pente ; sous un pied, le sol est plat.
        const wide = reach > 0.4, leanX = wide ? floorAt(x + reach, z) - ground : 0, leanZ = wide ? floorAt(x, z + reach) - ground : 0;
        for (let v = 0; v < POINTS; v++) {
          const far = v === 0 ? 0 : v <= SIDES ? 0.5 : 1, i = (v - 1 + SIDES) % SIDES, at = (first + v) * 3;
          const dx = COS[i]! * far, dz = SIN[i]! * far;
          positions[at] = x + dx * reach;
          positions[at + 1] = ground + dx * leanX + dz * leanZ + LIFT;
          positions[at + 2] = z + dz * reach;
        }
      }
      // Droit dans les tampons : `updateVerticesData` ferait vérifier toute la matière à chaque image.
      place.update(positions);
      shade.update(colors);
    },
  };
}
