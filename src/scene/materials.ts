import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { Scene } from '@babylonjs/core/scene';
import { loadSkin, loadWeave, wear, type Skin } from './textures';
import { calmSheen } from './sheen';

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
  /** Étoffes peintes sur l'image des costumes. */
  cloth: PBRMaterial;
  matte: PBRMaterial;
  /** Porcelaine et cire. */
  satin: PBRMaterial;
  leather: PBRMaterial;
  iron: PBRMaterial;
}

export interface Skins {
  cloth: Skin;
  iron: Skin;
  wax: Skin;
  weave: Texture;
}

export async function loadSkins(scene: Scene): Promise<Skins> {
  const [cloth, iron, wax, weave] = await Promise.all([loadSkin(scene, 'cloth'), loadSkin(scene, 'iron'), loadSkin(scene, 'wax'), loadWeave(scene, WEAVE_REPEATS)]);
  return { cloth, iron, wax, weave };
}

/** La trame se répète autant de fois sur l'image des costumes : un fil fait à peu près deux millimètres. */
const WEAVE_REPEATS = 60;

/** Pose la trame par-dessus une étoffe. Elle est partagée, mais chaque étoffe la répète à sa façon. */
export function addWeave(material: PBRMaterial, weave: Texture, relief = 0.4): void {
  Object.assign(material.detailMap, { texture: weave, bumpLevel: relief, diffuseBlendLevel: 0.5, roughnessBlendLevel: 0 });
  material.detailMap.isEnabled = true;
}

/** Porcelaine des masques, et cire des larmes. */
export function createWax(scene: Scene, skin: Skin): PBRMaterial {
  const wax = createMaterial(scene, 'satin', { color: Color3.White(), roughness: 1, metallic: 1, twoSided: true });
  wear(wax, skin);
  wax.enableSpecularAntiAliasing = true;
  return wax;
}

export function createKit(scene: Scene, skins: Skins): Kit {
  const white = Color3.White();
  const kit: Kit = {
    cloth: createMaterial(scene, 'cloth', { color: white, roughness: 1, metallic: 1, twoSided: true }),
    leather: createMaterial(scene, 'leather', { color: white, roughness: 0.52, twoSided: true }),
    matte: createMaterial(scene, 'matte', { color: white, roughness: 0.92, twoSided: true }),
    satin: createWax(scene, skins.wax),
    iron: createMaterial(scene, 'iron', { color: white, roughness: 1, metallic: 1, twoSided: true }),
  };
  wear(kit.cloth, skins.cloth);
  // Le velours et la laine boivent la lumière : presque aucun reflet, sauf sur les fils de métal.
  kit.cloth.metallicF0Factor = 0.3;
  calmSheen(kit.cloth);
  // De loin, le grain devient plus fin qu'un point de l'écran : sans ça, il scintille.
  for (const material of [kit.cloth, kit.iron]) material.enableSpecularAntiAliasing = true;
  wear(kit.iron, skins.iron);
  kit.leather.bumpTexture = skins.iron.slope;
  addWeave(kit.cloth, skins.weave);
  return kit;
}

/** Teinte une pièce. Si elle porte déjà ses propres ombres, elles restent. */
export function paintMesh(mesh: Mesh, color: Color3): void {
  const count = mesh.getTotalVertices();
  const shades = mesh.getVerticesData(VertexBuffer.ColorKind);
  const colors = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    colors.set([color.r * (shades?.[i * 4] ?? 1), color.g * (shades?.[i * 4 + 1] ?? 1), color.b * (shades?.[i * 4 + 2] ?? 1), 1], i * 4);
  }
  mesh.setVerticesData(VertexBuffer.ColorKind, colors);
}

/** Ombre propre d'une pièce, de 0 à 1, en chaque point. À poser avant de l'assembler. */
export function shadeMesh(mesh: Mesh, shade: (x: number, y: number, z: number) => number | Color3): Mesh {
  const at = mesh.getVerticesData(VertexBuffer.PositionKind)!;
  const colors = new Float32Array((at.length / 3) * 4);
  for (let i = 0; i < at.length / 3; i++) {
    const value = shade(at[i * 3]!, at[i * 3 + 1]!, at[i * 3 + 2]!);
    colors.set(typeof value === 'number' ? [value, value, value, 1] : [value.r, value.g, value.b, 1], i * 4);
  }
  mesh.setVerticesData(VertexBuffer.ColorKind, colors);
  return mesh;
}

/** Fois où une matière se répète par mètre. */
const GRAIN = 1.35;

/** Étale la texture d'une pièce pour que son grain ait partout la même taille, quelle que soit sa forme. */
export function evenGrain(mesh: Mesh, shift = 0): void {
  const p = mesh.getVerticesData(VertexBuffer.PositionKind)!, uv = mesh.getVerticesData(VertexBuffer.UVKind), indices = mesh.getIndices()!;
  if (!uv) return;
  let across = 0, along = 0, area = 0;
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = [indices[t]!, indices[t + 1]!, indices[t + 2]!];
    const du1 = uv[b * 2]! - uv[a * 2]!, dv1 = uv[b * 2 + 1]! - uv[a * 2 + 1]!, du2 = uv[c * 2]! - uv[a * 2]!, dv2 = uv[c * 2 + 1]! - uv[a * 2 + 1]!;
    const spread = du1 * dv2 - du2 * dv1;
    if (Math.abs(spread) < 1e-9) continue;
    const edge = (n: number, m: number) => [0, 1, 2].map(k => p[n * 3 + k]! - p[m * 3 + k]!);
    const e1 = edge(b, a), e2 = edge(c, a);
    // Longueur, en mètres, d'un tour complet de texture dans chaque sens.
    across += Math.hypot(...e1.map((v, k) => (v * dv2 - e2[k]! * dv1) / spread)) * Math.abs(spread);
    along += Math.hypot(...e1.map((v, k) => (e2[k]! * du1 - v * du2) / spread)) * Math.abs(spread);
    area += Math.abs(spread);
  }
  if (area === 0) return;
  // Un nombre entier de tours : la matière se referme sans couture derrière un heaume.
  const [u, v] = [across, along].map(length => (length * GRAIN) / area).map(turns => (turns > 0.75 ? Math.round(turns) : turns)) as [number, number];
  mesh.setVerticesData(VertexBuffer.UVKind, Float32Array.from(uv, (value, i) => value * (i % 2 ? v : u) + shift));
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
  /** `grain` : où commence la matière de la première pièce, de 0 à 1. Les suivantes se décalent : deux plaques n'ont pas la même rayure au même endroit. */
  constructor(private grain = 0) {}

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
    if (material.name !== 'cloth') evenGrain(mesh, this.grain);
    this.grain = (this.grain + 0.37) % 1;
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
