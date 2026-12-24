import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateLathe } from '@babylonjs/core/Meshes/Builders/latheBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { ActorId } from '../core/types';
import type { ActorView } from './actor';
import { faceLines, sculptFace, traceOnFace, waxTear } from './face';
import { Garment, type BodyBones, type Clothes } from './garment';
import { Assembly, createMaterial, hoop, rgb, type Kit } from './materials';

export interface Costume {
  readonly meshes: Mesh[];
  /** Les pièces qui dessinent la silhouette : assez pour une ombre ou un reflet. */
  readonly silhouette: Mesh[];
  /** Fissures du masque, de 0 à 1. Sans effet sur les héros. */
  setCracks(amount: number): void;
  update(dtMs: number, nowMs: number): void;
  /** Change le Veilleur en veilleur errant : robe noire, et une lanterne de fer à la place de la tête. */
  hood?(on: boolean): void;
}

interface Bones extends BodyBones {
  head: TransformNode;
}

/** Ceux que le jeu habille lui-même. La Duelliste arrive avec ses habits. */
type Dressed = Exclude<ActorId, 'duelist'>;

/** Costume d'un modèle déjà habillé : son corps suffit à l'ombre et au reflet. */
export const wornAlready = ({ meshes, weapon }: ActorView): Costume => ({
  meshes: [],
  silhouette: meshes.filter((mesh): mesh is Mesh => mesh instanceof Mesh && mesh !== weapon.blade),
  setCracks: () => {},
  update: () => {},
});

const CLOTHES: Record<Dressed, Clothes> = {
  colossus: {
    robe: { profile: [0.16, 0.33, 0.37, 0.36, 0.37, 0.41, 0.47, 0.53, 0.6], depth: 0.84, folds: 11, foldDepth: 0.11, length: 1, collar: 0.34 },
    mantle: { profile: [0.15, 0.34, 0.44, 0.48, 0.5, 0.54], depth: 0.8, folds: 9, foldDepth: 0.09, length: 0.4, collar: 0.35 },
    sleeve: { radii: [0.16, 0.17, 0.17, 0.17, 0.18, 0.2, 0.22], droop: 0.7 },
  },
  mage: {
    robe: { profile: [0.12, 0.22, 0.24, 0.24, 0.27, 0.33, 0.42, 0.52, 0.61, 0.7], depth: 0.92, folds: 12, foldDepth: 0.15, length: 1, collar: 0.33 },
    mantle: { profile: [0.12, 0.25, 0.33, 0.38, 0.42], depth: 0.88, folds: 8, foldDepth: 0.09, length: 0.38, collar: 0.36 },
    sleeve: { radii: [0.12, 0.13, 0.14, 0.16, 0.21, 0.28, 0.34], droop: 1.9 },
  },
  boss: {
    robe: { profile: [0.1, 0.22, 0.26, 0.26, 0.27, 0.28, 0.31, 0.36, 0.42, 0.5, 0.59, 0.7], depth: 0.86, folds: 13, foldDepth: 0.21, length: 1, collar: 0.12 },
    mantle: { profile: [0.1, 0.23, 0.31, 0.35, 0.37, 0.4, 0.45], depth: 0.84, folds: 11, foldDepth: 0.17, length: 0.52, collar: 0.14 },
    sleeve: { radii: [0.11, 0.12, 0.13, 0.15, 0.19, 0.25, 0.32], droop: 2.1 },
  },
};

const HOLLOW = rgb(0.003, 0.003, 0.004);
const IRON = rgb(0.4, 0.36, 0.33);

type Add = (mesh: Mesh, material: PBRMaterial, color: Color3, parent?: TransformNode) => Mesh;

export function createCostume(scene: Scene, id: Dressed, bones: Bones, cloth: PBRMaterial, kit: Kit): Costume {
  const phase = { colossus: 1.7, mage: 3.1, boss: 4.6 }[id];
  const garment = new Garment(scene, id, CLOTHES[id], bones, cloth, phase);

  const mount = new TransformNode(`${id}-head`, scene);
  mount.parent = bones.head;
  mount.scaling.setAll({ colossus: 0.76, mage: 0.68, boss: 0.92 }[id]);
  mount.position.y = { colossus: 0.04, mage: 0.06, boss: 0.27 }[id];

  const parts = new Assembly();
  const loose: Mesh[] = [];
  /** Les pièces d'un même os et d'une même matière seront fusionnées à la fin. */
  const add: Add = (mesh, material, color, parent = mount) => {
    pending.push(() => parts.add(mesh, material, color, parent));
    return mesh;
  };
  const pending: (() => void)[] = [];
  const lathe = (points: readonly (readonly [number, number])[], arc = 1, tessellation = 28) =>
    CreateLathe('lathe', { shape: points.map(([x, y]) => new Vector3(x, y, 0)), tessellation, arc, closed: arc === 1 }, scene);
  const sphere = (diameter: number, segments: number, at: [number, number, number], size: [number, number, number] = [1, 1, 1], slice = 1) => {
    const mesh = CreateSphere('sphere', { diameter, segments, slice }, scene);
    mesh.position.set(...at);
    mesh.scaling.set(...size);
    return mesh;
  };

  let setCracks = (_amount: number) => {};

  if (id === 'colossus') {
    // Heaume : un seau de fer, une fente, une arête, des trous d'aération.
    add(lathe([[0, 1.12], [0.14, 1.09], [0.3, 0.94], [0.39, 0.7], [0.41, 0.36], [0.39, -0.1], [0.33, -0.24]]), kit.iron, IRON);
    add(sphere(1, 10, [0, 0.46, 0.28], [0.62, 0.05, 0.3]), kit.matte, HOLLOW);
    const ridge = CreateCylinder('ridge', { height: 1.02, diameter: 0.07, tessellation: 6 }, scene);
    ridge.position.set(0, 0.36, 0.4);
    add(ridge, kit.iron, rgb(0.55, 0.36, 0.17));
    for (const y of [0.58, -0.08]) {
      const band = hoop(scene, 0.4, 0.05, 28);
      band.position.y = y;
      add(band, kit.iron, rgb(0.5, 0.33, 0.16));
    }
    for (const x of [-0.24, -0.16, 0.16, 0.24]) {
      for (const y of [0.1, 0.2]) add(sphere(0.035, 5, [x, y, 0.335]), kit.matte, HOLLOW);
    }
    for (const side of [-1, 1]) {
      for (const [i, size] of [0.44, 0.36, 0.29].entries()) {
        const plate = sphere(1, 14, [side * (0.35 + i * 0.075), 0.23 - i * 0.075, 0], [size, size * 0.8, size], 0.55);
        plate.rotation.z = side * -(0.5 + i * 0.22);
        add(plate, kit.iron, IRON.scale(1 - i * 0.12), bones.chest);
      }
    }
  } else if (id === 'mage') {
    // Grand chapeau et voile de deuil.
    const felt = rgb(0.04, 0.035, 0.05);
    const hat = lathe([[1.08, 0.42], [1.05, 0.46], [0.74, 0.58], [0.46, 0.64], [0.43, 0.74], [0.4, 0.96], [0.36, 1.05], [0.2, 1.09], [0, 1.1]], 1, 40);
    hat.rotation.x = -0.1;
    add(hat, kit.matte, felt);
    const ribbon = lathe([[0.452, 0.65], [0.444, 0.79]], 1, 30);
    ribbon.rotation.x = -0.1;
    add(ribbon, kit.satin, rgb(0.34, 0.3, 0.38));
    const veil = createMaterial(scene, 'veil', { color: rgb(0.02, 0.018, 0.026), roughness: 1, twoSided: true });
    veil.alpha = 0.82;
    add(lathe([[0.5, 0.6], [0.5, 0.3], [0.48, 0.0], [0.5, -0.34], [0.56, -0.66]], 1, 32), veil, Color3.White());
    add(sphere(0.9, 12, [0, 0.34, 0]), kit.matte, HOLLOW);
    const pin = createMaterial(scene, 'pin', { color: rgb(0.8, 0.4, 0.1), emissive: rgb(1.6, 0.6, 0.14) });
    add(sphere(0.12, 8, [0, 0.68, 0.5]), pin, Color3.White());
  } else {
    const cracks = createWatcher(scene, add, lathe, kit, mount);
    loose.push(...cracks.meshes);
    setCracks = cracks.set;
  }
  for (const run of pending) run();

  const solid = parts.build();
  const hooded = id === 'boss' ? createHood(scene, mount) : null;
  if (hooded) loose.push(...hooded.meshes);
  const face = solid.filter(m => m.parent === mount);
  const headgear = solid.filter(m => m.parent === mount && m.material === (id === 'colossus' ? kit.iron : kit.matte));
  return {
    meshes: [garment.mesh, ...solid, ...loose],
    silhouette: [garment.mesh, ...headgear, ...(hooded ? [hooded.meshes[0], hooded.meshes[1]] : [])],
    ...(hooded && {
      hood(on: boolean) {
        for (const mesh of hooded.meshes) mesh.setEnabled(on);
        for (const mesh of face) mesh.setEnabled(!on);
        garment.mesh.material = on ? hooded.shroud : cloth;
      },
    }),
    setCracks: amount => setCracks(amount),
    update: (dtMs, nowMs) => {
      garment.update(dtMs, nowMs);
      const flame = hooded?.meshes[2];
      if (flame?.isEnabled(false)) flame.scaling.set(1 + 0.06 * Math.sin(nowMs * 0.013), 1.15 + 0.12 * Math.sin(nowMs * 0.0171) + 0.07 * Math.sin(nowMs * 0.041), 1 + 0.06 * Math.sin(nowMs * 0.013));
    },
  };
}

type Lathe = (points: readonly (readonly [number, number])[], arc?: number, tessellation?: number) => Mesh;

/** Tête des veilleurs errants : une lanterne de fer, et la flamme qui leur tient lieu de regard. Aussi large que haute, dans le repère de la tête. */
export function lanternHead(scene: Scene, iron: PBRMaterial, cloth: PBRMaterial, fire: PBRMaterial, parent: TransformNode): { meshes: [collar: Mesh, cage: Mesh, flame: Mesh] } {
  const turn = (points: readonly (readonly [number, number])[], tessellation = 20) => CreateLathe('lathe', { shape: points.map(([x, y]) => new Vector3(x, y, 0)), tessellation }, scene);
  const bars = Array.from({ length: 6 }, (_, i) => {
    const angle = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const path = [[0.36, -0.22], [0.45, 0.02], [0.47, 0.26], [0.44, 0.5], [0.38, 0.66]].map(([r, y]) => new Vector3(Math.sin(angle) * r!, y!, Math.cos(angle) * r!));
    return CreateTube('bar', { path, radius: 0.028, tessellation: 6 }, scene);
  });
  const ring = hoop(scene, 0.15, 0.045, 18);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 1.06;
  const cage = Mesh.MergeMeshes([
    turn([[0, -0.36], [0.24, -0.36], [0.4, -0.27], [0.42, -0.2], [0, -0.2]]),
    turn([[0, 0.64], [0.5, 0.62], [0.52, 0.67], [0.44, 0.75], [0.26, 0.85], [0.12, 0.89], [0.09, 0.93], [0, 0.93]]),
    ...bars, ring,
  ], true, true)!;
  cage.material = iron;
  const collar = turn([[0.2, -0.86], [0.5, -0.74], [0.6, -0.56], [0.55, -0.4], [0.4, -0.34], [0.3, -0.38]], 26);
  collar.material = cloth;
  const flame = turn([[0, -0.14], [0.1, -0.08], [0.145, 0.04], [0.12, 0.17], [0.06, 0.31], [0, 0.42]], 12);
  flame.material = fire;
  const meshes: [Mesh, Mesh, Mesh] = [collar, cage, flame];
  for (const mesh of meshes) {
    mesh.parent = parent;
    mesh.isPickable = false;
  }
  return { meshes };
}

/** De quoi changer le Veilleur en veilleur errant. */
function createHood(scene: Scene, mount: TransformNode): { meshes: [Mesh, Mesh, Mesh]; shroud: PBRMaterial } {
  const shroud = createMaterial(scene, 'shroud', { color: rgb(0.02, 0.019, 0.024), roughness: 0.82, twoSided: true });
  const iron = createMaterial(scene, 'lantern-iron', { color: rgb(0.16, 0.125, 0.095), roughness: 0.46, metallic: 0.85, twoSided: true });
  const fire = createMaterial(scene, 'lantern-fire', { color: Color3.Black(), emissive: rgb(6.5, 2.3, 0.5) });
  const { meshes } = lanternHead(scene, iron, shroud, fire, mount);
  for (const mesh of meshes) mesh.setEnabled(false);
  return { meshes, shroud };
}

/** Visage du Veilleur : yeux clos, larmes de cire, capuche et cercle de fer. */
function createWatcher(scene: Scene, add: Add, lathe: Lathe, kit: Kit, mount: TransformNode): { meshes: Mesh[]; set(amount: number): void } {
  add(sculptFace(scene, 36), kit.satin, rgb(0.52, 0.45, 0.37));
  for (const line of faceLines(scene)) add(line, kit.matte, HOLLOW);
  for (const side of [-1, 1]) {
    for (const [dx, length, width] of [[-0.055, 0.36, 0.013], [-0.012, 0.66, 0.018], [0.034, 0.2, 0.011], [0.07, 0.47, 0.014]] as const) {
      add(waxTear(scene, side * (0.155 + dx), length * (side > 0 ? 1 : 0.86), width), kit.satin, rgb(0.72, 0.47, 0.22));
    }
  }

  const points = [[0.58, -0.5], [0.62, -0.1], [0.62, 0.35], [0.56, 0.72], [0.4, 1.02], [0.18, 1.22], [0, 1.28]] as const;
  for (const [grow, color] of [[1, rgb(0.055, 0.034, 0.036)], [0.96, rgb(0.018, 0.01, 0.011)]] as const) {
    const shell = lathe(points.map(([x, y]) => [x * grow, y] as const), 0.72, 34);
    shell.rotation.y = Math.PI * (1.5 - 0.28);
    add(shell, kit.matte, color);
  }

  const iron = rgb(0.36, 0.27, 0.18);
  const ring = hoop(scene, CROWN_RADIUS, 0.05, 56);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, CROWN_Y, CROWN_Z);
  add(ring, kit.iron, iron);
  for (let i = 0; i < 12; i++) {
    const spoke = CreateCylinder('spoke', { height: 0.34, diameterTop: 0.012, diameterBottom: 0.035, tessellation: 5 }, scene);
    const angle = (i / 12) * Math.PI * 2;
    spoke.position.set(Math.sin(angle) * (CROWN_RADIUS + 0.14), CROWN_Y + Math.cos(angle) * (CROWN_RADIUS + 0.14), CROWN_Z);
    spoke.rotation.z = -angle;
    add(spoke, kit.iron, iron);
  }

  const ember = createMaterial(scene, 'ember', { color: Color3.Black() });
  const lines: [number, number][][] = [
    [[0.04, 0.96], [0.09, 0.82], [0.02, 0.72], [0.1, 0.6], [0.17, 0.51]],
    [[0.1, 0.6], [0.06, 0.48], [0.1, 0.34], [0.03, 0.22], [0.07, 0.08], [0.02, -0.08]],
    [[0.17, 0.41], [0.25, 0.3], [0.2, 0.18], [0.24, 0.06]],
    [[-0.05, 0.86], [0.02, 0.72]],
  ];
  const traces = lines.map(line => {
    // Points intermédiaires, pour que la fissure épouse le relief.
    const path = line.slice(1).flatMap(([bx, by], i) => {
      const [ax, ay] = line[i]!;
      return [0, 0.25, 0.5, 0.75].map(t => [ax + (bx - ax) * t, ay + (by - ay) * t] as const);
    });
    return traceOnFace(scene, [...path, line.at(-1)!], t => 0.011 * (1 - t * 0.6), 0.001);
  });
  const crack = Mesh.MergeMeshes(traces, true, true)!;
  crack.name = 'cracks';
  crack.material = ember;
  crack.parent = mount;
  crack.isPickable = false;
  const set = (amount: number) => {
    crack.setEnabled(amount > 0.01);
    ember.emissiveColor.set(6 * amount, 1.7 * amount, 0.35 * amount);
  };
  set(0);
  return { meshes: [crack], set };
}

const CROWN_RADIUS = 1.12;
const CROWN_Y = 0.5;
const CROWN_Z = -0.34;

/** Où brûlent les bougies de la couronne, dans le repère de la tête du boss. */
export const CROWN = Array.from({ length: 11 }, (_, i) => {
  const angle = ((i - 5) / 5) * 1.95;
  return new Vector3(Math.sin(angle) * CROWN_RADIUS, CROWN_Y + Math.cos(angle) * CROWN_RADIUS, CROWN_Z);
});
