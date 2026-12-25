/** Calcul du tissu, sans Babylon : des tableaux de nombres, et rien d'alloué d'une image à l'autre. */

export const SEGMENTS = 52;
export const SLEEVE_SEGMENTS = 16;
/** Lignes en plus au bord du tissu : l'ourlet rentre à l'intérieur, et lui donne une épaisseur. */
export const TURNED = { robe: 2, sleeve: 3 };
/** Jusqu'où la doublure remonte dans la manche, ligne après ligne. */
const TURNED_UP = [0, 0.05, 0.32];

export interface RobeShape {
  /** Rayons le long de la robe, du col à l'ourlet, en unités du personnage. */
  profile: readonly number[];
  /** Aplatit la robe d'avant en arrière. */
  depth: number;
  folds: number;
  foldDepth: number;
  /** Longueur : 1 descend jusqu'au sol, 0,3 fait une pèlerine. */
  length: number;
  /** Hauteur du col au-dessus de l'os du torse. */
  collar: number;
}
export interface SleeveShape {
  /** Rayons de l'épaule au poignet. */
  radii: readonly number[];
  /** Tombant de la manche, en rayons du poignet. */
  droop: number;
  /** Où elle s'arrête : 1 au poignet, 0,5 au coude. */
  end?: number;
}

interface Point {
  x: number;
  y: number;
  z: number;
}
export interface Arm {
  shoulder: Point;
  elbow: Point;
  wrist: Point;
}
/** Position du corps à cet instant. */
export interface Pose {
  scale: number;
  /** Torse, sans la hauteur du col. */
  top: Point;
  /** Direction du haut du torse. Par défaut, vertical. */
  up?: Point;
  ground: Point;
  right: { x: number; z: number };
  front: { x: number; z: number };
  /** Axes du torse : le col s'incline avec lui, sinon la tête sortirait de la robe quand le corps se penche. */
  chestRight?: Point;
  chestFront?: Point;
  arms: [Arm, Arm];
}

export interface ClothGrid {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  /** Lumière qui arrive à chaque point, de 0 à 1 : l'ombre des plis, du manteau et de l'intérieur. Ne change jamais. */
  readonly shades: Float32Array;
  readonly indices: number[];
  /** Lignes et colonnes de chaque pièce, dans l'ordre : robes, puis manches. */
  readonly pieces: readonly { first: number; rows: number; columns: number }[];
  update(pose: Pose, dtMs: number, nowMs: number): void;
  /** Un choc : le tissu part de ce côté, de plus en plus vite vers l'ourlet, puis ses ressorts le ramènent. En unités par seconde. */
  shove(x: number, z: number): void;
}

/** Amortissement des ressorts : un peu moins que 1, pour que l'ourlet dépasse puis revienne. */
const DAMPING = 0.72;
/** Part de la torsion du buste perdue à l'ourlet, pour une robe longue : les pieds tournent moins que les épaules. */
export const TWIST_LOST = 0.55;
/** Part d'un choc qui passe dans le balancement des manches, en secondes. */
const SLEEVE_SHOVE = 0.07;
const UP: Point = { x: 0, y: 1, z: 0 };

const circle = (count: number, f: (angle: number) => number) => Float32Array.from({ length: count + 1 }, (_, s) => f(((s % count) / count) * Math.PI * 2));

const between = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Un anneau de tissu autour du corps : sa place, sa torsion, et leurs vitesses. */
export interface Ring { x: number; z: number; vx: number; vz: number; turn: number; spin: number }
export const newRing = (): Ring => ({ x: 0, z: 0, vx: 0, vz: 0, turn: 0, spin: 0 });

/** Fait avancer un anneau vers son but. `down` : 0 au col, 1 à l'ourlet. Le col suit le corps presque sans retard : seul le bas du tissu traîne. */
export function stepRing(ring: Ring, goalX: number, goalZ: number, goalTurn: number, down: number, dt: number): void {
  // Ressort implicite : stable même après une longue image.
  const speed = 12 + 210 * (1 - Math.min(1, down * 1.15)) ** 2.4;
  const pullStep = speed * speed * dt;
  const brake = 1 + 2 * DAMPING * speed * dt + pullStep * dt;
  ring.vx = (ring.vx + (goalX - ring.x) * pullStep) / brake;
  ring.vz = (ring.vz + (goalZ - ring.z) * pullStep) / brake;
  ring.x += ring.vx * dt;
  ring.z += ring.vz * dt;
  ring.spin = (ring.spin + (goalTurn - ring.turn) * pullStep) / brake;
  ring.turn += ring.spin * dt;
}

/** Angle suivi sans jamais repasser par zéro au bout d'un demi-tour. */
export function unwind(before: number, turn: number): number {
  const next = before + Math.atan2(Math.sin(turn - before), Math.cos(turn - before));
  // Au-delà d'un tour et demi, c'est que le corps s'est retourné : le tissu ne garde pas la mémoire des tours.
  return Math.abs(next) > Math.PI * 1.5 ? turn : next;
}

/** Un pli de drap autour du corps, de -1 au creux à 1 sur l'arête : arêtes rondes, creux étroits, et jamais deux pareils. */
const pleat = (folds: number, phase: number) => (a: number) => {
  const wave = Math.cos(a * folds + phase + Math.sin(a * 2 + phase) * 1.2 + Math.sin(a * 3 - phase) * 0.7);
  const depth = 0.72 + 0.28 * Math.sin(a * 2 + phase * 1.7);
  return (2 * ((1 + wave) / 2) ** 0.62 - 1) * depth;
};

/** Normales d'une grille cylindrique, par différences entre voisins. */
function gridNormals(p: Float32Array, n: Float32Array, first: number, rows: number, columns: number): void {
  const last = columns - 1;
  for (let r = 0; r < rows; r++) {
    const above = (first + Math.max(0, r - 1) * columns) * 3;
    const below = (first + Math.min(rows - 1, r + 1) * columns) * 3;
    const row = (first + r * columns) * 3;
    for (let s = 0; s < last; s++) {
      const k = s * 3;
      const next = row + (s + 1) * 3;
      const previous = row + (s === 0 ? last - 1 : s - 1) * 3;
      const ax = p[next]! - p[previous]!, ay = p[next + 1]! - p[previous + 1]!, az = p[next + 2]! - p[previous + 2]!;
      const bx = p[below + k]! - p[above + k]!, by = p[below + k + 1]! - p[above + k + 1]!, bz = p[below + k + 2]! - p[above + k + 2]!;
      const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx;
      const length = Math.sqrt(x * x + y * y + z * z) || 1;
      n[row + k] = x / length;
      n[row + k + 1] = y / length;
      n[row + k + 2] = z / length;
    }
    // Couture : la dernière colonne reprend la première.
    for (let k = 0; k < 3; k++) n[row + last * 3 + k] = n[row + k]!;
  }
}

export function createClothGrid(robes: readonly RobeShape[], sleeves: readonly SleeveShape[], phase: number): ClothGrid {
  const pieces: { first: number; rows: number; columns: number }[] = [];
  let count = 0;
  const addPiece = (rows: number, columns: number) => {
    pieces.push({ first: count, rows, columns });
    count += rows * columns;
  };
  for (const { profile } of robes) addPiece(profile.length + TURNED.robe, SEGMENTS + 1);
  for (const { radii } of sleeves) addPiece(radii.length + TURNED.sleeve, SLEEVE_SEGMENTS + 1);
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const shades = new Float32Array(count);
  const indices: number[] = [];
  for (const { first, rows, columns } of pieces) {
    for (let r = 0; r < rows - 1; r++) {
      for (let s = 0; s < columns - 1; s++) {
        const a = first + r * columns + s;
        const b = a + columns;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }

  const sin = circle(SEGMENTS, Math.sin), cos = circle(SEGMENTS, Math.cos);
  const sin3 = circle(SEGMENTS, a => Math.sin(a * 3)), cos3 = circle(SEGMENTS, a => Math.cos(a * 3));
  const creases = robes.map(({ folds }) => circle(SEGMENTS, pleat(folds, phase)));
  const sleeveSin = circle(SLEEVE_SEGMENTS, Math.sin), sleeveCos = circle(SLEEVE_SEGMENTS, Math.cos);

  /** Centre et vitesse de chaque anneau : un ressort amorti, plus lent vers l'ourlet. */
  const rings = robes.map(({ profile }) => profile.map(newRing));
  /** Torsion du buste, comptée sans jamais repasser par zéro au bout d'un demi-tour. */
  const torsions = robes.map(() => 0);
  /** Balancement des manches, en retard sur les poignets. */
  const cuffs = sleeves.map(() => ({ x: 0, y: 0, z: 0 }));
  let settled = false;

  robes.forEach(({ profile, length }, index) => {
    // La pèlerine couvre le haut de la robe, et jette son ombre juste en dessous.
    const cover = index === 0 ? (robes[1]?.length ?? 0) : 0;
    const { first, rows } = pieces[index]!;
    for (let r = 0; r < rows; r++) {
      const down = (Math.min(r, profile.length - 1) / (profile.length - 1)) * length;
      const inner = r >= profile.length;
      const sheltered = cover > 0 ? 0.28 + 0.72 * between(cover, cover + 0.14, down) : 1;
      for (let s = 0; s <= SEGMENTS; s++) {
        const hollow = (1 - creases[index]![s]!) / 2;
        shades[first + r * (SEGMENTS + 1) + s] = inner ? 0.22 / (r - profile.length + 1) : sheltered * (1 - 0.62 * hollow * Math.min(1, down * 1.3)) * (1 - 0.25 * between(0.9, 1, down));
      }
    }
  });
  sleeves.forEach(({ radii }, index) => {
    const { first, rows } = pieces[robes.length + index]!;
    for (let r = 0; r < rows; r++) {
      const inner = r - radii.length;
      for (let s = 0; s <= SLEEVE_SEGMENTS; s++) {
        shades[first + r * (SLEEVE_SEGMENTS + 1) + s] = inner >= 0 ? [0.3, 0.12, 0.03][inner]! : (0.5 + 0.5 * between(0, 0.35, r / (radii.length - 1))) * (0.82 - 0.18 * sleeveCos[s]!);
      }
    }
  });

  const drape = (index: number, pose: Pose, dtMs: number, nowMs: number) => {
    const shape = robes[index]!;
    const { first, rows } = pieces[index]!;
    const crease = creases[index]!;
    const { scale, ground, right, front, up = UP } = pose;
    const cr = pose.chestRight, cf = pose.chestFront;
    const topX = pose.top.x + up.x * shape.collar * scale;
    const topY = pose.top.y + up.y * shape.collar * scale;
    const topZ = pose.top.z + up.z * shape.collar * scale;
    const wind = nowMs * 0.0009 + phase;
    const dt = dtMs / 1000;
    let torsion = 0;
    if (cf && cf.x * cf.x + cf.z * cf.z > 0.04) {
      torsion = unwind(torsions[index]!, Math.atan2(cf.x * right.x + cf.z * right.z, cf.x * front.x + cf.z * front.z));
    } else torsion = torsions[index]!;
    torsions[index] = torsion;
    let at = first * 3;
    for (let r = 0; r < rows; r++) {
      const last = shape.profile.length - 1;
      if (r === last + 1) {
        // L'envers commence exactement là où l'endroit finit.
        const row = (SEGMENTS + 1) * 3;
        positions.copyWithin(at, at - row, at);
        at += row;
        continue;
      }
      // Passé l'ourlet, le tissu rentre et remonte un peu à l'intérieur.
      const turned = r > last + 1;
      const down = Math.min(1, r / last) * shape.length - (turned ? 0.06 : 0);
      // Le tissu tombe droit depuis le torse, puis rejoint peu à peu l'aplomb des pieds.
      const pull = down * down * 0.65;
      const goalX = topX + (ground.x - topX) * pull;
      const goalZ = topZ + (ground.z - topZ) * pull;
      const y = topY + (ground.y + 0.015 - topY) * down;
      const ring = rings[index]![Math.min(r, last)]!;
      if (r > last) {
        // Même anneau que l'ourlet, déjà calculé.
      } else if (settled) {
        // Le buste tourne, le tissu s'enroule : le haut tout de suite, l'ourlet plus tard, et moins.
        stepRing(ring, goalX, goalZ, torsion * (1 - TWIST_LOST * down), down, dt);
        const reach = 0.62 * scale;
        ring.x = Math.min(goalX + reach, Math.max(goalX - reach, ring.x));
        ring.z = Math.min(goalZ + reach, Math.max(goalZ - reach, ring.z));
      } else {
        ring.x = goalX;
        ring.z = goalZ;
        ring.turn = torsion * (1 - TWIST_LOST * down);
      }
      const radius = shape.profile[Math.min(r, last)]! * scale * (turned ? 0.9 : 1);
      const fold = shape.foldDepth * Math.min(1, down * 1.3);
      // Part du torse dans l'orientation de cet anneau : tout au col, plus rien à mi-robe.
      const stiff = cr && cf ? Math.max(0, 1 - down * 1.9) ** 1.5 : 0;
      const cosTurn = Math.cos(ring.turn), sinTurn = Math.sin(ring.turn);
      const sideX = right.x * cosTurn - front.x * sinTurn, sideZ = right.z * cosTurn - front.z * sinTurn;
      const aheadX = front.x * cosTurn + right.x * sinTurn, aheadZ = front.z * cosTurn + right.z * sinTurn;
      const rx = stiff > 0 ? sideX + (cr!.x - sideX) * stiff : sideX, ry = stiff > 0 ? cr!.y * stiff : 0, rz = stiff > 0 ? sideZ + (cr!.z - sideZ) * stiff : sideZ;
      const fx = stiff > 0 ? aheadX + (cf!.x - aheadX) * stiff : aheadX, fy = stiff > 0 ? cf!.y * stiff : 0, fz = stiff > 0 ? aheadZ + (cf!.z - aheadZ) * stiff : aheadZ;
      const sway = 0.024 * down;
      const waveSin = Math.sin(wind + down * 2) * sway, waveCos = Math.cos(wind + down * 2) * sway;
      for (let s = 0; s <= SEGMENTS; s++) {
        const reach = radius * (1 + crease[s]! * fold + sin3[s]! * waveCos + cos3[s]! * waveSin);
        const x = sin[s]! * reach;
        const z = cos[s]! * reach * shape.depth;
        positions[at] = ring.x + rx * x + fx * z;
        positions[at + 1] = y + ry * x + fy * z;
        positions[at + 2] = ring.z + rz * x + fz * z;
        at += 3;
      }
    }
  };

  const slip = (index: number, pose: Pose, dtMs: number) => {
    const { radii, droop, end = 1 } = sleeves[index]!;
    const { first, rows } = pieces[robes.length + index]!;
    const { shoulder, elbow, wrist } = pose.arms[index]!;
    const { scale } = pose;
    const cuff = cuffs[index]!;
    const follow = settled ? 1 - Math.exp(-dtMs / 90) : 1;
    cuff.x += (wrist.x - cuff.x) * follow;
    cuff.y += (wrist.y - cuff.y) * follow;
    cuff.z += (wrist.z - cuff.z) * follow;
    const last = radii.length - 1;
    const cuffRadius = radii[last]! * scale;
    let at = first * 3;
    for (let r = 0; r < rows; r++) {
      // Passé le bord, la manche se retourne et remonte à l'intérieur.
      const inner = Math.max(0, r - last - 1);
      if (r === last + 1) {
        const row = (SLEEVE_SEGMENTS + 1) * 3;
        positions.copyWithin(at, at - row, at);
        at += row;
        continue;
      }
      const along01 = Math.min(1, r / last) - TURNED_UP[inner]!;
      const t = along01 * end;
      // Courbe de Bézier de l'épaule au poignet, tirée vers le coude.
      const a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t;
      const bendX = 2 * elbow.x - (shoulder.x + wrist.x) / 2, bendY = 2 * elbow.y - (shoulder.y + wrist.y) / 2, bendZ = 2 * elbow.z - (shoulder.z + wrist.z) / 2;
      const px = shoulder.x * a + bendX * b + wrist.x * c;
      const py = shoulder.y * a + bendY * b + wrist.y * c;
      const pz = shoulder.z * a + bendZ * b + wrist.z * c;
      let tx = (bendX - shoulder.x) * (1 - t) + (wrist.x - bendX) * t;
      let ty = (bendY - shoulder.y) * (1 - t) + (wrist.y - bendY) * t;
      let tz = (bendZ - shoulder.z) * (1 - t) + (wrist.z - bendZ) * t;
      const length = Math.hypot(tx, ty, tz);
      if (length > 1e-6) { tx /= length; ty /= length; tz /= length; } else { tx = 1; ty = 0; tz = 0; }
      // Le bas de la manche : la verticale, sans sa part le long du bras.
      let dx = ty * tx, dy = ty * ty - 1, dz = ty * tz;
      const flat = Math.hypot(dx, dy, dz);
      if (flat > 1e-3) { dx /= flat; dy /= flat; dz /= flat; } else { dx = 0; dy = 0; dz = 1; }
      const sx = dy * tz - dz * ty, sy = dz * tx - dx * tz, sz = dx * ty - dy * tx;
      const place = Math.min(last, along01 * last), low01 = Math.floor(place);
      const radius = (radii[low01]! + ((radii[low01 + 1] ?? radii[low01]!) - radii[low01]!) * (place - low01)) * scale * (inner > 0 ? 0.88 : 1);
      const hang = droop * cuffRadius * along01 * along01 * (inner > 0 ? 0.86 : 1);
      const lagX = (cuff.x - wrist.x) * 0.5 * t, lagY = (cuff.y - wrist.y) * 0.5 * t, lagZ = (cuff.z - wrist.z) * 0.5 * t;
      for (let s = 0; s <= SLEEVE_SEGMENTS; s++) {
        const low = sleeveCos[s]!, side = sleeveSin[s]!;
        const under = low > 0 ? low * low : 0;
        const along = low * radius;
        positions[at] = px + dx * along + sx * side * radius + lagX * under;
        positions[at + 1] = py + dy * along + sy * side * radius - under * hang + lagY * under;
        positions[at + 2] = pz + dz * along + sz * side * radius + lagZ * under;
        at += 3;
      }
    }
  };

  return {
    positions,
    normals,
    shades,
    indices,
    pieces,
    shove(x, z) {
      for (const [index, line] of rings.entries()) for (const [r, ring] of line.entries()) {
        const down = (r / (line.length - 1)) * robes[index]!.length;
        ring.vx += x * down;
        ring.vz += z * down;
      }
      for (const cuff of cuffs) {
        cuff.x += x * SLEEVE_SHOVE;
        cuff.z += z * SLEEVE_SHOVE;
      }
    },
    update(pose, dtMs, nowMs) {
      robes.forEach((_, i) => drape(i, pose, dtMs, nowMs));
      sleeves.forEach((_, i) => slip(i, pose, dtMs));
      settled = true;
      for (const { first, rows, columns } of pieces) gridNormals(positions, normals, first, rows, columns);
    },
  };
}
