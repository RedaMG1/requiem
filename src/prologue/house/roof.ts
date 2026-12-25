import { OVERHANG, RIDGE, ROOM, roofAt } from './layout';
import { bone, COLUMNS } from './pieces';
import { clamp, cross, type P2, type P3, Shape, sub, unit, wobble } from './shape';

const HALF = 5.75, THICK = 0.56, EDGE = ROOM.z + OVERHANG;
const NU = 25, NV = 10;

export type Slope = 'N' | 'S';
const away = (slope: Slope) => (slope === 'N' ? -1 : 1);

/** Morceau de toit auquel appartient un point. `t` : 0 à l'égout, 1 au faîte. */
export function roofBone(slope: Slope, x: number, t: number): number {
  const column = clamp(Math.floor(((x + HALF) / (HALF * 2)) * COLUMNS + wobble(x * 1.1, t * 5, slope === 'N' ? 1 : 2) * 0.35), 0, COLUMNS - 1);
  return bone(`roof${slope}${t > 0.52 + wobble(x * 1.7, 3, slope === 'N' ? 4 : 5) * 0.16 ? 'High' : 'Low'}${column}`);
}

/** Le chaume : deux pentes épaisses, prédécoupées. Les cassures ne se voient que quand il se déchire. */
export function buildThatch(): Shape {
  const shape = new Shape(21);
  for (const slope of ['N', 'S'] as const) {
    const z = away(slope);
    const flat = (i: number, j: number): P2 => {
      const border = i === 0 || i === NU, x = (i / NU - 0.5) * HALF * 2, t = j / NV;
      return [border ? x + wobble(t * 9, 1, z) * 0.07 : x + wobble(x * 2, t * 9, z) * 0.15, j === 0 ? wobble(x * 2.6, 0, z) * 0.012 : j === NV ? 1 : t + wobble(x * 1.9, t * 11, z + 4) * 0.03];
    };
    const spot = (i: number, j: number, outer: boolean): P3 => {
      const [x, t] = flat(clamp(i, 0, NU), clamp(j, 0, NV)), out = EDGE * (1 - t), under = roofAt(out) + 0.1;
      if (!outer) return [x, under + wobble(x * 3, t * 9, 1) * 0.03, z * out];
      const sag = 0.1 * Math.cos((x / HALF) * 1.5) * t, worn = wobble(x * 0.8, t * 2.4, z + 9) * 0.09 + wobble(x * 2.6, t * 8, z + 3) * 0.045;
      return [x * 1.012, under + THICK * (j === 0 ? 0.74 : 1) - sag + worn, z * (out + (j === 0 ? 0.13 : 0))];
    };
    const exists = (i: number, j: number) => i >= 0 && j >= 0 && i < NU && j < NV;
    const owner = (i: number, j: number) => roofBone(slope, ((i + 0.5) / NU - 0.5) * HALF * 2, (j + 0.5) / NV);
    const slant = EDGE * 1.38, points = new Map<string, number>();
    const point = (i: number, j: number, outer: boolean, who: number) => {
      const key = `${i},${j},${outer},${who}`, known = points.get(key);
      if (known !== undefined) return known;
      const across = sub(spot(i + 1, j, outer), spot(i - 1, j, outer)), up = sub(spot(i, j + 1, outer), spot(i, j - 1, outer));
      const lift = cross(across, up), n = unit(outer === lift[1] > 0 ? lift : cross(up, across)), [x, t] = flat(i, j);
      const old = 0.82 + wobble(x * 0.9, t * 3, 2) * 0.16, moss = outer ? clamp(wobble(x * 0.7, t * 2.2, z + 6) * 1.3 - 0.1) * (slope === 'N' ? 0.75 : 0.35) : 0;
      const tint: P3 = outer ? [old * (1 - moss * 0.45), old * (1 - moss * 0.12), old * (1 - moss * 0.4)] : [0.42, 0.38, 0.33];
      const id = shape.point(spot(i, j, outer), n, x / 3, (t * slant) / 3, { tint, bone: who });
      points.set(key, id);
      return id;
    };
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
      const who = owner(i, j), ring = (outer: boolean) => [point(i, j, outer, who), point(i + 1, j, outer, who), point(i + 1, j + 1, outer, who), point(i, j + 1, outer, who)] as const;
      const [a, b, c, d] = ring(true), [e, f, g, h] = ring(false);
      // La pente sud, vue du dehors, va de gauche à droite ; la pente nord, de droite à gauche.
      if (slope === 'S') { shape.quad(a, b, c, d); shape.quad(f, e, h, g); } else { shape.quad(b, a, d, c); shape.quad(e, f, g, h); }
      const rim = (x0: number, y0: number, x1: number, y1: number, neighbour: readonly [number, number]) => {
        if (exists(...neighbour) && owner(...neighbour) === who) return;
        if (!exists(...neighbour) && y0 === NV && y1 === NV) return;
        const p = [spot(x0, y0, true), spot(x0, y0, false), spot(x1, y1, false), spot(x1, y1, true)] as const;
        const w = Math.hypot(...sub(p[3], p[0])) / 1.5, uv: [P2, P2, P2, P2] = [[x0 / 7, 0.02], [x0 / 7, 0.2], [x0 / 7 + w, 0.2], [x0 / 7 + w, 0.02]], look = { tint: 0.68, bone: who };
        if (slope === 'S') shape.facet(...p, uv, look); else shape.facet(p[3], p[2], p[1], p[0], [uv[3], uv[2], uv[1], uv[0]], look);
      };
      rim(i, j, i + 1, j, [i, j - 1]);
      rim(i + 1, j + 1, i, j + 1, [i, j + 1]);
      rim(i, j + 1, i, j, [i - 1, j]);
      rim(i + 1, j, i + 1, j + 1, [i + 1, j]);
    }
  }
  // Le faîtage : un bourrelet de paille, cousu.
  for (let k = 0; k < COLUMNS; k++) {
    const x0 = -HALF + (k * HALF * 2) / COLUMNS, wide = (HALF * 2) / COLUMNS, who = bone(`roofSHigh${k}`);
    shape.patch(6, 6, (u, v) => {
      const x = x0 + u * wide * 1.004, a = (v - 0.5) * 2, z = -a * 0.62;
      return [x, RIDGE + 0.1 + THICK + 0.13 - 0.1 * Math.cos((x / HALF) * 1.5) - Math.abs(a) ** 1.4 * 0.62 + wobble(x * 2, a * 2, 5) * 0.035, z];
    }, (u, v) => [(v * 1.3) / 1.4, (x0 + u * wide) / 3], (_, v) => ({ tint: 0.62 + 0.3 * (1 - Math.abs(v - 0.5) * 2), bone: who }));
  }
  return shape;
}

/** Chevrons, pannes et faîtière : chaque bout suit le morceau de chaume qu'il porte. */
export function buildRafters(): Shape {
  const shape = new Shape(22), dark = 0.72;
  const under = (slope: Slope, x: number, t: number, drop: number): P3 => { const out = EDGE * (1 - t); return [x, roofAt(out) + 0.08 - drop, away(slope) * out]; };
  for (const slope of ['N', 'S'] as const) {
    for (let i = 0; i < 13; i++) {
      const x = -5.45 + (i * 10.9) / 12;
      for (const [a, b] of [[-0.012, 0.52], [0.52, 0.995]] as const) shape.beam(under(slope, x, a, 0.05), under(slope, x, b, 0.05), 0.13, 0.13, { rough: 0.012, parts: 1, chamfer: 0, tint: dark, bone: roofBone(slope, x, (a + b) / 2) });
    }
    for (let k = 0; k < COLUMNS; k++) {
      const x0 = -HALF + (k * HALF * 2) / COLUMNS, x1 = x0 + (HALF * 2) / COLUMNS;
      for (const [t, row] of [[0.42, 'Low'], [0.74, 'High']] as const) shape.beam(under(slope, x0, t, 0.2), under(slope, x1, t, 0.2), 0.17, 0.17, { rough: 0.014, parts: 2, tint: dark, bone: bone(`roof${slope}${row}${k}`) });
      // Voliges : de fines lattes sous la paille.
      for (const t of [0.1, 0.2, 0.31, 0.53, 0.63, 0.85, 0.94]) shape.beam(under(slope, x0, t, -0.025), under(slope, x1, t, -0.025), 0.07, 0.035, { rough: 0, parts: 1, chamfer: 0, ends: false, tint: 0.8, bone: roofBone(slope, (x0 + x1) / 2, t) });
    }
  }
  for (let k = 0; k < COLUMNS; k++) {
    const x0 = -HALF + (k * HALF * 2) / COLUMNS;
    shape.beam([x0, RIDGE - 0.12, 0], [x0 + (HALF * 2) / COLUMNS, RIDGE - 0.12, 0], 0.2, 0.24, { rough: 0.02, parts: 2, tint: dark, bone: bone(`roofNHigh${k}`) });
  }
  return shape;
}
