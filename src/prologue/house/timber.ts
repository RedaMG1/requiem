import { DOOR, EAVE, HEARTH, RIDGE, ROOM, roofAt, TIES, WALL, WINDOW } from './layout';
import { bone } from './pieces';
import { gableHigh, northBone, PLACE, type WallSide } from './walls';
import { type P3, Shape, wobble } from './shape';

/** Colombages : ils traversent le torchis et se voient des deux côtés. */
export function buildFrame(side: WallSide): Shape {
  const shape = new Shape(31 + side.length + side.charCodeAt(0)), place = PLACE[side], mid = (WALL.upper + 0.07) / 2, deep = WALL.upper + 0.06;
  const wood = 0.92;
  const strut = (s0: number, y0: number, s1: number, y1: number, wide: number, who: number, depth = deep) => shape.beam(place(s0, y0, mid), place(s1, y1, mid), depth, wide, { up: place(-(y1 - y0), s1 - s0, 0).map((v, i) => v - place(0, 0, 0)[i]!) as unknown as P3, rough: 0.022, parts: Math.hypot(s1 - s0, y1 - y0) > 2.6 ? 2 : 1, tint: wood * shape.random(0.85, 1.05), bone: who });
  const low = WALL.ledge + 0.12, high = EAVE - 0.1;
  if (side === 'north' || side === 'south') {
    // Sablière basse et sablière haute, en morceaux là où le mur casse.
    const cuts = side === 'north' ? [-4.72, -3.3, -1.75, 0.55, 1.95, 4.72] : [-4.72, 0, 4.72];
    for (let i = 0; i + 1 < cuts.length; i++) {
      const a = cuts[i]!, b = cuts[i + 1]!, x = (a + b) / 2;
      strut(a, high, b, high, 0.24, side === 'north' ? northBone(x, high) : 0, deep + 0.06);
      if (side === 'south') strut(a, low, b, low, 0.2, 0);
      else if (i < 4) strut(a, low, Math.min(b, DOOR.x - DOOR.half - 0.1), low, 0.2, northBone(Math.min(x, 1.7), low + 0.1));
    }
    if (side === 'north') strut(DOOR.x + DOOR.half + 0.1, low, 4.72, low, 0.2, 0);
    const posts = side === 'north' ? [-4.6, -3.25, WINDOW.x - WINDOW.half - 0.12, WINDOW.x + WINDOW.half + 0.12, 0.95, 4.6] : [-4.6, -3.05, -1.55, 0, 1.55, 3.05, 4.6];
    for (const s of posts) {
      const at = side === 'north' ? northBone(s, 2.4) : 0;
      strut(s, low, s + wobble(s, 1, 1) * 0.05, high, 0.21, at);
    }
    const braces: [number, number, number, number][] = side === 'north' ? [[-4.45, low, -3.4, high], [1.75, high, 1.1, low]] : [[-4.45, high, -3.2, low], [4.45, high, 3.2, low], [-1.45, low, -0.1, high], [1.45, low, 0.1, high]];
    for (const [a, b, c, d] of braces) strut(a, b, c, d, 0.17, side === 'north' ? northBone((a + c) / 2, 2.4) : 0, deep - 0.05);
    if (side === 'north') openings(shape);
  } else {
    for (const s of [-ROOM.z - 0.1, -1.7, 1.75, ROOM.z + 0.1]) strut(s, low, s, high, 0.22, 0);
    strut(-4, high, 4, high, 0.24, 0, deep + 0.05);
    strut(-4, low, 4, low, 0.2, 0);
    if (side === 'west') { strut(-1.6, low, -3.4, high, 0.17, 0, deep - 0.05); strut(1.6, low, 3.4, high, 0.17, 0, deep - 0.05); strut(0, low, 0, high, 0.19, 0); }
    else {
      strut(-1.85, low, -3.45, high, 0.17, 0, deep - 0.05);
      // Le linteau de l'âtre : une poutre noircie.
      shape.beam([HEARTH.x + 0.06, 1.61, HEARTH.z - HEARTH.half - 0.14], [HEARTH.x + 0.06, 1.61, HEARTH.z + HEARTH.half + 0.14], 0.34, 0.32, { rough: 0.035, parts: 4, tint: 0.6 });
    }
    // Dans le pignon : un poinçon, un entrait, deux arbalétriers.
    const flying = bone(side === 'east' ? 'gableEast' : 'gableWest'), top = gableHigh[side];
    strut(0, high, 0, top - 0.1, 0.2, 0);
    strut(0, top - 0.1, 0, RIDGE - 0.15, 0.2, flying);
    const half = (y: number) => (RIDGE - y) / 0.95;
    strut(-half(5.05) + 0.1, 5.05, half(5.05) - 0.1, 5.05, 0.18, 0);
    for (const s of [-1, 1]) {
      strut(s * 3.9, EAVE + 0.12, s * half(top) * 1.02, top - 0.12, 0.2, 0);
      strut(s * half(top) * 1.02, top - 0.12, s * 0.15, roofAt(0.15) - 0.12, 0.2, flying);
      strut(s * 1.9, high, s * 1.5, 5.0, 0.16, 0);
    }
  }
  return shape;
}

/** Fenêtre et ses volets, porte et son cadre. Les volets s'ouvrent vers la pièce, une main peut les tirer. */
function openings(shape: Shape): void {
  const z = -(ROOM.z + 0.2), { x, half, bottom, top } = WINDOW, frame = 0.82;
  const sill = northBone(x, bottom - 0.2), lintel = northBone(x, top + 0.15), left = northBone(x - half, 2), right = northBone(x + half, 2);
  shape.beam([x - half - 0.12, bottom, z], [x + half + 0.12, bottom, z], 0.6, 0.12, { tint: frame, bone: sill });
  shape.beam([x - half - 0.12, top, z], [x + half + 0.12, top, z], 0.5, 0.14, { tint: frame, bone: lintel });
  shape.beam([x - half, bottom, z], [x - half, top, z], 0.14, 0.48, { tint: frame, bone: left });
  shape.beam([x + half, bottom, z], [x + half, top, z], 0.14, 0.48, { tint: frame, bone: right });
  shape.beam([x, bottom, z - 0.1], [x, top, z - 0.1], 0.07, 0.07, { tint: frame, bone: lintel, parts: 1 });
  shape.beam([x - half, 2.05, z - 0.1], [x + half, 2.05, z - 0.1], 0.06, 0.06, { tint: frame, bone: lintel, parts: 1 });
  // Chaque vantail : trois planches et deux barres. Modelés fermés ; c'est l'os qui les ouvre.
  for (const s of [-1, 1]) {
    const who = bone(s < 0 ? 'shutterLeft' : 'shutterRight'), face = SHUTTER_Z, w = half / 3;
    for (let i = 0; i < 3; i++) { const px = x + s * (w * (i + 0.5) + 0.006); shape.beam([px, bottom + 0.03, face], [px, top - 0.03 + wobble(px * 9, 1, 1) * 0.012, face], w - 0.012, 0.05, { up: [0, 0, 1], rough: 0.004, chamfer: 0.12, tint: shape.random(0.72, 0.95), bone: who }); }
    for (const y of [bottom + 0.27, top - 0.27]) shape.beam([x + s * 0.03, y, face + 0.045], [x + s * (half - 0.02), y, face + 0.045], 0.05, 0.11, { rough: 0.004, parts: 1, tint: 0.7, bone: who });
  }
  const d = DOOR;
  for (const s of [-1, 1]) shape.beam([d.x + s * (d.half + 0.03), 0, z], [d.x + s * (d.half + 0.03), d.top, z], 0.18, 0.52, { tint: 0.85, bone: 0, up: [0, 0, 1] });
  shape.beam([d.x - d.half - 0.3, d.top + 0.04, z], [d.x + d.half + 0.3, d.top + 0.04, z], 0.56, 0.22, { tint: 0.85, bone: 0 });
  rockStep(shape);
  const who = bone('door');
  for (let i = 0; i < 5; i++) { const w = (d.half * 2 - 0.1) / 5, px = d.x - d.half + 0.05 + w * (i + 0.5); shape.beam([px, 0.05, DOOR_Z], [px, d.top - 0.08, DOOR_Z], w - 0.012, 0.08, { up: [0, 0, 1], rough: 0.005, chamfer: 0.12, tint: shape.random(0.7, 0.92), bone: who }); }
  for (const y of [0.5, 1.45, 2.4]) shape.beam([d.x - d.half + 0.08, y, DOOR_Z + 0.07], [d.x + d.half - 0.08, y, DOOR_Z + 0.07], 0.07, 0.17, { rough: 0.006, parts: 1, tint: 0.72, bone: who });
}
export const SHUTTER_Z = -(ROOM.z - 0.02), DOOR_Z = -(ROOM.z + 0.1);
function rockStep(shape: Shape): void {
  shape.beam([DOOR.x - DOOR.half, 0.04, -(ROOM.z + 0.3)], [DOOR.x + DOOR.half, 0.04, -(ROOM.z + 0.3)], 0.62, 0.1, { tint: 0.7 });
}

/** Les fermes, au-dessus des têtes, et les râteliers à bougies pendus entre elles. */
export function buildTies(shape: Shape, side?: 'south'): void {
  const y = EAVE + 0.06, end = ROOM.z + 0.25, look = { rough: 0.03, tint: 0.85 };
  const [west, middle, east] = TIES;
  // Ces deux-là portent sur le mur sud une fois la nuit passée : elles se cachent avec lui.
  if (side === 'south') {
    shape.beam([east, y, -end], [east, y, end], 0.26, 0.3, { ...look, parts: 5, bone: bone('tieEast') });
    shape.beam([middle, y, 0.7], [middle, y, end], 0.26, 0.3, { ...look, parts: 3, bone: bone('tieMiddleSouth') });
    return;
  }
  shape.beam([west, y, -end], [west, y, end], 0.26, 0.3, { ...look, parts: 5, bone: bone('tieWest') });
  shape.beam([middle, y, -end], [middle, y, 0.7], 0.26, 0.3, { ...look, parts: 3, bone: bone('tieMiddleNorth') });
  for (const [x, piece] of [[west, 'roofNHigh1'], [middle, 'roofNHigh2'], [east, 'roofNHigh3']] as const) {
    shape.beam([x, y + 0.1, 0], [x, RIDGE - 0.2, 0], 0.2, 0.2, { ...look, bone: bone(piece) });
    for (const s of [-1, 1]) shape.beam([x, y + 0.9, 0], [x, roofAt(1.7) - 0.25, s * 1.7], 0.14, 0.14, { ...look, parts: 1, bone: bone(piece) });
  }
}

/** Les barres d'un râtelier et leurs cordes. */
export function buildRacks(shape: Shape, wanted: string): void {
  const top = EAVE + 0.06;
  for (const { from, to, piece } of RACKS) {
    if (piece !== wanted) continue;
    shape.beam(from, to, 0.055, 0.055, { rough: 0.006, parts: 1, chamfer: 0.25, tint: 1, bone: bone(piece) });
    for (const p of [from, to]) shape.beam(p, [p[0], top, p[2]], 0.022, 0.022, { rough: 0, parts: 1, chamfer: 0, ends: false, tint: 0.9, bone: bone(piece) });
  }
}

/** Barres où sèchent les bougies, pendues par la mèche. */
export const RACKS: readonly { from: P3; to: P3; piece: string }[] = [
  { from: [-2.85, 3.28, -2.75], to: [-0.2, 3.26, -2.7], piece: 'racksWest' },
  { from: [-2.85, 3.3, -2.35], to: [-0.2, 3.29, -2.38], piece: 'racksWest' },
  { from: [-2.85, 3.27, -1.96], to: [-0.2, 3.3, -1.98], piece: 'racksWest' },
  { from: [0.2, 3.28, 2.62], to: [2.85, 3.3, 2.58], piece: 'racksSouth' },
  { from: [0.2, 3.3, 3.0], to: [2.85, 3.27, 3.02], piece: 'racksSouth' },
];
