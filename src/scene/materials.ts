import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';

export interface Surface {
  color: Color3;
  roughness?: number;
  metallic?: number;
  emissive?: Color3;
  twoSided?: boolean;
}

export const rgb = (r: number, g: number, b: number) => new Color3(r, g, b);

/** Tous les matériaux passent par ici, pour réagir de la même façon aux lumières. */
export function createMaterial(scene: Scene, name: string, { color, roughness = 0.9, metallic = 0, emissive, twoSided = false }: Surface): PBRMaterial {
  const material = new PBRMaterial(name, scene);
  material.albedoColor = color;
  material.roughness = roughness;
  material.metallic = metallic;
  material.emissiveColor = emissive ?? Color3.Black();
  material.backFaceCulling = !twoSided;
  material.twoSidedLighting = twoSided;
  material.maxSimultaneousLights = 6;
  return material;
}

/** Matières communes à tous les personnages. La couleur est portée par les sommets. */
export interface Kit {
  matte: PBRMaterial;
  satin: PBRMaterial;
  iron: PBRMaterial;
}

export function createKit(scene: Scene): Kit {
  const white = Color3.White();
  return {
    matte: createMaterial(scene, 'matte', { color: white, roughness: 0.92, twoSided: true }),
    satin: createMaterial(scene, 'satin', { color: white, roughness: 0.42, twoSided: true }),
    iron: createMaterial(scene, 'iron', { color: white, roughness: 0.4, metallic: 0.88, twoSided: true }),
  };
}

export function paintMesh(mesh: Mesh, color: Color3): void {
  const count = mesh.getTotalVertices();
  const colors = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) colors.set([color.r, color.g, color.b, 1], i * 4);
  mesh.setVerticesData(VertexBuffer.ColorKind, colors);
}

/** Anneau léger, à plat autour de la verticale : `CreateTorus` met autant de côtés que de segments. */
export function hoop(scene: Scene, radius: number, thickness: number, segments = 24, sides = 6): Mesh {
  const path = Array.from({ length: segments + 1 }, (_, i) => {
    const a = (i / segments) * Math.PI * 2;
    return new Vector3(Math.sin(a) * radius, 0, Math.cos(a) * radius);
  });
  return CreateTube('hoop', { path, radius: thickness / 2, tessellation: sides }, scene);
}

/** Rassemble des pièces fixes en un seul maillage par matière et par os : moins de dessins, même image. */
export class Assembly {
  private readonly groups = new Map<string, { parent: TransformNode; material: PBRMaterial; parts: Mesh[] }>();

  add(mesh: Mesh, material: PBRMaterial, color: Color3, parent: TransformNode): void {
    paintMesh(mesh, color);
    mesh.parent ??= parent;
    parent.computeWorldMatrix(true);
    const local = mesh.computeWorldMatrix(true).multiply(Matrix.Invert(parent.getWorldMatrix()));
    mesh.parent = null;
    mesh.position.setAll(0);
    mesh.rotationQuaternion = Quaternion.Identity();
    mesh.scaling.setAll(1);
    mesh.bakeTransformIntoVertices(local);
    const key = `${parent.uniqueId}-${material.uniqueId}`;
    const group = this.groups.get(key) ?? { parent, material, parts: [] };
    group.parts.push(mesh);
    this.groups.set(key, group);
  }

  build(): Mesh[] {
    return [...this.groups.values()].map(({ parent, material, parts }) => {
      const mesh = parts.length === 1 ? parts[0]! : Mesh.MergeMeshes(parts, true, true)!;
      mesh.name = `${parent.name}-${material.name}`;
      mesh.material = material;
      mesh.parent = parent;
      mesh.isPickable = false;
      return mesh;
    });
  }
}
