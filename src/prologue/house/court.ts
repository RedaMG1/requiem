import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { createRng } from '../../core/rng';
import { Builder } from '../../map/build';
import { createGrowth } from '../../map/growth';
import { createHouses } from '../../map/houses';
import { createLights } from '../../map/nature';
import { DOOR, GATE, ROOM, TREE, WALL, WINDOW, YARD } from './layout';
import type { Matter } from './matter';
import { buildVillage } from './village';
import { groundAt } from './yard';

/** Ce qui entoure la cour : les maisons voisines, les murs, le lierre et les bougies. */
export interface Court {
  /** Ses matières, pour bâtir autre chose avec. */
  readonly stuff: Record<string, unknown>;
  /** Le quartier, vu à toute heure depuis la cour ou par le toit ouvert. */
  readonly town: readonly Mesh[];
  /** Ce qui est plaqué sur la façade de la famille : encadrements, chaînes d'angle, vitrail. Seulement quand la maison est debout et qu'on est dehors. */
  readonly facade: readonly Mesh[];
  /** Les portes du village : ouvertes la nuit du feu, fermées le reste du temps. */
  readonly doors: { readonly open: readonly Mesh[]; readonly shut: readonly Mesh[] };
  /** Le pan de clôture du voisin : 0 par terre, 1 debout. */
  mend(up: number): void;
  readonly fence: readonly Mesh[];
  readonly lights: { readonly wax: Mesh; readonly flame: Mesh; readonly pool: Mesh; update(dt: number, t: number): void };
}

/** Hauteur du mur du nord : assez bas pour voir la vallée et la cathédrale par-dessus. */
const LOW = 1.3;

/**
 * Le quartier de la famille, bâti par les mêmes mains que la ville (`src/map`) : ses maisons, ses matières, son lierre.
 * Tout est rassemblé par matière : une demi-douzaine de dessins, quel que soit le nombre de maisons.
 */
export function buildCourt(scene: Scene, matter: Matter): Court {
  const rng = createRng(1207), R = (a: number, b: number) => a + (b - a) * rng.next();
  const small = (band: string, base: number[]) => ({ material: matter.trim, band, base });
  const wood = small('beam', [0.62, 0.56, 0.5]), planks = small('plank', [0.72, 0.66, 0.6]), bars = small('iron', [0.55, 0.55, 0.6]), glass = small('glass', [1, 1, 1]), sackcloth = small('sack', [1, 1, 1]), ashlar = small('stone', [0.86, 0.84, 0.82]), plain = small('plain', [0.012, 0.011, 0.013]);
  const { wall, plaster, slate, glow, foliage, paving } = matter;
  const house = createHouses({ rng, wall, slate, plaster, glow, wood, planks, bars, glass, sackcloth, ashlar });
  const growth = createGrowth(scene, foliage);

  const b = new Builder(scene, 'court');
  /** Les maisons lointaines, sans leurs détails, mais dans les mêmes dessins. */
  const distant = Object.create(b, { name: { value: 'town' } }) as Builder;

  // --- Les voisins : ils ferment la cour à l'ouest et à l'est ---
  const front = YARD.x + 0.3;
  house(b, -front - 3.8, -8.3, 8.6, 7.6, 7.4, Math.PI / 2, 0, 0.45, 0.72);
  house(b, -front - 3.5, -17.2, 7.8, 7, 9.2, Math.PI / 2, 0, 0.4, 0.8);
  house(b, front + 3.8, -7.9, 8.4, 7.6, 8.4, -Math.PI / 2, 0, 0.45, 0.76);
  house(b, front + 3.6, -16.7, 8, 7.2, 3.7, -Math.PI / 2, 0, 0.6, 0.62);
  // Derrière la maison, le quartier monte.
  for (const [x, z, w, d, h, turn] of [[-10.6, 13.4, 8.4, 8, 9.6, 2.98], [0.8, 14.8, 9, 8, 11, Math.PI], [11.4, 12.9, 8.2, 8, 9.2, 3.3], [-20, 6, 8, 8, 9, 1.6], [20.5, 5, 8, 8, 9.6, -1.5]] as const) house(distant, x, z, w, d, h, turn, 0, 0.35);
  // Et au-delà du portail, la rue descend jusqu'à la vieille cathédrale.
  const village = buildVillage(scene, { b, distant, house, growth, wall, plaster, slate, glow, paving, wood, planks, bars, ashlar, sackcloth, plain, R }) as { night: Mesh[]; day: Mesh[]; panels: Mesh[]; foot: { x: number; y: number; z: number } };

  // --- Les murs ---
  /** Un mur de moellons, par longueurs inégales, sous un chaperon de pierre de taille. */
  const rampart = (x0: number, x1: number, z: number, high: number, wild: number) => {
    for (let x = x0; x < x1 - 0.05;) {
      const long = Math.min(x1 - x, x1 - x < 3 ? 3 : R(1.7, 2.7)), h = high + R(-wild, wild), mid = x + long / 2, y = groundAt(mid, z);
      b.box(mid, y - 0.6, z, long + 0.02, h + 0.6, 0.5, wall, R(0.8, 1.05));
      b.box(mid, y + h, z, long + 0.06, 0.13, 0.66, ashlar, R(0.75, 1), 0, R(-0.012, 0.012));
      x += long;
    }
  };
  const [west, east] = [GATE.x - GATE.half, GATE.x + GATE.half];
  rampart(-front, west - 0.6, YARD.north, LOW, 0.14);
  rampart(east + 0.6, front, YARD.north, LOW, 0.14);
  for (const x of [west - 0.3, east + 0.3]) {
    const y = groundAt(x, YARD.north);
    b.box(x, y - 0.5, YARD.north, 0.78, 2.9, 0.78, wall, 0.95);
    b.box(x, y + 2.4, YARD.north, 1, 0.16, 1, ashlar, 0.95);
    b.box(x, y + 2.56, YARD.north, 0.6, 0.1, 0.6, ashlar, 0.85);
  }
  // De la maison aux voisins : on ne sort de la cour que par le portail.
  const corner = ROOM.x + WALL.base;
  rampart(-front, -corner + 0.1, -3.9, 2.5, 0.05);
  rampart(corner - 0.1, front, -3.9, 2.5, 0.05);

  // Le cercle de pierres du pommier.
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2, x = TREE.x + Math.sin(a) * TREE.ring * 0.88, z = TREE.z + Math.cos(a) * TREE.ring * 0.88;
    b.box(x, groundAt(x, z) - 0.2, z, 0.56, R(0.46, 0.56), 0.3, ashlar, R(0.7, 0.95), a);
  }

  // --- Ce qui pousse et ce qui pend ---
  growth.ivy(b, -front + 0.02, -10.7, Math.PI / 2, 1.9, 5.2);
  growth.ivy(b, -front + 0.02, -13.6, Math.PI / 2, 1.5, 3.4);
  growth.ivy(b, front - 0.02, -12.1, -Math.PI / 2, 2, 4.4);
  growth.ivy(b, -8.4, -4.16, Math.PI, 2.4, 2.3);
  growth.ivy(b, 11.2, -4.16, Math.PI, 2.2, 2.4);
  growth.ivy(b, -corner + 0.5, -4.24, Math.PI, 0.9, 2.9);
  for (const x of [-9.6, -3.2, 9.4]) growth.ivy(b, x, YARD.north + 0.27, 0, 1.8, 1.25);
  growth.verge(b, -front + 0.35, -4.6, -front + 0.35, YARD.north + 0.6, 16);
  growth.verge(b, front - 0.35, -4.6, front - 0.35, YARD.north + 0.6, 14);
  growth.verge(b, 5.6, -4.45, front - 0.6, -4.45, 9);
  growth.verge(b, 4.4, YARD.north + 0.5, front - 0.6, YARD.north + 0.5, 10);
  growth.washing(b, [corner + 0.1, 3.35, -4.42], [front - 0.1, 3.7, -4.42], 4, sackcloth);

  // --- La façade de la famille ---
  const f = new Builder(scene, 'facade'), face = -(ROOM.z + WALL.base);
  for (const e of [-1, 1]) for (let k = 0; k < 7; k++) {
    const long = k % 2 ? 0.42 : 0.66;
    f.box(e * (corner - long / 2 + 0.03), 0.02 + k * 0.48, face + 0.22, long, 0.47, 0.52, ashlar, R(0.75, 1.05));
  }
  /** Un encadrement de pierre autour d'une ouverture du mur nord. */
  const surround = (x: number, half: number, bottom: number, top: number) => {
    for (const e of [-1, 1]) f.box(x + e * (half + 0.13), bottom, face + 0.02, 0.27, top - bottom, 0.3, ashlar, R(0.85, 1));
    f.box(x, top, face + 0.02, half * 2 + 0.75, 0.34, 0.34, ashlar, 0.95);
  };
  surround(DOOR.x, DOOR.half, 0, DOOR.top);
  f.box(DOOR.x, -0.12, face - 0.3, DOOR.half * 2 + 0.6, 0.2, 0.8, ashlar, 0.9);
  surround(WINDOW.x, WINDOW.half, WINDOW.bottom, WINDOW.top);
  f.box(WINDOW.x, WINDOW.bottom - 0.18, face - 0.04, WINDOW.half * 2 + 0.7, 0.18, 0.46, ashlar, 1);
  // Le vitrail, éclairé de l'intérieur.
  f.pane(WINDOW.x, WINDOW.bottom, -(ROOM.z + 0.34), WINDOW.half * 2, WINDOW.top - WINDOW.bottom, 0.04, glow, 2, Math.PI);

  // --- Quelques bougies, comme en ville ---
  const spots: { x: number; y: number; z: number; lit: boolean; size: number; pool: number }[] = [];
  const candle = (x: number, y: number, z: number, size: number) => spots.push({ x, y, z, lit: true, size, pool: groundAt(x, z) + 0.05 });
  for (const x of [west - 0.3, east + 0.3]) { const y = groundAt(x, YARD.north) + 2.66; candle(x, y, YARD.north, 0.55); candle(x + 0.17, y, YARD.north + 0.12, 0.4); }
  for (const [x, z, size] of [[1.72, -4.62, 0.9], [1.5, -4.85, 0.6], [1.9, -4.95, 0.7], [3.86, -4.66, 0.75]] as const) candle(x, groundAt(x, z) + 0.04, z, size);

  const built = (from: Builder): Mesh[] => {
    const meshes = from.build() as Mesh[];
    for (const mesh of meshes) {
      mesh.receiveShadows = false;
      // Le lierre et l'herbe des murs ne bougent pas : seules les branches du pommier prennent le vent.
      if (mesh.material === foliage) mesh.setVerticesData('sway', new Float32Array(mesh.getTotalVertices()), false, 1);
    }
    return meshes;
  };
  const { foot, panels } = village;
  for (const panel of panels) { panel.unfreezeWorldMatrix(); panel.receiveShadows = false; panel.position.set(foot.x, foot.y, foot.z); }
  const mend = (up: number) => { for (const panel of panels) panel.rotation.z = -1.42 * (1 - up); };
  for (const mesh of [...village.night, ...village.day]) mesh.receiveShadows = false;
  mend(1);
  return { stuff: { wall, paving, ashlar, wood, planks, bars, plain, glow }, town: built(b), facade: built(f), doors: { open: village.night, shut: village.day }, fence: panels, mend, lights: createLights(scene, spots, 'court') as Court['lights'] };
}
