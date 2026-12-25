import { DOOR, EAVE, HEARTH, RIDGE, ROOM, roofAt, WALL, WINDOW } from './layout';
import { bone, NORTH_CHUNKS } from './pieces';
import { clamp, cross, lerp, type P2, type P3, scale, Shape, smooth, sub, unit, wobble } from './shape';

/** Côté, en unités, des images de la ville : pierre, enduit, ardoise. */
const TOWN = 4;
/** Le mur, partagé entre les deux matières de la ville : la pierre en bas et sur l'âtre, l'enduit entre les colombages. */
export function masonry(wall: Shape): { stone: Shape; lime: Shape } {
  return {
    stone: wall.part(low => low <= STONE, (u, v) => [(u * 5) / TOWN, (v * WALL.ledge) / (STONE - 0.012) / TOWN]),
    lime: wall.part(low => low > STONE, (u, v) => [(u * 5) / TOWN, ((v - STONE - 0.012) * 5 + WALL.ledge) / TOWN]),
  };
}

export type WallSide = 'north' | 'south' | 'east' | 'west';

/** Place d'un point du mur : `s` vers la droite vu de l'intérieur, `y` en hauteur, `d` vers l'extérieur. */
type Place = (s: number, y: number, d: number) => P3;
export const PLACE: Record<WallSide, Place> = {
  north: (s, y, d) => [s, y, -(ROOM.z + d)],
  south: (s, y, d) => [-s, y, ROOM.z + d],
  east: (s, y, d) => [ROOM.x + d, y, s],
  west: (s, y, d) => [-(ROOM.x + d), y, -s],
};

/** L'image du mur : la pierre dans le quart du bas, qui se répète à elle seule, le torchis au-dessus. Au-delà, elle repart en miroir. */
const STONE = 0.25, muralV = (y: number) => (y <= WALL.ledge ? (y / WALL.ledge) * (STONE - 0.012) : (y < 4.9 ? y : 9.8 - y) / 5 + STONE - WALL.ledge / 5 + 0.012);
const thick = (y: number) => (y <= WALL.ledge ? WALL.base : WALL.upper);
const inset = (y: number) => (y <= WALL.ledge ? 0 : 0.07);

interface Opening {
  from: number;
  to: number;
  bottom: number;
  top: number;
}

interface Plan {
  side: WallSide;
  /** Lignes verticales de la trame. Elles tombent juste sur les ouvertures. */
  columns: number[];
  /** Lignes horizontales, jusqu'au toit. */
  rows: number[];
  /** Un pignon suit la pente. */
  gable: boolean;
  openings: Opening[];
  bone(s: number, y: number): number;
}

/** Lignes régulières entre des lignes imposées. */
function lines(fixed: number[], step: number): number[] {
  const out: number[] = [];
  const sorted = [...fixed].sort((a, b) => a - b);
  for (let i = 0; i + 1 < sorted.length; i++) {
    const a = sorted[i]!, b = sorted[i + 1]!, n = Math.max(1, Math.round((b - a) / step));
    for (let k = 0; k < n; k++) out.push(a + ((b - a) * k) / n);
  }
  out.push(sorted.at(-1)!);
  return out;
}

/** Bâtit un mur épais, percé, et prédécoupé selon les morceaux qui tomberont. */
function raise(shape: Shape, { side, columns, rows, gable, openings, bone: boneAt }: Plan): void {
  const place = PLACE[side], nu = columns.length - 1, nv = rows.length - 1;
  const edge = (s: number) => openings.some(o => Math.abs(s - o.from) < 1e-3 || Math.abs(s - o.to) < 1e-3);
  const level = (y: number) => openings.some(o => Math.abs(y - o.bottom) < 1e-3 || Math.abs(y - o.top) < 1e-3);
  /** Position dans le plan du mur, un peu déplacée : une cassure ne suit jamais une grille. */
  const flat = (i: number, j: number): P2 => {
    let s = columns[i]!, y = rows[j]!;
    const border = i === 0 || i === nu;
    if (y > 0.01 && y < EAVE - 0.01 && Math.abs(y - WALL.ledge) > 0.1 && !level(y)) y += wobble(s * 2.1, y * 2.1, 4) * 0.11;
    if (!border && !edge(s)) s += wobble(s * 2.3, y * 2.3, 9) * 0.13;
    if (gable && border) s = Math.sign(s) * (ROOM.z + thick(rows[j]!));
    if (gable && y > EAVE) y = EAVE + ((y - EAVE) / (RIDGE - EAVE)) * (roofAt(s) - EAVE);
    return [s, y];
  };
  const spot = (i: number, j: number, outer: boolean): P3 => {
    const [s, y] = flat(clamp(i, 0, nu), clamp(j, 0, nv)), row = rows[clamp(j, 0, nv)]!;
    const stone = row <= WALL.ledge ? 0.05 : 0.03, rough = wobble(s * 1.5, y * 1.5, outer ? 2 : 7) * stone + wobble(s * 3.7, y * 3.7, outer ? 3 : 8) * stone * 0.5;
    return outer ? place(s, y, thick(row) + rough) : place(s, y, inset(row) - rough * 0.8);
  };
  const exists = (i: number, j: number) => {
    if (i < 0 || j < 0 || i >= nu || j >= nv) return false;
    const s = (columns[i]! + columns[i + 1]!) / 2, y = (rows[j]! + rows[j + 1]!) / 2;
    return !openings.some(o => s > o.from && s < o.to && y > o.bottom && y < o.top);
  };
  const owner = (i: number, j: number) => boneAt((columns[i]! + columns[i + 1]!) / 2, (rows[j]! + rows[j + 1]!) / 2);
  const points = new Map<string, number>();
  const point = (i: number, j: number, outer: boolean, who: number) => {
    const key = `${i},${j},${outer},${who}`, known = points.get(key);
    if (known !== undefined) return known;
    const p = spot(i, j, outer), across = sub(spot(i + 1, j, outer), spot(i - 1, j, outer)), up = sub(spot(i, j + 1, outer), spot(i, j - 1, outer));
    const n = unit(outer ? cross(up, across) : cross(across, up)), [s, y] = flat(i, j);
    const id = shape.point(p, n, s / 5 + (outer ? 0.37 : 0), muralV(y), { tint: outer ? weathered(s, y) : lived(side, s, y), bone: who });
    points.set(key, id);
    return id;
  };
  // Vu de l'intérieur, `s` va vers la droite : la face intérieure tourne dans un sens, l'extérieure dans l'autre.
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    if (!exists(i, j)) continue;
    const who = owner(i, j);
    const ring = (outer: boolean) => [point(i, j, outer, who), point(i + 1, j, outer, who), point(i + 1, j + 1, outer, who), point(i, j + 1, outer, who)] as const;
    const [a, b, c, d] = ring(false), [e, f, g, h] = ring(true);
    shape.quad(a, b, c, d);
    shape.quad(f, e, h, g);
    // Tranches : tableaux des ouvertures, bords du mur, et cassures, invisibles tant que rien n'a bougé.
    const rim = (x0: number, y0: number, x1: number, y1: number, neighbour: readonly [number, number]) => {
      const broken = exists(...neighbour);
      if (broken && owner(...neighbour) === who) return;
      if (y1 === y0 && y0 === 0) return;
      const [s0, h0] = flat(x0, y0), [s1, h1] = flat(x1, y1), base = (h: number) => (broken ? 0.02 + (h % 0.9) / 5 : muralV(h));
      shape.facet(spot(x0, y0, false), spot(x0, y0, true), spot(x1, y1, true), spot(x1, y1, false), [[s0 / 5, base(h0)], [s0 / 5 + 0.1, base(h0)], [s1 / 5 + 0.1, base(h1)], [s1 / 5, base(h1)]], { tint: broken ? [0.78, 0.66, 0.52] : [0.72, 0.68, 0.62], bone: who });
    };
    rim(i, j, i + 1, j, [i, j - 1]);
    rim(i + 1, j + 1, i, j + 1, [i, j + 1]);
    rim(i, j + 1, i, j, [i - 1, j]);
    rim(i + 1, j, i + 1, j + 1, [i + 1, j]);
  }
}

/** Dedans : l'ombre se niche dans les coins et au pied des murs, la suie au-dessus du feu. */
function lived(side: WallSide, s: number, y: number): P3 {
  const reach = side === 'north' || side === 'south' ? ROOM.x : ROOM.z;
  const corner = 1 - 0.42 * Math.exp(-Math.max(0, reach - Math.abs(s)) / 0.45), foot = 1 - 0.45 * Math.exp(-y / 0.3), eave = 1 - 0.3 * Math.exp(-Math.abs(y - EAVE) / 0.3);
  const soot = side === 'east' ? 0.55 * Math.exp(-(((s - HEARTH.z) / 1.7) ** 2)) * smooth(1, 2.6, y) : 0;
  const ledge = 1 - 0.45 * Math.exp(-(((y - WALL.ledge - 0.03) / 0.05) ** 2)), smoke = 0.24 * smooth(3, 7, y), tone = (0.95 + wobble(s * 0.7, y * 0.7, 1) * 0.1) * corner * foot * eave * ledge * (1 - soot) * (1 - smoke);
  return [tone, tone * (0.985 - soot * 0.04), tone * (0.96 - soot * 0.06)];
}

/** Dehors : la pluie salit sous le toit, la mousse monte du sol. */
function weathered(s: number, y: number): P3 {
  const moss = Math.exp(-y / 0.5) * clamp(0.65 + wobble(s * 1.2, y, 5) * 0.7), eave = 1 - 0.42 * Math.exp(-Math.abs(y - EAVE) / 0.4), tone = (0.96 + wobble(s * 0.6, y * 0.8, 6) * 0.12) * eave * (1 - 0.3 * Math.exp(-y / 0.18));
  return [tone * (1 - moss * 0.34), tone * (1 - moss * 0.16), tone * (1 - moss * 0.46)];
}

/** Ce qui reste debout du mur nord, une fois le toit parti. */
export function stump(x: number): number {
  if (x < -3.5) return lerp(3.3, 2.75, clamp((x + 4.7) / 1.2));
  if (x < -1.9) return lerp(2.6, 0.42, ((x + 3.5) / 1.6) ** 0.8);
  if (x < 1.65) return -1;
  if (x < DOOR.x - DOOR.half + 0.02) return 1.35;
  return x < 3.5 ? 2.98 : 9;
}

/** Morceau auquel appartient un point du mur nord. */
export function northBone(x: number, y: number): number {
  if (y < stump(x)) return 0;
  let best = 0, near = Infinity;
  NORTH_CHUNKS.forEach(([cx, cy], i) => {
    const d = Math.hypot(x - cx + wobble(x * 2, y * 2, 3) * 0.3, (y - cy) * 1.15);
    if (d < near) [best, near] = [i, d];
  });
  return bone(`north${best}`);
}

const ROWS = lines([0, WALL.ledge, WALL.ledge + 0.05, EAVE], 0.42);
/** Le haut des pignons part avec le toit. */
export const gableHigh = { east: 5.9, west: 5.0 } as const;
const gableBone = (name: string, high: number) => (s: number, y: number) => (y > high + wobble(s * 1.6, 2, 6) * 0.7 - Math.abs(s) * 0.2 ? bone(name) : 0);

export function buildWall(side: WallSide): Shape {
  const shape = new Shape(11);
  if (side === 'north') {
    const window: Opening = { from: WINDOW.x - WINDOW.half, to: WINDOW.x + WINDOW.half, bottom: WINDOW.bottom, top: WINDOW.top };
    const door: Opening = { from: DOOR.x - DOOR.half, to: DOOR.x + DOOR.half, bottom: -1, top: DOOR.top };
    raise(shape, {
      side, gable: false, openings: [window, door], bone: northBone,
      columns: lines([-ROOM.x - 0.04, window.from, window.to, door.from, door.to, ROOM.x + 0.04], 0.4),
      rows: lines([0, WALL.ledge, WALL.ledge + 0.05, window.bottom, window.top, door.top, EAVE], 0.42),
    });
    rubble(shape);
  } else if (side === 'south') raise(shape, { side, gable: false, openings: [], bone: () => 0, columns: lines([-ROOM.x - 0.04, ROOM.x + 0.04], 0.6), rows: ROWS });
  else {
    const name = side === 'east' ? 'gableEast' : 'gableWest', end = ROOM.z + WALL.base;
    raise(shape, { side, gable: true, openings: [], bone: gableBone(name, gableHigh[side]), columns: lines([-end, -2.2, 0, 2.2, end], 0.55), rows: [...ROWS, ...lines([EAVE, RIDGE], 0.62).slice(1)] });
    if (side === 'east') hearth(shape);
  }
  return shape;
}

/** Une pierre mal taillée : une boîte aux coins déplacés. */
export function rock(shape: Shape, [x, y, z]: P3, size: P3, turn: number, tint: P3 | number, who = 0, tilt = 0, rough = 0.24): void {
  const c = Math.cos(turn), s = Math.sin(turn), q = Math.cos(tilt), r = Math.sin(tilt);
  const corner = (i: number, j: number, k: number): P3 => {
    const f = 1 + wobble(i * 3 + x * 9, j * 3 + y * 9, k * 3 + z * 9) * rough;
    const lx = i * size[0] * 0.5 * f, ly = j * size[1] * 0.5 * f, lz = k * size[2] * 0.5 * f, tx = lx * q - ly * r, ty = lx * r + ly * q;
    return [x + tx * c + lz * s, y + ty, z - tx * s + lz * c];
  };
  const u = shape.random(), v = shape.random(0.01, 0.06), look = { tint, bone: who };
  const face = (wide: number, high: number): [P2, P2, P2, P2] => { const w = wide / 5, h = Math.min(0.18, high / 5); return [[u, v], [u + w, v], [u + w, v + h], [u, v + h]]; };
  const a = corner(-1, -1, 1), b = corner(1, -1, 1), d = corner(1, 1, 1), e = corner(-1, 1, 1), f = corner(-1, -1, -1), g = corner(1, -1, -1), i = corner(1, 1, -1), j = corner(-1, 1, -1);
  shape.facet(a, b, d, e, face(size[0], size[1]), look);
  shape.facet(g, f, j, i, face(size[0], size[1]), look);
  shape.facet(e, d, i, j, face(size[0], size[2]), look);
  shape.facet(b, g, i, d, face(size[2], size[1]), look);
  shape.facet(f, a, e, j, face(size[2], size[1]), look);
}

/** Éboulis du mur nord, sur les côtés du passage. Ils sortent du sol sous la poussière. */
function rubble(shape: Shape): void {
  const who = bone('rubble');
  for (let i = 0; i < 52; i++) {
    const left = i % 5 < 3, spread = shape.random() ** 1.5;
    const x = left ? -1.75 - spread * 1.9 : 1.55 + spread * 1.05, z = -3.95 + shape.random(-1, 1) * (0.5 + 1.25 * shape.random());
    if (!left && z > -3.4 && x > 2) continue;
    const pile = Math.max(0, 0.5 - spread * 0.5) * Math.max(0, 1 - Math.abs(z + 3.95) / 1.5), size = shape.random(0.12, 0.42) * (0.7 + pile);
    rock(shape, [x, shape.random(0.02, 0.1) + pile * shape.random(0, 1.1), z], [size * 1.25, size * 0.75, size], shape.random(0, 3.1), shape.random(0.6, 0.95), who, shape.random(-0.5, 0.5));
  }
  // Quelques pierres basses dans le passage : on les enjambe.
  for (let i = 0; i < 20; i++) {
    const size = shape.random(0.08, 0.2);
    rock(shape, [shape.random(-1.8, 1.7), 0.03, -4.0 + shape.random(-0.8, 0.9)], [size * 1.3, size * 0.8, size], shape.random(0, 3.1), shape.random(0.55, 0.9), who, shape.random(-0.3, 0.3));
  }
}

/** L'âtre : deux jambages, la hotte qui se resserre, et la souche au-dessus du toit. Le linteau est une poutre. */
function hearth(shape: Shape): void {
  const { x, z, half } = HEARTH, back = ROOM.x + 0.1, soot: P3 = [0.3, 0.27, 0.25];
  /** Trois faces de maçonnerie, par bandes d'une hauteur d'image. `at` donne demi-largeur et avancée. */
  const stack = (y0: number, y1: number, rear: number, at: (y: number) => { half: number; front: number; mid: number }, tint: (y: number) => number) => {
    const bands = Math.ceil((y1 - y0) / WALL.ledge);
    for (let b = 0; b < bands; b++) {
      const low = y0 + b * WALL.ledge, high = Math.min(y1, low + WALL.ledge), rows = Math.max(1, Math.round((high - low) / 0.4)), top = (STONE - 0.004) * ((high - low) / WALL.ledge);
      const bump = (y: number, s: number, k: number) => wobble(s * 2.4, y * 2.4, k) * 0.035 + wobble(s * 5, y * 5, k) * 0.018;
      const look = (_: number, v: number) => ({ tint: tint(low + (high - low) * v) });
      const wide = at(low).half * 2, deep = rear - at(low).front;
      shape.patch(Math.max(2, Math.round(wide / 0.45)), rows, (u, v) => { const y = lerp(low, high, v), p = at(y), s = p.mid + (1 - u * 2) * -p.half; return [p.front - bump(y, s, 1), y, s]; }, (u, v) => [0.13 * b + (u * wide) / 5, v * top], look);
      for (const k of [-1, 1]) shape.patch(1, rows, (u, v) => { const y = lerp(low, high, v), p = at(y), near = [p.front - bump(y, p.mid + k * p.half, 1), y, p.mid + k * p.half] as const, far = [rear, y, p.mid + k * p.half] as const; return (k > 0) === (u < 0.5) ? [...near] : [...far]; }, (u, v) => [0.41 + 0.13 * b + (u * deep) / 5, v * top], look);
    }
  };
  for (const s of [-1, 1]) stack(0, 1.46, back, () => ({ half: 0.2, front: x, mid: z + s * (half - 0.2) }), y => 0.6 + 0.3 * smooth(0, 0.5, y));
  stack(1.58, 4.7, back, y => { const t = smooth(1.76, 4.7, y); return { half: lerp(half, 0.62, t), front: lerp(x, 4.14, t), mid: z }; }, y => lerp(0.48, 0.8, smooth(1.7, 4, y)));
  stack(4.6, 9.0, 5.26, () => ({ half: 0.56, front: 4.14, mid: z }), y => 0.8 + wobble(y, 2, 2) * 0.12);
  // Dehors, la souche descend le long du pignon.
  for (let b = 0; b < 8; b++) { const y0 = b * WALL.ledge, y1 = Math.min(9, y0 + WALL.ledge); shape.patch(3, 3, (u, v) => { const y = lerp(y0, y1, v), s = z + (0.62 - u * 1.24) * (b < 3 ? 1.25 : 1); return [5.36 + (b < 3 ? 0.2 : 0) + wobble(s * 3, y * 3, 6) * 0.04, y, s]; }, (u, v) => [0.2 * b + u / 4, v * (STONE - 0.004) * ((y1 - y0) / WALL.ledge)], (_, v) => ({ tint: 0.85 * (b ? 1 : 0.7 + 0.3 * v) })); for (const k of [-1, 1]) shape.patch(1, 1, (u, v) => { const y = v ? y1 : y0, out = 5.36 + (b < 3 ? 0.2 : 0), near: P3 = [4.9, y, z + k * 0.62 * (b < 3 ? 1.25 : 1)], far: P3 = [out, near[1], near[2]]; return (k > 0) === (u < 0.5) ? near : far; }, (u, v) => [0.2 * b + u * 0.12, v * (STONE - 0.004)], { tint: 0.75 }); }
  rock(shape, [4.72, 9.05, z], [1.32, 0.17, 1.36], 0, 0.9, 0, 0, 0.05);
  // Sole et contrecœur, noirs de suie.
  shape.facet([x - 0.35, 0.09, z + half - 0.3], [back, 0.09, z + half - 0.3], [back, 0.09, z - half + 0.3], [x - 0.35, 0.09, z - half + 0.3], [[0, 0.02], [0.25, 0.02], [0.25, 0.22], [0, 0.22]], { tint: soot });
  rock(shape, [x - 0.12, 0.04, z], [0.5, 0.14, half * 2 - 0.5], 0, 0.7, 0, 0, 0.06);
  shape.facet([back - 0.12, 0, z - half + 0.3], [back - 0.12, 0, z + half - 0.3], [back - 0.12, 1.5, z + half - 0.3], [back - 0.12, 1.5, z - half + 0.3], [[0.3, 0.0], [0.65, 0.0], [0.65, 0.24], [0.3, 0.24]], { tint: scale(soot, 0.6) });
}
