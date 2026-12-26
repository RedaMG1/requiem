import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Constants } from '@babylonjs/core/Engines/constants';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { createRng } from '../core/rng';
import { Builder } from '../map/build';
import type { Pane } from '../map/glow';
import { lend, loadStone } from '../map/stone';
import { bandV, SHEET_METRES } from '../map/trim';

/** Les matières de la ville dont la cathédrale est bâtie : les mêmes pierres dehors et dedans. */
export interface Masonry {
  wall: PBRMaterial;
  paving: PBRMaterial;
  /** La planche des petites matières : pierre de taille, bois, fer. Voir `src/map/trim.ts`. */
  trim: PBRMaterial;
}

/** `town` : celles de la carte, quand le combat s'y joue. Les images ne sont alors chargées qu'une fois. */
export async function loadMasonry(scene: Scene, town?: Masonry): Promise<Masonry> {
  const names = ['wall', 'paving', 'trim'] as const;
  const [wall, paving, trim] = await Promise.all(names.map(async name => (town ? lend(town[name], scene) : loadStone(scene, name)) as PBRMaterial));
  // Sous la rosace, une flaque ne doit pas devenir un miroir blanc.
  paving!.specularIntensity = 0.5;
  return { wall: wall!, paving: paving!, trim: trim! };
}

/** Les piles, de l'entrée jusqu'à la rosace. Les bougies se posent au pied de celles du milieu. */
export const COLUMN_X = 7.4;
export const COLUMN_Z = [7, 2, -3, -8, -13];
const PIERS = [12, ...COLUMN_Z, -18];
const AISLE = 12.6;
/** Le mur de la rosace, et celui des portes. */
const [EAST, WEST] = [-19.6, 16];
/** Largeur que couvre l'image des dalles, comme dans les rues. */
export const PAVING_METRES = 5.5;
/** Juste assez haut pour ne pas se mêler au sol de la ville, bâti dans la même scène. */
const FLOOR_Y = 0.015;
const ROSE = { y: 10.4, radius: 6.72 };

type Point = readonly [number, number, number];
/** Une ouverture en arc brisé dans un pan de mur. */
interface Opening { half: number; sill: number; spring: number; rise: number }

const LEAN = 1.12;
/** Les deux courbes d'un arc brisé, de gauche à droite, en `steps` morceaux chacune. */
const curve = ({ half, spring, rise }: Opening, steps = 7): [number, number][] => {
  const left = Array.from({ length: steps + 1 }, (_, i): [number, number] => {
    const a = (i / steps) * LEAN;
    return [-half + (half * (1 - Math.cos(a))) / (1 - Math.cos(LEAN)), spring + (rise * Math.sin(a)) / Math.sin(LEAN)];
  });
  return [...left, ...left.slice(0, -1).reverse().map(([u, v]): [number, number] => [-u, v])];
};

/** Assemble des panneaux plats, chacun tourné vers `normal`. */
function sheet(scene: Scene, panels: readonly (readonly [Point, Point, Point, Point, Point])[]): Mesh {
  const positions: number[] = [], normals: number[] = [], indices: number[] = [];
  for (const [a, b, c, d, normal] of panels) {
    const k = positions.length / 3;
    positions.push(...a, ...b, ...c, ...d);
    for (let i = 0; i < 4; i++) normals.push(...normal);
    const [p, q] = [b.map((v, i) => v - a[i]!), c.map((v, i) => v - a[i]!)] as [number[], number[]];
    const facing = (p[1]! * q[2]! - p[2]! * q[1]!) * normal[0] + (p[2]! * q[0]! - p[0]! * q[2]!) * normal[1] + (p[0]! * q[1]! - p[1]! * q[0]!) * normal[2];
    // Les formes de Babylon tournent dans l'autre sens que leur normale.
    indices.push(...(facing > 0 ? [k, k + 2, k + 1, k, k + 3, k + 2] : [k, k + 1, k + 2, k, k + 2, k + 3]));
  }
  const mesh = new Mesh('sheet', scene), data = new VertexData();
  Object.assign(data, { positions, normals, indices });
  data.applyToMesh(mesh);
  return mesh;
}

/** Un pan de mur percé d'un arc brisé, et l'épaisseur du mur dans le trou. Vu de face, l'extérieur vers +z. */
function pierced(scene: Scene, width: number, base: number, top: number, hole: Opening, deep: number): Mesh {
  const { half, sill, spring } = hole, W = width / 2, edge = curve(hole), out: Point = [0, 0, 1];
  const flat = (u0: number, v0: number, u1: number, v1: number) => [[u0, v0, 0], [u1, v0, 0], [u1, v1, 0], [u0, v1, 0], out] as const;
  const panels: (readonly [Point, Point, Point, Point, Point])[] = [flat(-W, base, -half, top), flat(half, base, W, top)];
  if (sill > base) panels.push(flat(-half, base, half, sill), [[-half, sill, 0], [half, sill, 0], [half, sill, -deep], [-half, sill, -deep], [0, 1, 0]]);
  if (spring > sill) for (const s of [-1, 1] as const) panels.push([[s * half, sill, 0], [s * half, spring, 0], [s * half, spring, -deep], [s * half, sill, -deep], [-s, 0, 0]]);
  for (let i = 0; i + 1 < edge.length; i++) {
    const [[u0, v0], [u1, v1]] = [edge[i]!, edge[i + 1]!], long = Math.hypot(u1 - u0, v1 - v0);
    panels.push([[u0, v0, 0], [u1, v1, 0], [u1, top, 0], [u0, top, 0], out]);
    panels.push([[u0, v0, 0], [u1, v1, 0], [u1, v1, -deep], [u0, v0, -deep], [(v1 - v0) / long, -(u1 - u0) / long, 0]]);
  }
  return sheet(scene, panels);
}

/** Les claveaux d'un arc : une bande de pierre de taille, un peu en avant du mur. Rend aussi ses coordonnées dans la planche. */
function voussoirs(scene: Scene, hole: Opening, wide: number, out: number, steps?: number): Mesh {
  const inner = curve(hole, steps), outer = curve({ ...hole, half: hole.half + wide, rise: hole.rise + wide * 1.25 }, steps);
  const panels: (readonly [Point, Point, Point, Point, Point])[] = [], uvs: number[] = [];
  let along = 0;
  for (let i = 0; i + 1 < inner.length; i++) {
    const [a, b, c, d] = [inner[i]!, inner[i + 1]!, outer[i + 1]!, outer[i]!], long = Math.hypot(d[0] - c[0], d[1] - c[1]), away: Point = [-(c[1] - d[1]) / long, (c[0] - d[0]) / long, 0];
    panels.push([[...a, out], [...b, out], [...c, out], [...d, out], [0, 0, 1]], [[...a, 0], [...b, 0], [...b, out], [...a, out], [-away[0], -away[1], 0]], [[...d, 0], [...c, 0], [...c, out], [...d, out], away]);
    const [u0, u1] = [along / SHEET_METRES, (along + long) / SHEET_METRES];
    for (const [v0, v1] of [[0.05, 0.75], [0.78, 0.98], [0.78, 0.98]] as const) uvs.push(u0, bandV('stone', v0), u1, bandV('stone', v0), u1, bandV('stone', v1), u0, bandV('stone', v1));
    along += long;
  }
  const mesh = sheet(scene, panels);
  mesh.setVerticesData(VertexBuffer.UVKind, uvs);
  return mesh;
}

/** Le même, percé d'un cercle : le mur de la rosace. */
function holed(scene: Scene, width: number, top: number, y: number, radius: number, deep: number): Mesh {
  const W = width / 2, corners = [[-W, 0], [W, 0], [W, top], [-W, top]].map(([u, v]) => Math.atan2(v! - y, u!));
  const angles = [...Array.from({ length: 40 }, (_, i) => (i / 40) * 2 * Math.PI - Math.PI), ...corners].sort((a, b) => a - b);
  const rim = (a: number): [number, number] => [Math.cos(a) * radius, y + Math.sin(a) * radius];
  const border = (a: number): [number, number] => {
    const [c, s] = [Math.cos(a), Math.sin(a)], reach = Math.min(W / Math.abs(c), (s > 0 ? top - y : y) / Math.abs(s));
    return [c * reach, y + s * reach];
  };
  return sheet(scene, angles.flatMap((a, i): (readonly [Point, Point, Point, Point, Point])[] => {
    const b = angles[(i + 1) % angles.length]! + (i + 1 === angles.length ? 2 * Math.PI : 0), m = (a + b) / 2;
    const [p, q, r, s] = [rim(a), rim(b), border(b), border(a)];
    return [[[...p, 0], [...q, 0], [...r, 0], [...s, 0], [0, 0, 1]], [[...p, 0], [...q, 0], [...q, -deep], [...p, -deep], [-Math.cos(m), -Math.sin(m), 0]]];
  }));
}

const smooth = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** L'ombre que la lumière du jeu ne calcule pas : le haut se perd dans le noir, les pieds et les bas-côtés s'assombrissent. */
function age(mesh: Mesh): void {
  const at = mesh.getVerticesData(VertexBuffer.PositionKind)!, color = mesh.getVerticesData(VertexBuffer.ColorKind)!;
  for (let i = 0, k = 0; i < at.length; i += 3, k += 4) {
    const [x, y, z] = [Math.abs(at[i]!), at[i + 1]!, at[i + 2]!];
    const deep = x > AISLE + 0.05 || z < EAST - 0.05;
    const dim = (1 + 0.6 * smooth(2, 7, y)) * (1 - 0.6 * smooth(10, 18, y)) * (1 - 0.4 * Math.exp(-Math.max(0, y) / 0.4)) * (1 + 0.8 * smooth(-14, EAST, z));
    // L'épaisseur du mur prend la couleur du vitrail.
    const [r, g, b] = deep ? [3.4, 1.9, 0.8] : [1, 1, 1];
    color[k]! *= dim * r;
    color[k + 1]! *= dim * g;
    color[k + 2]! *= dim * b;
  }
  mesh.setVerticesData(VertexBuffer.ColorKind, color);
}

/** Dalles mouillées des rues, usées dans l'allée, sombres le long des murs et au pied des piles. */
function createFloor(scene: Scene, paving: PBRMaterial): Mesh {
  const [width, height] = [AISLE * 2, WEST - EAST], floor = CreateGround('nave-floor', { width, height, subdivisionsX: 22, subdivisionsY: 30 }, scene);
  const at = floor.getVerticesData(VertexBuffer.PositionKind)!, uv: number[] = [], color: number[] = [], middle = (WEST + EAST) / 2, rng = createRng(31);
  for (let i = 0; i < at.length; i += 3) {
    const [x, z] = [at[i]!, at[i + 2]! + middle];
    at[i + 1] = FLOOR_Y;
    at[i + 2] = z;
    uv.push(x / PAVING_METRES, z / PAVING_METRES);
    const pier = Math.min(...PIERS.map(p => Math.hypot(Math.abs(x) - COLUMN_X, z - p))), wall = Math.min(AISLE - Math.abs(x), z - EAST, WEST - z);
    const shade = (0.55 + 0.45 * smooth(0.7, 2, pier)) * (0.5 + 0.5 * smooth(0, 2.2, wall)) * (0.9 + rng.next() * 0.16) * (1 + 0.1 * smooth(5, 1, Math.abs(x)));
    color.push(shade * 0.86, shade * 0.83, shade * 0.82, 1);
  }
  floor.setVerticesData(VertexBuffer.PositionKind, at);
  floor.setVerticesData(VertexBuffer.UVKind, uv);
  floor.setVerticesData(VertexBuffer.ColorKind, color);
  floor.refreshBoundingInfo();
  floor.material = paving;
  return floor;
}

/** Vitrail d'ambre des bas-côtés, comme aux fenêtres de la ville : losanges sertis de plomb, quelques verres remplacés, une bordure rouge. */
function paintGlass(scene: Scene): DynamicTexture {
  const [width, height] = [320, 1024], step = 320 / 6, tall = 84, rng = createRng(909);
  const texture = new DynamicTexture('lancet', { width, height }, scene, true);
  const ctx = texture.getContext() as unknown as CanvasRenderingContext2D;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, width, height);
  const AMBER = [[236, 150, 52], [214, 122, 34], [244, 178, 84], [190, 98, 28], [226, 138, 44]], RARE = [[112, 120, 122], [140, 44, 22], [252, 214, 142], [70, 36, 16]];
  for (let row = -1; row * (tall / 2) < height + tall; row++) {
    for (let col = -1; col * step < width + step; col++) {
      const x = col * step + (row % 2 ? step / 2 : 0), y = row * (tall / 2);
      const [r, g, b] = (rng.next() < 0.12 ? RARE[Math.floor(rng.next() * RARE.length)] : AMBER[Math.floor(rng.next() * AMBER.length)])!;
      // La lueur vient de la ville, en contrebas : elle baisse vers la pointe.
      const light = (0.62 + rng.next() * 0.4) * (0.62 + 0.4 * Math.min(1, y / height + 0.25)), tilt = rng.next();
      const shine = ctx.createLinearGradient(x - step / 2, y - tall / 2, x + step / 2, y + tall / 2);
      const tone = (k: number) => `rgb(${r! * k},${g! * k},${b! * k})`;
      shine.addColorStop(0, tone(light * (0.75 + tilt * 0.4)));
      shine.addColorStop(1, tone(light * (1.15 - tilt * 0.4)));
      ctx.fillStyle = shine;
      ctx.beginPath();
      ctx.moveTo(x, y - tall / 2);
      ctx.lineTo(x + step / 2, y);
      ctx.lineTo(x, y + tall / 2);
      ctx.lineTo(x - step / 2, y);
      ctx.fill();
    }
  }
  ctx.strokeStyle = '#050302';
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (let i = -30; i < 40; i++) {
    ctx.moveTo((i + 0.5) * step, 0);
    ctx.lineTo((i + 0.5 + height / tall) * step, height);
    ctx.moveTo((i + 0.5) * step, 0);
    ctx.lineTo((i + 0.5 - height / tall) * step, height);
  }
  ctx.stroke();
  // La bordure : de petits verres rouges et miel, de chaque côté.
  for (const x of [0, width - 24]) for (let y = 0; y < height; y += 32) {
    const [r, g, b] = [[150, 44, 20], [214, 132, 44], [120, 34, 18]][Math.floor(rng.next() * 3)]!, k = 0.6 + rng.next() * 0.5;
    ctx.fillStyle = `rgb(${r! * k},${g! * k},${b! * k})`;
    ctx.fillRect(x, y, 24, 32);
    ctx.strokeRect(x, y, 24, 32);
  }
  // Barres de fer, et la suie des années.
  ctx.lineWidth = 10;
  ctx.beginPath();
  for (const y of [215, 445, 675, 905]) { ctx.moveTo(0, y); ctx.lineTo(width, y); }
  ctx.stroke();
  for (let i = 0; i < 40; i++) {
    const [x, y, r] = [rng.next() * width, rng.next() * height, 30 + rng.next() * 80], soot = ctx.createRadialGradient(x, y, 0, x, y, r);
    soot.addColorStop(0, 'rgba(0,0,0,0.32)');
    soot.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = soot;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  texture.update(true);
  return texture;
}

/** La matière des vitraux : la lueur du dehors, sans éclairage à calculer. */
export function createGlass(scene: Scene): StandardMaterial {
  const texture = paintGlass(scene);
  texture.level = 1.5;
  const material = new StandardMaterial('lancet', scene);
  material.disableLighting = true;
  material.emissiveTexture = texture;
  material.emissiveColor = Color3.Black();
  material.alphaMode = Constants.ALPHA_ADD;
  material.alpha = 0.999;
  material.fogEnabled = false;
  return material;
}

export interface Nave {
  /** Tout ce qui est bâti : murs, piles, charpente, sol. Trois dessins. */
  readonly stones: readonly Mesh[];
  /** Les vitraux, sans leur matière : voir `createGlass`. */
  readonly glass: Mesh;
  readonly floor: Mesh;
  /** Ce que chaque vitrail envoie dans la nef, voir `map/glow.ts`. */
  readonly panes: readonly Pane[];
}

/**
 * La cathédrale, bâtie avec les pierres de la ville : piles et arcs brisés, bas-côtés percés de vitraux d'ambre, charpente, mur de la rosace.
 * Tout est rassemblé par matière : ajouter un détail n'ajoute aucun dessin.
 */
export function createNave(scene: Scene, { wall, paving, trim }: Masonry): Nave {
  const b = new Builder(scene, 'nave'), rng = createRng(1163), R = (a: number, c: number) => a + (c - a) * rng.next();
  const small = (band: string, base: number[]) => ({ material: trim, band, base });
  const ashlar = small('stone', [0.8, 0.76, 0.71]), wood = small('beam', [0.8, 0.7, 0.6]), planks = small('plank', [0.8, 0.7, 0.62]), iron = small('iron', [0.6, 0.6, 0.64]);
  const ROCK = 0.86;
  /** Pose un pan de mur debout, tourné vers `turn`. */
  const stand = (mesh: Mesh, x: number, z: number, turn: number, tint: number) => {
    mesh.position.set(x, 0, z);
    mesh.rotation.y = turn;
    b.add(mesh, wall, tint, 4, turn);
  };

  /** Un fût ou une moulure ronde, sans ses faces cachées dessus et dessous. */
  const shaft = (x: number, y: number, z: number, bottom: number, top: number, height: number, material: PBRMaterial | typeof ashlar, tint: number, sides: number, turn = 0) => {
    const mesh = CreateCylinder('shaft', { height, diameterBottom: bottom, diameterTop: top, tessellation: sides, cap: Mesh.NO_CAP }, scene), cut = 'band' in material;
    if (cut) b.wrap(mesh, 'stone', height, Math.PI * Math.max(bottom, top));
    mesh.position.set(x, y + height / 2, z);
    mesh.rotation.y = turn;
    b.add(mesh, material, tint, 4, 0, cut);
  };
  /** L'arc de pierre de taille autour d'une ouverture, dans un mur tourné vers `turn`. */
  const crown = (hole: Opening, x: number, z: number, turn: number, wide: number, out: number, tint = 1, steps?: number) => {
    const mesh = voussoirs(scene, hole, wide, out, steps);
    mesh.position.set(x, 0, z);
    mesh.rotation.y = turn;
    b.add(mesh, ashlar, tint, 4, turn, true);
  };

  // --- Les piles et leurs quatre colonnettes ---
  for (const z of PIERS) for (const side of [-1, 1]) {
    const x = side * COLUMN_X, tone = R(0.9, 1.08), turn = Math.PI / 8;
    shaft(x, 0, z, 2.1, 2.0, 0.32, ashlar, tone * 0.9, 8, turn);
    shaft(x, 0.32, z, 1.72, 1.3, 0.34, ashlar, tone, 8, turn);
    shaft(x, 0.6, z, 1.14, 1.14, 7.7, wall, ROCK * tone, 8, turn);
    for (let k = 0; k < 4; k++) shaft(x + Math.sin((k * Math.PI) / 2) * 0.55, 0.62, z + Math.cos((k * Math.PI) / 2) * 0.55, 0.26, 0.26, 7.6, ashlar, tone * R(0.9, 1.05), 7);
    shaft(x, 4.3, z, 1.46, 1.46, 0.16, ashlar, tone, 8, turn);
    shaft(x, 8.15, z, 1.3, 1.95, 0.6, ashlar, tone, 8, turn);
    b.box(x, 8.75, z, 1.9, 0.3, 1.9, ashlar, tone * 1.05);
  }

  // --- Les grandes arcades, et le mur qu'elles portent ---
  const arcade: Opening = { half: 1.62, sill: 9.05, spring: 9.05, rise: 3.5 };
  const bays = PIERS.slice(1).map((z, i) => (z + PIERS[i]!) / 2);
  for (const side of [-1, 1]) {
    const face = side * (COLUMN_X - 0.62), turn = (-side * Math.PI) / 2;
    for (const z of bays) {
      stand(pierced(scene, 5, 9.05, 17.5, arcade, 1.24), face, z, turn, ROCK * R(0.92, 1.06));
      crown(arcade, face, z, turn, 0.42, 0.1);
    }
    b.box(face - side * 0.08, 13.4, (WEST + EAST) / 2, 0.34, 0.28, WEST - EAST, ashlar, 0.95);
    // Des colonnettes montent des chapiteaux jusqu'à la charpente.
    for (const z of PIERS) { shaft(face - side * 0.08, 9, z, 0.3, 0.3, 4.9, ashlar, 0.95, 7); shaft(face - side * 0.12, 13.7, z, 0.3, 0.7, 0.5, ashlar, 1, 7); }
  }

  // --- Les bas-côtés : un vitrail par travée, entre deux contreforts ---
  const bay: Opening = { half: 1.02, sill: 2.9, spring: 7.9, rise: 2 }, glass: Mesh[] = [], glows: Pane[] = [];
  const PANE = { width: 2.3, height: 7.2 };
  /** Un vitrail dans son mur, avec son appui, ses moulures et son meneau. */
  const lancet = (x: number, z: number, turn: number, width: number, top: number, tone: number) => {
    stand(pierced(scene, width, 0, top, bay, 0.5), x, z, turn, ROCK * tone);
    const [s, c] = [Math.sin(turn), Math.cos(turn)], at = (u: number, w: number): [number, number] => [x + u * c + w * s, z - u * s + w * c];
    const [[x0, z0], [x1, z1]] = [at(-bay.half - 0.1, 0.02), at(bay.half + 0.1, 0.02)];
    crown(bay, x, z, turn, 0.26, 0.1);
    for (const [px, pz] of [[x0, z0], [x1, z1]] as const) shaft(px, bay.sill, pz, 0.26, 0.26, bay.spring - bay.sill, ashlar, 1, 7);
    const [sx, sz] = at(0, 0.06), [mx, mz] = at(0, -0.36), [gx, gz] = at(0, -0.44);
    b.box(sx, bay.sill - 0.22, sz, 2.7, 0.22, 0.34, ashlar, 1.05, turn);
    b.box(mx, bay.sill, mz, 0.13, bay.spring + bay.rise - bay.sill, 0.16, ashlar, 0.7, turn);
    const pane = CreatePlane('lancet', { ...PANE, sideOrientation: Mesh.DOUBLESIDE }, scene);
    pane.position.set(gx, bay.sill - 0.05 + PANE.height / 2, gz);
    pane.rotation.y = turn;
    // Un vitrail sur deux est retourné : le même dessin ne se répète pas d'une baie à l'autre.
    if (glass.length % 2) pane.scaling.x = -1;
    glass.push(pane);
    glows.push({ x, y: 5.4, z, nx: s, nz: c, area: 2.4 });
  };
  for (const side of [-1, 1]) {
    const turn = (-side * Math.PI) / 2;
    for (const z of bays) lancet(side * AISLE, z, turn, 5, 13.5, R(0.88, 1.04));
    b.box(side * (AISLE + 0.25), 0, 14, 0.5, 13.5, 4, wall, ROCK * 0.9);
    b.box(side * (AISLE + 0.25), 0, -18.9, 0.5, 13.5, 1.8, wall, ROCK * 0.9);
    for (const z of PIERS) { b.box(side * (AISLE - 0.2), 0, z, 0.5, 11, 1.05, wall, ROCK * R(0.92, 1.1)); b.box(side * (AISLE - 0.26), 5.2, z, 0.62, 0.22, 1.2, ashlar, 1); }
    b.box(side * (AISLE - 0.12), 0, (WEST + EAST) / 2, 0.34, 0.55, WEST - EAST, ashlar, 0.8);
  }

  // --- Le mur de la rosace, et un vitrail au bout de chaque bas-côté ---
  stand(holed(scene, 15.2, 24, ROSE.y, ROSE.radius, 0.45), 0, EAST, 0, ROCK * 0.95);
  for (const side of [-1, 1]) lancet(side * 10.1, EAST, 0, 5, 13.5, 0.95);
  const ring = (radius: number, y: number, z: number, count = 32): number[][] => Array.from({ length: count + 1 }, (_, i) => [Math.sin((i / count) * 2 * Math.PI) * radius, y + Math.cos((i / count) * 2 * Math.PI) * radius, z]);
  for (const [radius, thick] of [[ROSE.radius + 0.06, 0.2], [ROSE.radius + 0.5, 0.15]] as const) b.tube(ring(radius, ROSE.y, EAST + 0.06), thick, ashlar, 1, 5);
  // Les nervures de pierre qui tiennent le verre.
  for (const [radius, thick] of [[0.98, 0.1], [4.62, 0.1]] as const) b.tube(ring(radius, ROSE.y, EAST - 0.26, 24), thick, ashlar, 0.75, 4);
  for (let i = 0; i < 12; i++) { const a = ((i + 0.5) * Math.PI) / 6; b.tube([[Math.sin(a) * 1, ROSE.y + Math.cos(a) * 1, EAST - 0.26], [Math.sin(a) * 4.6, ROSE.y + Math.cos(a) * 4.6, EAST - 0.26]], 0.085, ashlar, 0.75, 4); }
  // Une galerie d'arcs aveugles sous la rosace, et deux marches.
  for (let i = 0; i < 9; i++) { const u = (i - 4) * 1.34; crown({ half: 0.5, sill: 0, spring: 1.95, rise: 0.8 }, u, EAST, 0, 0.16, 0.1, 0.95, 3); if (i < 8) shaft(u + 0.67, 0.36, EAST + 0.12, 0.2, 0.2, 1.6, ashlar, 0.95, 6); }
  b.box(0, 3, EAST + 0.1, 15, 0.2, 0.36, ashlar, 0.95);
  b.box(0, 0, -17.2, 12.4, 0.18, 4.8, ashlar, 0.85);
  b.box(0, 0.18, -17.9, 11.2, 0.18, 3.4, ashlar, 0.9);

  // --- Le mur des portes, qu'on voit derrière les héros ---
  const porch: Opening = { half: 2.5, sill: 0, spring: 4.6, rise: 2.9 };
  stand(pierced(scene, 15.2, 0, 17.5, porch, 0.7), 0, WEST, Math.PI, ROCK * 0.9);
  for (const side of [-1, 1]) lancet(side * 10.1, WEST, Math.PI, 5, 13.5, 0.95);
  crown(porch, 0, WEST, Math.PI, 0.6, 0.14);
  for (const s of [-1, 1]) shaft(s * (porch.half + 0.3), 0, WEST - 0.06, 0.5, 0.5, porch.spring, ashlar, 1, 7);
  for (const s of [-1, 1]) {
    b.box(s * 1.26, 0, WEST + 0.6, 2.46, 7.6, 0.14, planks, 0.8);
    for (const y of [0.9, 2.7, 4.5]) b.box(s * 1.3, y, WEST + 0.5, 2.2, 0.16, 0.05, iron, 1);
  }

  // --- La charpente, en chêne comme celle des maisons ---
  for (const z of PIERS) {
    const oak = R(0.8, 1.1), reach = COLUMN_X - 0.7;
    b.box(0, 14.2, z, reach * 2, 0.5, 0.42, wood, oak);
    b.box(0, 14.7, z, 0.34, 5.2, 0.32, wood, oak);
    const beam = (x0: number, y0: number, x1: number, y1: number, thick: number) => {
      const long = Math.hypot(x1 - x0, y1 - y0);
      b.box((x0 + x1) / 2, (y0 + y1) / 2 - long / 2, z, thick, long, 0.3, wood, oak * 0.95, 0, -Math.atan2(x1 - x0, y1 - y0));
    };
    for (const s of [-1, 1]) { beam(s * reach, 14.5, 0, 20, 0.36); beam(s * reach, 11.9, s * 4.1, 14.3, 0.3); beam(s * 0.1, 16, s * 3.3, 17.2, 0.24); }
  }
  for (const [x, y] of [[-6.4, 15.1], [-3.4, 17.6], [0, 20.1], [3.4, 17.6], [6.4, 15.1]] as const) b.box(x, y, (WEST + EAST) / 2, 0.28, 0.3, WEST - EAST, wood, 0.7);

  const stones = b.build() as Mesh[];
  for (const mesh of stones) age(mesh);
  const floor = createFloor(scene, paving);

  const panes = Mesh.MergeMeshes(glass, true, true)!;
  panes.name = 'lancet';
  for (const mesh of [...stones, floor, panes]) {
    mesh.doNotSyncBoundingInfo = true;
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.isPickable = false;
    mesh.freezeWorldMatrix();
  }
  return { stones: [...stones, floor], glass: panes, floor, panes: glows };
}
