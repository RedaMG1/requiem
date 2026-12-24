import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { ActorId } from '../core/types';
import { Assembly, createMaterial, hoop, rgb, type Kit } from './materials';

export interface Weapon {
  readonly node: TransformNode;
  readonly meshes: Mesh[];
  /** Pièce principale : c'est elle qui projette l'ombre de l'arme. */
  readonly blade: Mesh;
  /** Segment de l'arme qui laisse une traînée, dans son propre repère. */
  readonly base: Vector3;
  readonly tip: Vector3;
  /** Chauffe la lame, pour annoncer un coup. */
  heat(color: Color3, amount: number): void;
}

/** Ligne d'une lame : hauteur, bord gauche, bord droit, demi-épaisseur. */
type Row = readonly [y: number, left: number, right: number, thickness: number];

/** Bande d’une lame, entre deux lignes qui suivent sa longueur, sur ses deux bords et ses deux faces. */
function facets(scene: Scene, rows: readonly Row[], ridge: number, from: Line, to: Line): Mesh {
  const positions: number[] = [];
  const indices: number[] = [];
  for (const [side, face] of [[0, 1], [1, 1], [0, -1], [1, -1]] as const) {
    const first = positions.length / 3;
    for (const [y, left, right, thickness] of rows) {
      const edge = side === 0 ? left : right;
      const middle = left + (right - left) * ridge;
      for (const { inward, depth } of [from, to]) positions.push(edge + (middle - edge) * inward, y, thickness * depth * face);
    }
    const flip = (side === 0) === (face === 1);
    for (let r = 0; r < rows.length - 1; r++) {
      const a = first + r * 2;
      if (flip) indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      else indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  data.normals = [];
  VertexData.ComputeNormals(positions, indices, data.normals);
  data.uvs = new Float32Array((positions.length / 3) * 2);
  const mesh = new Mesh('blade', scene);
  data.applyToMesh(mesh);
  return mesh;
}

/** Ligne de la lame : 0 au bord et 1 à l’arête, en largeur et en épaisseur. */
interface Line {
  inward: number;
  depth: number;
}
const RIM: Line = { inward: 0, depth: 0 };
/** Limite entre le tranchant, en pente raide, et le plat. */
const GROUND: Line = { inward: 0.26, depth: 0.72 };
const RIDGE: Line = { inward: 1, depth: 1 };

const STEEL = rgb(0.62, 0.6, 0.58);
/** Le tranchant, affûté : plus clair que le plat, pour suivre la lame dans le noir. */
const WHETTED = rgb(1, 0.97, 0.92);
const DARK_STEEL = rgb(0.3, 0.27, 0.25);
const GOLD = rgb(0.66, 0.42, 0.18);
const LEATHER = rgb(0.045, 0.024, 0.017);

export function createWeapon(scene: Scene, id: ActorId, kit: Kit): Weapon {
  const node = new TransformNode(`${id}-weapon`, scene);
  const parts = new Assembly();
  const steel = createMaterial(scene, `${id}-steel`, { color: Color3.White(), roughness: 0.27, metallic: 0.95, twoSided: true });
  // Garde, poignée et anneaux. Seule la lame du boss chauffe : les autres armes tiennent en un seul dessin.
  const fittings = id === 'boss' ? kit.iron : steel;
  const add = (mesh: Mesh, material: PBRMaterial, color: Color3, place?: (mesh: Mesh) => void) => {
    place?.(mesh);
    parts.add(mesh, material, color, node);
  };
  /** Lame à arête centrale : deux plats et un tranchant de chaque côté. */
  const blade = (rows: readonly Row[], color: Color3, ridge = 0.5) => {
    add(facets(scene, rows, ridge, GROUND, RIDGE), steel, color);
    add(facets(scene, rows, ridge, RIM, GROUND), steel, WHETTED);
  };
  const rod = (from: number, to: number, bottom: number, top = bottom, sides = 10) => {
    const mesh = CreateCylinder('rod', { height: to - from, diameterBottom: bottom * 2, diameterTop: top * 2, tessellation: sides }, scene);
    mesh.position.y = (from + to) / 2;
    return mesh;
  };
  const ball = (y: number, radius: number, flat = 1) => {
    const mesh = CreateSphere('ball', { diameter: radius * 2, segments: 8 }, scene);
    mesh.position.y = y;
    mesh.scaling.y = flat;
    return mesh;
  };
  const collar = (y: number, radius: number, thickness: number) => {
    const mesh = hoop(scene, radius, thickness, 12, 5);
    mesh.position.y = y;
    return mesh;
  };
  const tube = (points: readonly (readonly [number, number, number])[], radius: (t: number) => number) =>
    CreateTube('tube', { path: points.map(p => new Vector3(...p)), tessellation: 8, cap: Mesh.CAP_ALL, radiusFunction: i => radius(i / (points.length - 1)) }, scene);

  let base = new Vector3(0, 0.6, 0);
  let tip = new Vector3(0, 2, 0);

  if (id === 'boss') {
    // Lame d'exécution : longue, large, sans pointe.
    blade([[0.5, -0.13, 0.13, 0.045], [0.62, -0.185, 0.185, 0.05], [2.2, -0.2, 0.2, 0.042], [3.1, -0.235, 0.235, 0.036], [3.36, -0.22, 0.22, 0.03], [3.45, -0.15, 0.15, 0.012]], STEEL);
    // Gouttière sombre, et trois ajours près du bout.
    add(facets(scene, [[0.66, -0.045, 0.045, 0.056], [2.5, -0.04, 0.04, 0.047], [2.58, -0.004, 0.004, 0.04]], 0.5, RIM, RIDGE), fittings, rgb(0.08, 0.05, 0.04));
    for (const y of [2.82, 2.98, 3.14]) {
      add(CreateCylinder('hole', { height: 0.1, diameter: 0.085, tessellation: 12 }, scene), fittings, rgb(0.004, 0.003, 0.003), m => {
        m.rotation.x = Math.PI / 2;
        m.position.y = y;
      });
    }
    add(rod(-0.72, 0.4, 0.05), fittings, LEATHER);
    for (let i = 0; i < 9; i++) add(collar(-0.62 + i * 0.115, 0.05, 0.02), fittings, rgb(0.11, 0.06, 0.035));
    add(tube([[-0.46, 0.36, 0], [-0.4, 0.43, 0], [-0.2, 0.45, 0], [0, 0.44, 0], [0.2, 0.45, 0], [0.4, 0.43, 0], [0.46, 0.36, 0]], t => 0.036 + 0.03 * Math.cos((t - 0.5) * Math.PI)), fittings, GOLD);
    add(ball(-0.8, 0.1, 0.8), fittings, GOLD);
    base = new Vector3(0, 1.9, 0);
    tip = new Vector3(0, 3.42, 0);
  } else if (id === 'duelist') {
    // Épée fine à garde en croissant.
    blade([[0.18, -0.034, 0.034, 0.018], [0.3, -0.04, 0.04, 0.018], [1.9, -0.024, 0.024, 0.012], [2.2, -0.0015, 0.0015, 0.002]], rgb(0.72, 0.68, 0.64));
    add(rod(-0.24, 0.14, 0.026, 0.022), fittings, LEATHER);
    for (let i = 0; i < 6; i++) add(collar(-0.19 + i * 0.055, 0.025, 0.008), fittings, GOLD);
    add(tube(Array.from({ length: 15 }, (_, i) => {
      const a = (i / 14 - 0.5) * 2.5;
      return [Math.sin(a) * 0.24, 0.05 + Math.cos(a) * 0.12, 0] as const;
    }), t => 0.006 + 0.017 * Math.sin(Math.PI * t)), fittings, GOLD);
    add(ball(-0.28, 0.045), fittings, GOLD);
    base = new Vector3(0, 0.7, 0);
    tip = new Vector3(0, 2.18, 0);
  } else if (id === 'colossus') {
    // Grande hache : un croissant, une pointe derrière, une autre au sommet.
    add(rod(-0.75, 1.92, 0.032, 0.03), fittings, rgb(0.06, 0.035, 0.022));
    for (const y of [-0.7, -0.1, 0.5, 1.08]) add(collar(y, 0.034, 0.024), fittings, DARK_STEEL);
    const crescent: Row[] = Array.from({ length: 13 }, (_, i) => {
      const t = i / 12;
      const u = t * 2 - 1;
      return [1.52 + u * 0.58, 0.05 + 0.4 * Math.abs(u) ** 2.2, 0.36 + 0.32 * Math.sqrt(Math.max(0, 1 - u * u)) + 0.09 * Math.abs(u) ** 3, 0.03 * (1 - u * u) + 0.003] as const;
    });
    blade(crescent, STEEL, 0.38);
    blade([[1.38, -0.05, -0.04, 0.03], [1.52, -0.42, -0.04, 0.034], [1.62, -0.06, -0.04, 0.03]], STEEL, 0.9);
    blade([[1.86, -0.05, 0.05, 0.03], [2.0, -0.065, 0.065, 0.03], [2.36, -0.001, 0.001, 0.002]], STEEL);
    add(rod(1.3, 1.78, 0.06, 0.055, 8), fittings, DARK_STEEL);
    base = new Vector3(0.12, 0.95, 0);
    tip = new Vector3(0.6, 1.85, 0);
  } else {
    // Crosse à lanterne : la lumière pend au bout de la volute.
    add(rod(-1.5, 1.55, 0.026, 0.03), fittings, rgb(0.05, 0.034, 0.03));
    for (const y of [-1.45, 0.42, 1.4]) add(collar(y, 0.034, 0.024), fittings, GOLD);
    add(tube(Array.from({ length: 26 }, (_, i) => {
      const t = i / 25;
      const a = Math.PI - t * 5.1;
      const r = 0.3 * (1 - t * 0.62);
      return [0.3 + Math.cos(a) * r, 1.55 + Math.sin(a) * r * 1.25, 0] as const;
    }), t => 0.036 * (1 - t * 0.5)), fittings, GOLD);
    const light = createMaterial(scene, 'lantern', { color: rgb(0.9, 0.5, 0.15), emissive: rgb(5.2, 2.1, 0.5) });
    add(CreateSphere('lantern', { diameter: 0.15, segments: 10 }, scene), light, Color3.White(), m => m.position.set(0.3, 1.5, 0));
    for (let i = 0; i < 3; i++) {
      add(hoop(scene, 0.11, 0.012, 16, 4), fittings, GOLD, m => {
        m.position.set(0.3, 1.5, 0);
        m.rotation.set(Math.PI / 2, (i * Math.PI) / 3, 0);
      });
    }
    base = new Vector3(0, 1.1, 0);
    tip = new Vector3(0.3, 1.7, 0);
  }

  const meshes = parts.build();
  return {
    node,
    meshes,
    blade: meshes.find(m => m.material === steel)!,
    base,
    tip,
    heat(color, amount) {
      steel.emissiveColor.set(color.r * amount, color.g * amount, color.b * amount);
    },
  };
}
