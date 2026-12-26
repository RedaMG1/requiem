import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateLathe } from '@babylonjs/core/Meshes/Builders/latheBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { Scene } from '@babylonjs/core/scene';
import type { ActorView } from './actor';
import { regionUv, sharedRegion, type Dressed, type Region } from './atlas';
import { faceLines, openEyes, sculptFace } from './face';
import { Garment, type BodyBones, type Clothes } from './garment';
import { addWeave, Assembly, createMaterial, hoop, rgb, shadeMesh, type Kit } from './materials';
import { fold } from './folds';
import { calmSheen } from './sheen';

export interface Costume {
  readonly meshes: Mesh[];
  /** Les pièces qui dessinent la silhouette : assez pour une ombre ou un reflet. */
  readonly silhouette: Mesh[];
  /** Fissures du masque, de 0 à 1. Sans effet sur les héros. */
  setCracks(amount: number): void;
  update(dtMs: number, nowMs: number): void;
  /** Un choc : l'étoffe part de ce côté, puis revient. Rien pour un modèle déjà habillé. */
  shove?(x: number, z: number): void;
  /** Change le Veilleur en veilleur errant : robe noire, et une lanterne de fer à la place de la tête. Voir `veilleur.ts`. */
  hood?(on: boolean): void;
}

interface Bones extends BodyBones {
  head: TransformNode;
}

/** Costume d'un modèle déjà habillé : son corps suffit à l'ombre et au reflet. Le jeu lui ajoute son masque, et la trame de son velours. */
export function wornAlready(scene: Scene, { meshes, weapon, head }: ActorView, wax: PBRMaterial, weave: Texture): Costume {
  const mask = createMask(scene, wax);
  // Sur le crâne, et non sur `head` : ce modèle tourne déjà la tête lui-même.
  mask.parent = head.parent;
  // La même trame que les autres, à l'échelle de ce modèle.
  const velvet = meshes.find(mesh => mesh !== weapon.blade)!.material as PBRMaterial;
  const own = weave.clone();
  own.uScale = own.vScale = 26;
  addWeave(velvet, own, 0.35);
  velvet.metallicF0Factor = 0.45;
  calmSheen(velvet);
  velvet.enableSpecularAntiAliasing = true;
  return {
    meshes: [mask],
    silhouette: meshes.filter((mesh): mesh is Mesh => mesh instanceof Mesh && mesh !== weapon.blade),
    setCracks: () => {},
    update: () => {},
  };
}

/** Rien à ajouter : son visage et ses habits sont déjà ceux du modèle. */
export function asIs({ meshes, weapon }: ActorView): Costume {
  return {
    meshes: [],
    silhouette: meshes.filter((mesh): mesh is Mesh => mesh instanceof Mesh && mesh !== weapon.blade),
    setCracks: () => {},
    update: () => {},
  };
}

/** Là où commence la porcelaine de la Duelliste : aucune veine ne passe sur ses yeux. */
const CLEAR_FACE = 0.2;

/** Masque de la Duelliste : porcelaine claire, yeux ouverts dans l'ombre, lèvres fardées. */
function createMask(scene: Scene, wax: PBRMaterial): Mesh {
  const socket = new TransformNode('duelist-mask', scene);
  const parts = new Assembly(CLEAR_FACE);
  const place = (mesh: Mesh, color: Color3) => {
    mesh.scaling.set(0.42, 0.372, 0.42);
    // Juste derrière le bijou du front, qui appartient au modèle.
    mesh.position.set(0.01, 0.088, 0.124);
    parts.add(mesh, wax, color, socket);
  };
  place(sculptFace(scene, 24, rgb(0.62, 0.2, 0.17)), rgb(0.47, 0.41, 0.35));
  for (const eye of openEyes(scene)) place(eye, rgb(0.012, 0.008, 0.008));
  const [mask] = parts.build();
  socket.dispose(true);
  return mask!;
}

const CLOTHES: Record<Dressed, Clothes> = {
  colossus: {
    // La taille est prise dans une large ceinture : c'est un homme en armure, pas une cloche.
    robe: { profile: [0.16, 0.29, 0.36, 0.37, 0.345, 0.325, 0.36, 0.4, 0.44, 0.48, 0.53, 0.58], depth: 0.84, folds: 8, foldDepth: 0.14, length: 1, collar: 0.34 },
    mantle: { profile: [0.17, 0.33, 0.43, 0.475, 0.495, 0.51, 0.53], depth: 0.8, folds: 6, foldDepth: 0.12, length: 0.36, collar: 0.35 },
    sleeve: { radii: [0.15, 0.155, 0.15, 0.142, 0.138, 0.13, 0.128], droop: 0.25, end: 0.7 },
    mail: true,
  },
  mage: {
    robe: { profile: [0.12, 0.2, 0.235, 0.225, 0.21, 0.225, 0.27, 0.33, 0.4, 0.48, 0.56, 0.65], depth: 0.92, folds: 8, foldDepth: 0.2, length: 1, collar: 0.33 },
    mantle: { profile: [0.13, 0.235, 0.29, 0.32, 0.345, 0.37, 0.4], depth: 0.86, folds: 6, foldDepth: 0.13, length: 0.34, collar: 0.36 },
    sleeve: { radii: [0.115, 0.125, 0.125, 0.13, 0.15, 0.19, 0.235], droop: 1.5, end: 0.86 },
  },
  boss: {
    robe: { profile: [0.1, 0.22, 0.26, 0.26, 0.27, 0.28, 0.31, 0.36, 0.42, 0.5, 0.59, 0.7], depth: 0.86, folds: 9, foldDepth: 0.26, length: 1, collar: 0.12 },
    mantle: { profile: [0.1, 0.23, 0.31, 0.35, 0.37, 0.4, 0.45], depth: 0.84, folds: 7, foldDepth: 0.21, length: 0.52, collar: 0.14 },
    sleeve: { radii: [0.11, 0.12, 0.13, 0.15, 0.19, 0.24, 0.29], droop: 1.9, end: 0.9 },
  },
};

const HOLLOW = rgb(0.003, 0.003, 0.004);

type Add = (mesh: Mesh, material: PBRMaterial, color: Color3, parent?: TransformNode) => Mesh;

export function createCostume(scene: Scene, id: Dressed, bones: Bones, kit: Kit): Costume {
  const phase = { colossus: 1.7, mage: 3.1, boss: 4.6 }[id];
  const garment = new Garment(scene, id, CLOTHES[id], bones, kit.cloth, phase);

  const mount = new TransformNode(`${id}-head`, scene);
  mount.parent = bones.head;
  mount.scaling.setAll({ colossus: 0.76, mage: 0.68, boss: 0.92 }[id]);
  mount.position.y = { colossus: 0.04, mage: 0.06, boss: 0.27 }[id];

  const parts = new Assembly();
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

  if (id === 'colossus') {
    dressKnight(scene, add, lathe, sphere, kit, bones.chest);
  } else if (id === 'mage') {
    const veil = createMaterial(scene, 'veil', { color: rgb(0.016, 0.014, 0.02), roughness: 0.95, twoSided: true });
    veil.alpha = 0.6;
    const pin = createMaterial(scene, 'pin', { color: rgb(0.8, 0.4, 0.1), emissive: rgb(1.6, 0.6, 0.14) });
    // Grand chapeau de feutre, assoupli par la pluie : le bord ondule et tombe derrière.
    const hat = lathe([[1.06, 0.4], [1.08, 0.425], [1.05, 0.455], [0.9, 0.5], [0.72, 0.56], [0.54, 0.61], [0.45, 0.65], [0.435, 0.74], [0.42, 0.86], [0.39, 0.98], [0.34, 1.05], [0.18, 1.05], [0, 1.0]], 1, 36);
    const soften = (x: number, z: number) => {
      const reach = Math.max(0, Math.hypot(x, z) - 0.46);
      const angle = Math.atan2(x, z);
      return reach * (0.11 * Math.sin(angle * 2 + 0.6) + 0.06 * Math.sin(angle * 5 + 2) - 0.16 * Math.max(0, -Math.cos(angle)));
    };
    fold(hat, p => { p.y += soften(p.x, p.z) + (p.y > 0.9 ? 0.05 * Math.sin(p.x * 9 + 1) * Math.cos(p.z * 7) : 0); });
    cutFrom(sharedRegion('felt'), hat);
    hat.rotation.x = -0.1;
    add(shadeMesh(hat, (x, y, z) => (y < 0.5 + soften(x, z) && Math.hypot(x, z) < 1.04 ? 0.45 : 1) * (Math.hypot(x, z) < 0.56 && y < 0.72 ? 0.7 : 1)), kit.cloth, Color3.White());
    const ribbon = lathe([[0.458, 0.65], [0.468, 0.66], [0.456, 0.77], [0.444, 0.785]], 1, 30);
    ribbon.rotation.x = -0.1;
    add(ribbon, kit.leather, rgb(0.16, 0.14, 0.19));
    // Sous le voile de deuil, on devine un visage.
    const drape = lathe([[0.5, 0.6], [0.5, 0.42], [0.49, 0.2], [0.49, 0.0], [0.5, -0.2], [0.53, -0.42], [0.57, -0.66]], 1, 36);
    fold(drape, p => {
      const angle = Math.atan2(p.x, p.z);
      const fall = Math.max(0, 0.6 - p.y);
      const swell = 1 + fall * (0.055 * Math.cos(angle * 9 + Math.sin(angle * 2) * 1.5) + 0.03 * Math.cos(angle * 4 + 1));
      p.x *= swell;
      p.z *= swell;
    });
    add(drape, veil, Color3.White());
    const face = sculptFace(scene, 20);
    const lines = faceLines(scene);
    for (const [piece, color] of [[face, rgb(0.74, 0.7, 0.72)], ...lines.map(line => [line, HOLLOW] as const)] as const) {
      piece.scaling.setAll(0.8);
      piece.position.set(0, 0.0, -0.02);
      add(piece, kit.satin, color);
    }
    add(sphere(0.8, 5, [0, 0.32, -0.16]), kit.matte, HOLLOW);
    add(sphere(0.1, 8, [0, 0.69, 0.49]), pin, Color3.White());
  }
  for (const run of pending) run();

  const solid = parts.build();
  const lantern = id === 'boss' ? createLantern(scene, mount) : null;
  if (lantern) garment.mesh.material = lantern.shroud;
  const headgear = lantern ? lantern.meshes.slice(0, 2) : solid.filter(m => m.parent === mount && m.material === (id === 'mage' ? kit.cloth : kit.iron));
  return {
    shove: (x, z) => garment.shove(x, z),
    meshes: [garment.mesh, ...solid, ...(lantern?.meshes ?? [])],
    silhouette: [garment.mesh, ...headgear],
    setCracks: () => {},
    update: (dtMs, nowMs) => {
      garment.update(dtMs, nowMs);
      lantern?.meshes[2].scaling.set(1 + 0.06 * Math.sin(nowMs * 0.013), 1.15 + 0.12 * Math.sin(nowMs * 0.0171) + 0.07 * Math.sin(nowMs * 0.041), 1 + 0.06 * Math.sin(nowMs * 0.013));
    },
  };
}

/** Taille une pièce tournée dans une zone de l'image des costumes : `u` en fait le tour, `v` descend du haut du profil. */
function cutFrom(region: Region, mesh: Mesh): void {
  const uv = mesh.getVerticesData(VertexBuffer.UVKind)!;
  for (let i = 0; i < uv.length; i += 2) [uv[i], uv[i + 1]] = regionUv(region, uv[i + 1]!, 1 - uv[i]!);
  mesh.setVerticesData(VertexBuffer.UVKind, uv);
}

type Lathe = (points: readonly (readonly [number, number])[], arc?: number, tessellation?: number) => Mesh;
type Ball = (diameter: number, segments: number, at: [number, number, number], size?: [number, number, number], slice?: number) => Mesh;

/** Heaume et épaulières du Colosse : des plaques qui se recouvrent, des bords roulés, des clous. */
function dressKnight(scene: Scene, add: Add, lathe: Lathe, sphere: Ball, kit: Kit, chest: TransformNode): void {
  const steel = rgb(0.42, 0.39, 0.37), dark = rgb(0.24, 0.215, 0.2), brass = rgb(0.42, 0.29, 0.15);
  const around = (radius: number, angle: number, y: number): [number, number, number] => [Math.sin(angle) * radius, y, Math.cos(angle) * radius];
  /** Lame courbe, posée sur le heaume entre deux angles. */
  const strip = (from: number, to: number, points: readonly (readonly [number, number])[], material: PBRMaterial, color: Color3) => {
    const mesh = lathe(points, (to - from) / (Math.PI * 2), Math.max(6, Math.round((to - from) * 7)));
    // Une surface tournée part de l'axe x et s'enroule vers l'arrière : on la ramène devant.
    mesh.rotation.y = to - Math.PI / 2;
    add(mesh, material, color);
  };
  // La calotte coiffe la plaque du bas, d'un doigt.
  const crown = lathe([[0, 1.12], [0.13, 1.1], [0.27, 1.0], [0.36, 0.84], [0.405, 0.66], [0.418, 0.5], [0.422, 0.44], [0.405, 0.44]], 1, 28);
  add(shadeMesh(crown, (_x, y) => (y < 0.445 ? 0.35 : 1)), kit.iron, steel);
  const jaw = lathe([[0.4, 0.5], [0.404, 0.3], [0.4, 0.05], [0.385, -0.12], [0.35, -0.25], [0.32, -0.25]], 1, 28);
  add(shadeMesh(jaw, (_x, y) => (y > 0.36 ? 0.55 : 1 - 0.35 * Math.max(0, -y * 3))), kit.iron, steel);
  // La fente des yeux : un vide, entre deux lèvres d'acier.
  for (const side of [-1, 1]) {
    const [from, to] = side > 0 ? [0.09, 0.72] : [-0.72, -0.09];
    strip(from, to, [[0.409, 0.345], [0.409, 0.292]], kit.matte, HOLLOW);
    strip(from - 0.03, to + 0.03, [[0.404, 0.376], [0.424, 0.37], [0.426, 0.35], [0.406, 0.343]], kit.iron, dark);
    strip(from - 0.03, to + 0.03, [[0.406, 0.294], [0.426, 0.288], [0.424, 0.268], [0.404, 0.262]], kit.iron, dark);
    // Trous d'aération, en quinconce.
    for (let row = 0; row < 4; row++) {
      for (let k = 0; k < 3 - (row % 2); k++) {
        const angle = side * (0.3 + (row % 2) * 0.055 + k * 0.11), y = 0.17 - row * 0.066;
        const hole = CreateCylinder('hole', { height: 0.012, diameter: 0.03, tessellation: 7 }, scene);
        hole.position.set(...around(0.402, angle, y));
        hole.rotation.set(Math.PI / 2, 0, 0);
        hole.rotation.y = angle;
        add(hole, kit.matte, HOLLOW);
      }
    }
  }
  // Nasal et bandeau de laiton, rivetés.
  const nasal = [[0.3, 0.97], [0.36, 0.86], [0.405, 0.68], [0.422, 0.5], [0.415, 0.3], [0.405, 0.05], [0.39, -0.12], [0.358, -0.25]] as const;
  add(CreateTube('nasal', { path: nasal.map(([z, y]) => new Vector3(0, y, z)), radius: 0.034, tessellation: 8, cap: Mesh.CAP_ALL }, scene), kit.iron, brass);
  const brow = lathe([[0.418, 0.5], [0.436, 0.492], [0.438, 0.45], [0.42, 0.436]], 1, 28);
  add(brow, kit.iron, brass);
  for (let i = 0; i < 10; i++) add(sphere(0.034, 1, around(0.436, (i + 0.5) * (Math.PI / 5), 0.471)), kit.iron, rgb(0.6, 0.5, 0.36));

  // Trois lames par épaule, chacune sous la précédente.
  for (const side of [-1, 1]) {
    for (const [i, size] of [0.27, 0.225, 0.185].entries()) {
      const plate = lathe([[0, 0.8], [0.3, 0.765], [0.62, 0.62], [0.86, 0.36], [0.97, 0.08], [1.0, 0.0], [1.04, -0.02], [1.04, -0.08], [0.94, -0.06]].map(([x, y]) => [x! * size, y! * size] as const), 1, 20);
      plate.position.set(side * (0.33 + i * 0.075), 0.235 - i * 0.085, 0);
      plate.rotation.z = side * -(0.5 + i * 0.22);
      add(shadeMesh(plate, (_x, y) => (y < -0.02 * size ? 0.6 : 1) * (i > 0 && y > 0.45 * size ? 0.35 : 1)), kit.iron, steel.scale(1 - i * 0.08), chest);
    }
  }
}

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

/** Tête d'un veilleur errant au combat, et l'étoffe noire de sa robe. */
function createLantern(scene: Scene, mount: TransformNode): { meshes: [Mesh, Mesh, Mesh]; shroud: PBRMaterial } {
  const shroud = createMaterial(scene, 'shroud', { color: rgb(0.02, 0.019, 0.024), roughness: 0.82, twoSided: true });
  const iron = createMaterial(scene, 'lantern-iron', { color: rgb(0.16, 0.125, 0.095), roughness: 0.46, metallic: 0.85, twoSided: true });
  const fire = createMaterial(scene, 'lantern-fire', { color: Color3.Black(), emissive: rgb(6.5, 2.3, 0.5) });
  const { meshes } = lanternHead(scene, iron, shroud, fire, mount);
  return { meshes, shroud };
}
