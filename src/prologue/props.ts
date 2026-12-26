import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';
import { createRng } from '../core/rng';
import { createMaterial, paintMesh, rgb } from '../scene/materials';

/**
 * Les objets que l'histoire déplace. Ce sont des FORMES PROVISOIRES, très simples : les vrais modèles sont demandés à Astra
 * (`/mnt/project-files/histoire/message-astra-debut.md`). Un modèle reçu remplace une forme ici, et rien d'autre ne change.
 */
export const PROP_IDS = ['horse', 'cripple', 'leg', 'boots', 'spider', 'bowl', 'bowl2', 'bowl3', 'bowl4', 'trap', 'sheet', 'loaf', 'rag', 'hammer', 'pail', 'blade', 'knife', 'candlestick', 'wrap', 'beam', 'prints', 'bare', 'square'] as const;
export type PropId = (typeof PROP_IDS)[number];

/** Où poser un objet : à cet endroit, ou accroché à une main. */
export interface Rest { turn?: number; tilt?: number; roll?: number }

export interface Props {
  readonly meshes: readonly AbstractMesh[];
  /** Pose un objet là, ou l'accroche. `null` : il n'est plus là. */
  show(id: PropId, at: Vector3 | null, rest?: Rest): void;
  /** Accroché à une main, décalé de tant. */
  hand(id: PropId, node: TransformNode, offset?: Vector3, rest?: Rest): void;
  at(id: PropId): Mesh;
  /** Le fil de leur mère, du premier point au dernier. `null` : rangé. */
  lay(path: readonly Vector3[] | null): void;
  /** Le fil déjà enroulé, de 0 à 1, et la main qui tient le bout. */
  wind(share: number, hand: Vector3 | null): void;
  clear(): void;
}

/** Finesse du fil : assez de points pour que le bout suive la main sans à-coup. */
const THREAD_POINTS = 240, THREAD_SIDES = 5;

export function createProps(scene: Scene): Props {
  const material = createMaterial(scene, 'props', { color: Color3.White(), roughness: 0.82 });
  material.maxSimultaneousLights = 4;
  type Triple = readonly [number, number, number];
  const finish = (mesh: Mesh, [x, y, z]: Triple, color: Color3, [rx, ry, rz]: Triple = [0, 0, 0]) => {
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    paintMesh(mesh, color);
    return mesh;
  };
  const rod = (at: Triple, height: number, bottom: number, top: number, color: Color3, turn: Triple = [0, 0, 0], sides = 9) => finish(CreateCylinder('prop', { height, diameterBottom: bottom, diameterTop: top, tessellation: sides }, scene), at, color, turn);
  const block = (at: Triple, [width, height, depth]: Triple, color: Color3, turn: Triple = [0, 0, 0]) => finish(CreateBox('prop', { width, height, depth }, scene), at, color, turn);
  const ball = (at: Triple, [x, y, z]: Triple, color: Color3, turn: Triple = [0, 0, 0], segments = 6) => finish(CreateSphere('prop', { diameterX: x, diameterY: y, diameterZ: z, segments }, scene), at, color, turn);
  const merge = (name: PropId, parts: Mesh[]) => {
    const mesh = Mesh.MergeMeshes(parts, true, true)!;
    mesh.name = name;
    mesh.material = material;
    mesh.receiveShadows = true;
    mesh.isPickable = false;
    mesh.rotationQuaternion = null;
    mesh.setEnabled(false);
    return mesh;
  };
  const OAK = rgb(0.27, 0.14, 0.055), DARK = rgb(0.2, 0.12, 0.06), LEATHER = rgb(0.15, 0.085, 0.05), RED = rgb(0.5, 0.035, 0.03), CLAY = rgb(0.34, 0.16, 0.08), CRUST = rgb(0.3, 0.13, 0.035), LINEN = rgb(0.62, 0.55, 0.42), IRON = rgb(0.13, 0.13, 0.14), STEEL = rgb(0.42, 0.42, 0.45), SOOT = rgb(0.03, 0.026, 0.024), WAX = rgb(0.72, 0.62, 0.44), DUST = rgb(0.045, 0.045, 0.05);

  // Un cheval taillé au couteau, long comme une main. `legs` : ses pattes en place.
  const horse = (legs: readonly number[]) => [
    ball([0, 0.2, 0], [0.13, 0.14, 0.32], OAK), rod([0, 0.3, 0.16], 0.2, 0.09, 0.07, OAK, [0.6, 0, 0]), ball([0, 0.385, 0.25], [0.07, 0.08, 0.17], OAK, [0.35, 0, 0]), block([0, 0.33, 0.12], [0.02, 0.16, 0.05], DARK, [0.6, 0, 0]), rod([0, 0.2, -0.19], 0.16, 0.03, 0.045, DARK, [0.5, 0, 0], 6),
    ...[-1, 1].map(e => ball([e * 0.022, 0.45, 0.2], [0.022, 0.05, 0.02], OAK)),
    ...([[-0.04, 0.1], [0.04, 0.1], [-0.04, -0.1], [0.04, -0.1]] as const).flatMap(([x, z], i) => (legs.includes(i) ? [rod([x, 0.08, z], 0.17, 0.034, 0.05, OAK, [0, 0, 0], 7)] : [])),
  ];
  const foot = (x: number, z: number, turn: number, long: number, wide: number) => [ball([x, 0, z], [wide, 0.008, long * 0.62], DUST, [0, turn, 0], 5), ball([x - Math.sin(turn) * long * 0.42, 0, z - Math.cos(turn) * long * 0.42], [wide * 0.72, 0.008, long * 0.34], DUST, [0, turn, 0], 4)];
  const bootprints = () => {
    const rng = createRng(33), parts: Mesh[] = [];
    // Tout le village est passé là : ça tourne, ça se croise. Le centre et le mur de la petite restent lisibles.
    for (let i = 0; i < 95; i++) {
      const a = rng.next() * 6.28, r = 0.8 + Math.sqrt(rng.next()) * 2.6, x = Math.sin(a) * r, z = Math.cos(a) * r * 1.15;
      if (x < -2.6 && Math.abs(z) < 1.5) continue;
      parts.push(...foot(x, z, a + Math.PI / 2 + (rng.next() - 0.5) * 1.4, 0.34, 0.12));
    }
    for (let i = 0; i < 9; i++) parts.push(...foot((i % 2 ? 0.13 : -0.13) + 0.25 * Math.sin(i), 3.6 - i * 0.42, Math.PI + 0.1, 0.34, 0.12));
    return parts;
  };
  const dish = () => [finish(CreateCylinder('prop', { height: 0.13, diameterBottom: 0.18, diameterTop: 0.37, tessellation: 14, cap: Mesh.CAP_START }, scene), [0, 0.065, 0], CLAY), finish(CreateCylinder('prop', { height: 0.12, diameterBottom: 0.15, diameterTop: 0.34, tessellation: 14, cap: Mesh.NO_CAP, sideOrientation: Mesh.BACKSIDE }, scene), [0, 0.072, 0], CLAY), rod([0, 0.09, 0], 0.006, 0.3, 0.3, rgb(0.3, 0.17, 0.06), [0, 0, 0], 14)];
  const sword = (long: number) => [block([0, long / 2, 0], [0.055, long, 0.014], STEEL), block([0, 0, 0], [0.24, 0.035, 0.045], IRON), rod([0, -0.1, 0], 0.18, 0.035, 0.035, LEATHER)];
  const meshes: Record<PropId, Mesh> = {
    horse: merge('horse', horse([0, 1, 2, 3])),
    cripple: merge('cripple', horse([0, 2, 3])),
    leg: merge('leg', [rod([0, 0, 0], 0.17, 0.034, 0.05, OAK, [0, 0, 0], 7)]),
    boots: merge('boots', [-1, 1].flatMap(e => [rod([e * 0.13, 0.24, 0], 0.4, 0.17, 0.19, LEATHER), ball([e * 0.13, 0.06, 0.09], [0.16, 0.14, 0.36], LEATHER), block([e * 0.13, 0.012, 0.07], [0.15, 0.024, 0.34], SOOT), ...(e > 0 ? Array.from({ length: 6 }, (_, i) => block([0.225 - i * 0.012, 0.1 + i * 0.018, 0.02 + i * 0.026], [0.01, 0.045, 0.012], RED, [0, 0.4, i % 2 ? 0.7 : -0.7])) : [])])),
    spider: merge('spider', [ball([0, 0.035, -0.025], [0.06, 0.05, 0.075], SOOT), ball([0, 0.032, 0.03], [0.036, 0.034, 0.04], SOOT), ...[-1, 1].flatMap(e => [0, 1, 2, 3].flatMap(i => { const a = 0.55 + i * 0.62, r = 0.05; return [rod([e * Math.sin(a) * r, 0.05, Math.cos(a) * r + 0.01], 0.075, 0.007, 0.009, SOOT, [Math.cos(a) * 0.9, 0, -e * Math.sin(a) * 0.9], 4), rod([e * Math.sin(a) * r * 2.1, 0.034, Math.cos(a) * r * 2.1 + 0.01], 0.08, 0.004, 0.007, SOOT, [-Math.cos(a) * 0.5, 0, e * Math.sin(a) * 0.5], 4)]; }))]),
    bowl: merge('bowl', dish()), bowl2: merge('bowl2', dish()), bowl3: merge('bowl3', dish()), bowl4: merge('bowl4', dish()),
    trap: merge('trap', [finish(CreateCylinder('prop', { height: 0.14, diameterBottom: 0.37, diameterTop: 0.18, tessellation: 14 }, scene), [0, 0.07, 0], CLAY)]),
    sheet: merge('sheet', [block([0, 0.006, 0], [0.44, 0.006, 0.4], LINEN)]),
    loaf: merge('loaf', [ball([0, 0.1, 0], [0.34, 0.2, 0.52], CRUST, [0, 0, 0], 8), ...[-0.13, 0, 0.13].map(z => block([0, 0.2, z], [0.2, 0.012, 0.03], rgb(0.5, 0.32, 0.14), [0, 0.5, 0]))]),
    rag: merge('rag', [ball([0, 0.02, 0], [0.24, 0.07, 0.2], LINEN, [0, 0.4, 0], 5), ball([0.06, 0.03, 0.03], [0.14, 0.07, 0.14], rgb(0.5, 0.44, 0.34), [0, 0, 0], 4)]),
    hammer: merge('hammer', [rod([0, 0.1, 0], 0.46, 0.036, 0.03, OAK), block([0, 0.33, 0], [0.07, 0.075, 0.2], IRON)]),
    pail: merge('pail', [finish(CreateCylinder('prop', { height: 0.4, diameterBottom: 0.32, diameterTop: 0.42, tessellation: 14, cap: Mesh.CAP_START }, scene), [0, 0.2, 0], DARK), finish(CreateCylinder('prop', { height: 0.38, diameterBottom: 0.29, diameterTop: 0.39, tessellation: 14, cap: Mesh.NO_CAP, sideOrientation: Mesh.BACKSIDE }, scene), [0, 0.21, 0], DARK), rod([0, 0.28, 0], 0.01, 0.36, 0.36, rgb(0.05, 0.07, 0.09), [0, 0, 0], 14), ...[0.1, 0.33].map(y => finish(CreateCylinder('prop', { height: 0.035, diameterBottom: 0.35 + y * 0.18, diameterTop: 0.36 + y * 0.18, tessellation: 14, cap: Mesh.NO_CAP }, scene), [0, y, 0], IRON))]),
    /** Son épée, pendue au clou. Dans sa main, c'est celle de son modèle. */
    blade: merge('blade', sword(1.02)),
    knife: merge('knife', sword(0.34)),
    candlestick: merge('candlestick', [rod([0, 0.01, 0], 0.02, 0.26, 0.24, IRON, [0, 0, 0], 14), rod([0, 0.07, 0], 0.12, 0.05, 0.04, IRON), rod([0, 0.135, 0], 0.02, 0.12, 0.12, IRON, [0, 0, 0], 12), rod([0, 0.18, 0], 0.08, 0.07, 0.05, WAX), rod([0, 0.23, 0], 0.03, 0.008, 0.006, SOOT, [0, 0, 0], 5)]),
    wrap: merge('wrap', Array.from({ length: 7 }, (_, i) => rod([0, -0.045 + i * 0.015, 0], 0.011, 0.115, 0.115, RED, [0.08 * Math.sin(i * 2.1), 0, 0.1 * Math.cos(i * 1.7)], 10))),
    beam: merge('beam', [block([0, 0, 0], [2.7, 0.24, 0.26], SOOT, [0.05, 0, 0]), ...[-0.9, -0.2, 0.7, 1.1].map((x, i) => block([x, 0.1, 0.06 * (i % 2 ? 1 : -1)], [0.3, 0.07, 0.2], rgb(0.075, 0.06, 0.055), [0, i, 0.06]))]),
    prints: merge('prints', bootprints()),
    bare: merge('bare', [...foot(-0.075, 0, 0.06, 0.2, 0.08), ...foot(0.075, 0, -0.06, 0.2, 0.08)]),
    /** La trace du coffre : un carré plus clair. */
    square: merge('square', [block([0, 0.004, 0], [1.56, 0.006, 0.72], rgb(0.42, 0.33, 0.25))]),
  };

  /** Le fil : un tube dont on ne dessine que ce qui reste à enrouler. */
  const red = createMaterial(scene, 'thread', { color: RED, roughness: 0.6 });
  red.maxSimultaneousLights = 4;
  red.emissiveColor = rgb(0.1, 0.006, 0.005);
  let thread: Mesh | null = null, points: readonly Vector3[] = [];
  const link = CreateCylinder('thread-link', { height: 1, diameter: 0.014, tessellation: 5 }, scene);
  link.material = red;
  link.isPickable = false;
  link.setEnabled(false);
  link.rotationQuaternion = null;
  const middle = new Vector3(), way = new Vector3();

  const place = (mesh: Mesh, { turn = 0, tilt = 0, roll = 0 }: Rest) => {
    mesh.rotation.set(tilt, turn, roll);
    mesh.setEnabled(true);
  };
  return {
    meshes: [...Object.values(meshes), link],
    at: id => meshes[id],
    show(id, at, rest = {}) {
      const mesh = meshes[id];
      if (!at) return mesh.setEnabled(false);
      mesh.parent = null;
      mesh.position.copyFrom(at);
      place(mesh, rest);
    },
    hand(id, node, offset, rest = {}) {
      const mesh = meshes[id];
      mesh.parent = node;
      mesh.position.set(offset?.x ?? 0, offset?.y ?? 0, offset?.z ?? 0);
      place(mesh, rest);
    },
    lay(path) {
      thread?.dispose();
      thread = null;
      points = [];
      link.setEnabled(false);
      if (!path) return;
      // Des points réguliers : le bout avance d'autant à chaque pas.
      const along = [0];
      for (let i = 1; i < path.length; i++) along.push(along[i - 1]! + Vector3.Distance(path[i - 1]!, path[i]!));
      const whole = along.at(-1)!;
      points = Array.from({ length: THREAD_POINTS }, (_, i) => {
        const at = (i / (THREAD_POINTS - 1)) * whole;
        let k = 1;
        while (k < along.length - 1 && along[k]! < at) k++;
        const share = (at - along[k - 1]!) / (along[k]! - along[k - 1]!), sag = Math.min(0.22, (along[k]! - along[k - 1]!) * 0.05) * 4 * share * (1 - share);
        return Vector3.Lerp(path[k - 1]!, path[k]!, share).addInPlaceFromFloats(0, -sag, 0);
      });
      thread = CreateTube('thread', { path: [...points], radius: 0.007, tessellation: THREAD_SIDES }, scene);
      thread.material = red;
      thread.isPickable = false;
      thread.alwaysSelectAsActiveMesh = true;
    },
    wind(share, hand) {
      if (!thread) return;
      const first = Math.min(THREAD_POINTS - 1, Math.floor(share * (THREAD_POINTS - 1))), sub = thread.subMeshes[0]!, each = thread.getTotalIndices() / (THREAD_POINTS - 1);
      thread.setEnabled(first < THREAD_POINTS - 1);
      sub.indexStart = first * each;
      sub.indexCount = thread.getTotalIndices() - first * each;
      link.setEnabled(hand !== null && first < THREAD_POINTS - 1);
      if (!hand) return;
      const to = points[first]!;
      to.subtractToRef(hand, way);
      const length = way.length();
      Vector3.CenterToRef(hand, to, middle);
      link.position.copyFrom(middle);
      link.scaling.y = length;
      // Un cylindre est debout : on le couche vers le nœud.
      link.rotation.set(Math.acos(Math.max(-1, Math.min(1, way.y / Math.max(1e-3, length)))), Math.atan2(way.x, way.z), 0);
    },
    clear() {
      for (const mesh of Object.values(meshes)) {
        mesh.parent = null;
        mesh.setEnabled(false);
      }
      thread?.dispose();
      thread = null;
      points = [];
      link.setEnabled(false);
    },
  };
}
