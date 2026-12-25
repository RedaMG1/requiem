import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { shadeMesh } from './materials';

/** Demi-axes et centre de l'ovale du visage, dans le repère de la tête. */
const HALF = { x: 0.39, y: 0.63, z: 0.25 };
const CENTER = { y: 0.36, z: 0.24 };

type Bump = readonly [x: number, y: number, width: number, height: number, amount: number];

/** Relief du visage : chaque ligne pousse ou creuse la surface. Les x non nuls sont symétriques. */
const RELIEF: readonly Bump[] = [
  [0, 0.12, 0.04, 0.17, 0.07], // arête du nez
  [0, -0.09, 0.05, 0.055, 0.085], // pointe du nez
  [0.045, -0.115, 0.028, 0.03, 0.03], // ailes du nez
  [0.15, 0.215, 0.12, 0.042, 0.04], // arcades
  [0.155, 0.1, 0.09, 0.06, -0.055], // orbites
  [0.155, 0.085, 0.062, 0.042, 0.045], // paupières closes
  [0.2, -0.05, 0.085, 0.08, 0.035], // pommettes
  [0.19, -0.27, 0.085, 0.11, -0.035], // joues creuses
  [0, -0.247, 0.07, 0.022, 0.036], // lèvre haute
  [0, -0.302, 0.055, 0.026, 0.04], // lèvre basse
  [0, -0.44, 0.09, 0.07, 0.05], // menton
];

const bump = (x: number, y: number) =>
  RELIEF.reduce((sum, [cx, cy, w, h, amount]) => {
    const sides = cx === 0 ? [0] : [cx, -cx];
    return sides.reduce((s, c) => s + amount * Math.exp(-(((x - c) / w) ** 2) - ((y - cy) / h) ** 2), sum);
  }, 0);

/** Profondeur de la surface du visage au point (x, y) du repère de la tête. */
export function faceDepth(x: number, y: number): number {
  const v = y - CENTER.y;
  return CENTER.z + HALF.z * Math.sqrt(Math.max(0, 1 - (x / HALF.x) ** 2 - (v / HALF.y) ** 2)) + bump(x, v);
}

/** Le même relief, étalé : ce qui est plus bas que lui est un creux, où la lumière entre mal. */
const around = (x: number, y: number) =>
  RELIEF.reduce((sum, [cx, cy, w, h, amount]) => {
    const [wide, tall] = [w * 1.9, h * 1.9];
    const weight = amount * ((w * h) / (wide * tall));
    return (cx === 0 ? [0] : [cx, -cx]).reduce((s, c) => s + weight * Math.exp(-(((x - c) / wide) ** 2) - ((y - cy) / tall) ** 2), sum);
  }, 0);

/** Lumière reçue par le visage au point (x, y), de 0 à 1. */
const faceShade = (x: number, y: number) => {
  const v = y - CENTER.y;
  const edge = Math.min(1, (x / HALF.x) ** 2 + (v / HALF.y) ** 2);
  return Math.min(1.12, Math.max(0.2, 0.98 + (bump(x, v) - around(x, v)) * 11)) * (1 - 0.55 * edge ** 3);
};

/** `segments` : finesse du modelé. `lips` : fard des lèvres. L'arrière, caché par la coiffe, n'existe pas. */
export function sculptFace(scene: Scene, segments: number, lips = Color3.White()): Mesh {
  const face = CreateSphere('face', { diameter: 2, segments, updatable: true }, scene);
  const positions = face.getVerticesData(VertexBuffer.PositionKind)!;
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i]! * HALF.x;
    const v = positions[i + 1]! * HALF.y;
    const front = positions[i + 2]!;
    positions[i] = x;
    positions[i + 1] = v + CENTER.y;
    positions[i + 2] = CENTER.z + front * HALF.z + bump(x, v) * Math.min(1, Math.max(0, front * 2.2));
  }
  const indices = face.getIndices()!;
  const front: number[] = [];
  for (let t = 0; t < indices.length; t += 3) {
    const corners = [indices[t]!, indices[t + 1]!, indices[t + 2]!];
    if (corners.some(i => positions[i * 3 + 2]! > CENTER.z - 0.02)) front.push(...corners);
  }
  face.setIndices(front);
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, front, normals);
  face.updateVerticesData(VertexBuffer.PositionKind, positions);
  face.updateVerticesData(VertexBuffer.NormalKind, normals);
  return shadeMesh(face, (x, y) => {
    const v = y - CENTER.y;
    const made = Math.min(1, 1.6 * Math.exp(-((x / 0.085) ** 4) - (((v + 0.274) / 0.05) ** 4)));
    return Color3.Lerp(Color3.White(), lips, made).scale(faceShade(x, y));
  });
}

/** Trait posé sur la surface du visage. `radius` reçoit la progression de 0 à 1. */
export function traceOnFace(scene: Scene, points: readonly (readonly [number, number])[], radius: (t: number) => number, lift = 0): Mesh {
  const path = points.map(([x, y]) => new Vector3(x, y, faceDepth(x, y) + lift));
  return CreateTube('trace', { path, tessellation: 7, cap: 3, radiusFunction: i => radius(i / (path.length - 1)) }, scene);
}

const steps = (count: number) => Array.from({ length: count + 1 }, (_, i) => i / count);

/** Cils des deux yeux clos et trait de la bouche. */
export function faceLines(scene: Scene): Mesh[] {
  const taper = (t: number) => 0.003 + 0.008 * Math.sin(Math.PI * t);
  const lash = (side: number) =>
    traceOnFace(scene, steps(14).map(t => {
      const u = t * 2 - 1;
      return [side * (0.155 + u * 0.092), CENTER.y + 0.072 - 0.03 * (1 - u * u)] as const;
    }), taper, 0.002);
  const mouth = traceOnFace(scene, steps(14).map(t => {
    const u = t * 2 - 1;
    return [u * 0.095, CENTER.y - 0.274 - 0.016 * u * u] as const;
  }), t => 0.002 + 0.006 * Math.sin(Math.PI * t), 0.002);
  return [lash(1), lash(-1), mouth];
}

/** Yeux ouverts d'un masque : deux amandes sombres, le trait des cils au-dessus, et deux sourcils fins. */
export function openEyes(scene: Scene): Mesh[] {
  return [1, -1].flatMap(side => {
    const arc = (y: number, bend: number, half: number, radius: (t: number) => number) =>
      traceOnFace(scene, steps(12).map(t => {
        const u = t * 2 - 1;
        return [side * (0.158 + u * half), CENTER.y + y + bend * (1 - u * u) + u * 0.014] as const;
      }), radius);
    return [
      arc(0.088, 0.004, 0.078, t => 0.004 + 0.026 * Math.sin(Math.PI * t) ** 0.8),
      arc(0.092, 0.032, 0.098, t => 0.002 + 0.006 * Math.sin(Math.PI * t)),
      arc(0.21, 0.03, 0.11, t => 0.001 + 0.0055 * Math.sin(Math.PI * t)),
    ];
  });
}

/** Coulée de cire depuis l'œil, qui finit en goutte. */
export function waxTear(scene: Scene, x: number, length: number, width: number): Mesh {
  const top = CENTER.y + 0.05;
  const drift = x * 0.12;
  return traceOnFace(scene, steps(18).map(t => [x + drift * Math.sin(t * 2.4), top - length * t] as const),
    t => width * (t > 0.84 ? Math.max(0.12, 1.5 * Math.sqrt(Math.max(0, 1 - ((t - 0.92) / 0.08) ** 2)), 1 - (t - 0.84) * 6) : 0.5 + 0.5 * t), width * 0.2);
}
