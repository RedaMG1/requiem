import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateLathe } from '@babylonjs/core/Meshes/Builders/latheBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { ActorId } from '../core/types';
import { faceLines, sculptFace, traceOnFace, waxTear } from './face';
import { createMaterial } from './materials';
import { Robe, type RobeDef } from './robe';

export interface Costume {
  readonly meshes: Mesh[];
  /** Fissures du masque, de 0 à 1. Sans effet sur les héros. */
  setCracks(amount: number): void;
  update(dtMs: number, nowMs: number): void;
}

interface Bones {
  root: TransformNode;
  chest: TransformNode;
  head: TransformNode;
}

const rgb = (r: number, g: number, b: number) => new Color3(r, g, b);

/** Robe longue et pèlerine de chaque personnage. */
const CLOTHES: Record<ActorId, { robe: RobeDef; mantle: RobeDef; cloth: Color3; trim: Color3 }> = {
  duelist: {
    robe: { profile: [0.13, 0.24, 0.27, 0.27, 0.3, 0.36, 0.43, 0.51, 0.58], depth: 0.86, folds: 9, foldDepth: 0.13, length: 1, collar: 0.34 },
    mantle: { profile: [0.12, 0.24, 0.31, 0.34, 0.36, 0.39], depth: 0.84, folds: 7, foldDepth: 0.1, length: 0.33, collar: 0.35, trim: { color: [2.6, 9, 4.5], hem: 0.17 } },
    cloth: rgb(0.115, 0.012, 0.016), trim: rgb(0.075, 0.009, 0.013),
  },
  colossus: {
    robe: { profile: [0.16, 0.33, 0.37, 0.36, 0.37, 0.41, 0.47, 0.53, 0.59], depth: 0.84, folds: 11, foldDepth: 0.1, length: 1, collar: 0.34 },
    mantle: { profile: [0.15, 0.34, 0.44, 0.48, 0.5, 0.53], depth: 0.8, folds: 9, foldDepth: 0.09, length: 0.36, collar: 0.35, trim: { color: [2, 1.9, 1.8], hem: 0.17 } },
    cloth: rgb(0.115, 0.085, 0.06), trim: rgb(0.17, 0.12, 0.075),
  },
  mage: {
    robe: { profile: [0.12, 0.22, 0.24, 0.24, 0.29, 0.37, 0.47, 0.57, 0.67], depth: 0.92, folds: 12, foldDepth: 0.14, length: 1, collar: 0.33 },
    mantle: { profile: [0.12, 0.25, 0.33, 0.38, 0.41], depth: 0.88, folds: 8, foldDepth: 0.08, length: 0.36, collar: 0.36 },
    cloth: rgb(0.2, 0.19, 0.2), trim: rgb(0.05, 0.045, 0.06),
  },
  boss: {
    robe: { profile: [0.1, 0.22, 0.26, 0.26, 0.27, 0.28, 0.31, 0.36, 0.42, 0.5, 0.59, 0.67], depth: 0.86, folds: 13, foldDepth: 0.2, length: 1, collar: 0.12, trim: { color: [4.6, 6, 4.2], stole: [0.12, 0.3] } },
    mantle: { profile: [0.1, 0.23, 0.31, 0.35, 0.37, 0.39, 0.43], depth: 0.84, folds: 11, foldDepth: 0.16, length: 0.5, collar: 0.14, trim: { color: [4.4, 6, 4.2], stole: [0.2, 0.42] } },
    cloth: rgb(0.05, 0.03, 0.03), trim: rgb(0.06, 0.034, 0.034),
  },
};

export function createCostume(scene: Scene, id: ActorId, bones: Bones): Costume {
  const def = CLOTHES[id];
  const cloth = createMaterial(scene, `${id}-cloth`, { color: def.cloth, roughness: 0.86, twoSided: true });
  const trim = createMaterial(scene, `${id}-trim`, { color: def.trim, roughness: 0.9, twoSided: true });
  const phase = { duelist: 0, colossus: 1.7, mage: 3.1, boss: 4.6 }[id];
  const robes = [
    new Robe(scene, def.robe, bones.chest, bones.root, cloth, phase),
    new Robe(scene, def.mantle, bones.chest, bones.root, trim, phase + 0.6),
  ];

  const mount = new TransformNode(`${id}-head`, scene);
  mount.parent = bones.head;
  mount.scaling.setAll({ duelist: 0.68, colossus: 0.76, mage: 0.68, boss: 0.92 }[id]);
  mount.position.y = { duelist: 0.06, colossus: 0.04, mage: 0.06, boss: 0.27 }[id];
  const meshes: Mesh[] = robes.map(r => r.mesh);
  const add = <T extends Mesh>(mesh: T, material: PBRMaterial, parent: TransformNode = mount): T => {
    mesh.material = material;
    mesh.parent = parent;
    mesh.isPickable = false;
    meshes.push(mesh);
    return mesh;
  };
  const lathe = (points: readonly (readonly [number, number])[], arc = 1, tessellation = 28) =>
    CreateLathe('lathe', { shape: points.map(([x, y]) => new Vector3(x, y, 0)), tessellation, arc, closed: arc === 1, sideOrientation: Mesh.DOUBLESIDE }, scene);
  const voidBlack = createMaterial(scene, `${id}-void`, { color: rgb(0.002, 0.002, 0.003), roughness: 1 });
  const iron = createMaterial(scene, `${id}-iron`, { color: rgb(0.34, 0.31, 0.29), roughness: 0.42, metallic: 0.85 });

  /** Capuche ouverte vers l'avant, avec une pointe qui retombe derrière. */
  const hood = (material: PBRMaterial, width: number) => {
    const shell = add(lathe([[0.5, -0.24], [0.54, 0.02], [0.55, 0.3], [0.5, 0.58], [0.37, 0.84], [0.17, 1.02], [0, 1.08]], 0.74), material);
    shell.scaling.set(width, 1, width);
    // L'ouverture de la capuche regarde vers l'avant (+Z).
    shell.rotation.y = Math.PI * (1.5 - 0.26);
    return shell;
  };

  let setCracks = (_amount: number) => {};

  if (id === 'duelist') {
    hood(cloth, 0.98);
    const shade = add(CreateSphere('void', { diameter: 1, segments: 14 }, scene), voidBlack);
    shade.scaling.set(0.8, 0.86, 0.62);
    shade.position.set(0, 0.32, -0.07);
    // Masque d'os, enfoncé dans l'ombre de la capuche.
    const bone = createMaterial(scene, 'bone', { color: rgb(0.2, 0.165, 0.135), roughness: 0.6 });
    const mask = new TransformNode('mask', scene);
    mask.parent = mount;
    mask.position.set(0, 0.02, 0.02);
    mask.scaling.setAll(0.78);
    add(sculptFace(scene), bone, mask);
    for (const line of faceLines(scene)) add(line, voidBlack, mask);
  } else if (id === 'colossus') {
    // Heaume : un seau de fer, une fente, une arête.
    add(lathe([[0, 1.12], [0.14, 1.09], [0.3, 0.94], [0.39, 0.7], [0.41, 0.36], [0.39, -0.1], [0.33, -0.24]]), iron);
    const slit = add(CreateSphere('slit', { diameter: 1, segments: 10 }, scene), voidBlack);
    slit.scaling.set(0.62, 0.05, 0.3);
    slit.position.set(0, 0.46, 0.28);
    const ridge = add(CreateCylinder('ridge', { height: 1.02, diameter: 0.07, tessellation: 6 }, scene), iron);
    ridge.position.set(0, 0.36, 0.4);
    const band = add(CreateTorus('band', { diameter: 0.8, thickness: 0.06, tessellation: 28 }, scene), iron);
    band.position.y = 0.58;
    for (const side of [-1, 1]) {
      const plate = add(CreateSphere('plate', { diameter: 1, segments: 14, slice: 0.55 }, scene), iron, bones.chest);
      plate.scaling.set(0.42, 0.36, 0.42);
      plate.position.set(side * 0.36, 0.2, 0);
      plate.rotation.z = side * -0.5;
    }
  } else if (id === 'mage') {
    // Grand chapeau et voile de deuil.
    const felt = createMaterial(scene, 'felt', { color: rgb(0.035, 0.03, 0.042), roughness: 0.95, twoSided: true });
    const hat = add(lathe([[1.08, 0.42], [1.05, 0.46], [0.74, 0.58], [0.46, 0.64], [0.43, 0.74], [0.4, 0.96], [0.36, 1.05], [0.2, 1.09], [0, 1.1]], 1, 36), felt);
    hat.rotation.x = -0.1;
    const veil = createMaterial(scene, 'veil', { color: rgb(0.02, 0.018, 0.026), roughness: 1, twoSided: true });
    veil.alpha = 0.86;
    add(lathe([[0.5, 0.6], [0.5, 0.3], [0.48, 0.0], [0.5, -0.34], [0.56, -0.66]], 1, 32), veil);
    add(CreateSphere('void', { diameter: 0.9, segments: 12 }, scene), voidBlack).position.y = 0.34;
    const pin = add(CreateSphere('pin', { diameter: 0.12, segments: 8 }, scene), createMaterial(scene, 'pin', { color: rgb(0.8, 0.4, 0.1), emissive: rgb(1.6, 0.6, 0.14) }));
    pin.position.set(0, 0.68, 0.5);
  } else {
    setCracks = createWatcher(scene, add, lathe, cloth, voidBlack, mount);
  }

  return {
    meshes,
    setCracks: amount => setCracks(amount),
    update(dtMs, nowMs) {
      for (const robe of robes) robe.update(dtMs, nowMs);
    },
  };
}

type Add = <T extends Mesh>(mesh: T, material: PBRMaterial, parent?: TransformNode) => T;
type Lathe = (points: readonly (readonly [number, number])[], arc?: number, tessellation?: number) => Mesh;

/** Visage du Veilleur : yeux clos, larmes de cire, capuche et cercle de fer. */
function createWatcher(scene: Scene, add: Add, lathe: Lathe, cloth: PBRMaterial, hollow: PBRMaterial, mount: TransformNode) {
  const porcelain = createMaterial(scene, 'porcelain', { color: rgb(0.52, 0.45, 0.37), roughness: 0.4 });
  const wax = createMaterial(scene, 'tears', { color: rgb(0.62, 0.42, 0.2), roughness: 0.3, emissive: rgb(0.05, 0.022, 0.005) });
  add(sculptFace(scene), porcelain);
  for (const line of faceLines(scene)) add(line, hollow);
  for (const side of [-1, 1]) {
    for (const [dx, length, width] of [[-0.055, 0.36, 0.013], [-0.012, 0.66, 0.018], [0.034, 0.2, 0.011], [0.07, 0.47, 0.014]] as const) {
      add(waxTear(scene, side * (0.155 + dx), length * (side > 0 ? 1 : 0.86), width), wax);
    }
  }

  const shell = add(lathe([[0.58, -0.5], [0.62, -0.1], [0.62, 0.35], [0.56, 0.72], [0.4, 1.02], [0.18, 1.22], [0, 1.28]], 0.72), cloth);
  shell.rotation.y = Math.PI * (1.5 - 0.28);

  const ember = createMaterial(scene, 'ember', { color: Color3.Black() });
  const lines: [number, number][][] = [
    [[0.04, 0.96], [0.09, 0.82], [0.02, 0.72], [0.1, 0.6], [0.17, 0.51]],
    [[0.1, 0.6], [0.06, 0.48], [0.1, 0.34], [0.03, 0.22], [0.07, 0.08], [0.02, -0.08]],
    [[0.17, 0.41], [0.25, 0.3], [0.2, 0.18], [0.24, 0.06]],
    [[-0.05, 0.86], [0.02, 0.72]],
  ];
  const cracks = lines.map(line => {
    // Points intermédiaires, pour que la fissure épouse le relief.
    const path = line.slice(1).flatMap(([bx, by], i) => {
      const [ax, ay] = line[i]!;
      return [0, 0.25, 0.5, 0.75].map(t => [ax + (bx - ax) * t, ay + (by - ay) * t] as const);
    });
    return add(traceOnFace(scene, [...path, line.at(-1)!], t => 0.011 * (1 - t * 0.6), 0.001), ember);
  });

  const iron = createMaterial(scene, 'crown', { color: rgb(0.3, 0.24, 0.18), roughness: 0.45, metallic: 0.9 });
  const ring = add(CreateTorus('ring', { diameter: CROWN_RADIUS * 2, thickness: 0.05, tessellation: 56 }, scene), iron, mount);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, CROWN_Y, CROWN_Z);
  for (let i = 0; i < 12; i++) {
    const spoke = add(CreateCylinder('spoke', { height: 0.34, diameterTop: 0.012, diameterBottom: 0.035, tessellation: 5 }, scene), iron, mount);
    const angle = (i / 12) * Math.PI * 2;
    spoke.position.set(Math.sin(angle) * (CROWN_RADIUS + 0.14), CROWN_Y + Math.cos(angle) * (CROWN_RADIUS + 0.14), CROWN_Z);
    spoke.rotation.z = -angle;
  }

  const setCracks = (amount: number) => {
    for (const crack of cracks) crack.setEnabled(amount > 0.01);
    ember.emissiveColor = new Color3(6, 1.7, 0.35).scale(amount);
  };
  setCracks(0);
  return setCracks;
}

const CROWN_RADIUS = 1.12;
const CROWN_Y = 0.5;
const CROWN_Z = -0.34;

/** Où brûlent les bougies de la couronne, dans le repère de la tête du boss. */
export const CROWN = Array.from({ length: 11 }, (_, i) => {
  const angle = ((i - 5) / 5) * 1.95;
  return new Vector3(Math.sin(angle) * CROWN_RADIUS, CROWN_Y + Math.cos(angle) * CROWN_RADIUS, CROWN_Z);
});
