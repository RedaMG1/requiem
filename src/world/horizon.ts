import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { STAIRS } from '../map/plan';
import { toMesh } from '../prologue/house/mesh';
import { clamp, lerp, type P3, Shape, smooth, unit, wobble } from '../prologue/house/shape';
import { HAMLET, landAt, OAK, wayX } from './land';
import type { Weather } from './moods';
import { ALLEY_HOMES, type Home, MINSTER, SQUARE_HOMES, TOWN_HOMES } from './town';
import { ZONE_IDS, type ZoneId } from './types';

/**
 * Tout le lointain, en un seul dessin : collines, lac, et la silhouette de chaque zone.
 * Il reste toujours en mémoire. Quand une zone arrive en vrai, sa silhouette s'efface ; quand elle repart, elle revient.
 */

/** Relief au loin. Il passe un peu sous le sol détaillé : on ne voit jamais les deux. */
export function farLand(x: number, z: number): number {
  const wide = Math.abs(x), away = Math.hypot(x, z + 60), hills = smooth(150, 420, Math.hypot(x, (z - 60) * 0.8)) * (30 + wobble(x * 0.0065, 3, z * 0.0065) * 34);
  if (z > 40) return landAt(clamp(x, -110, 110), z) + (wide > 110 ? hills : hills * 0.3) - 0.12;
  // La rive nord : la ville est sur une avancée, le lac l'entoure, les collines ferment l'horizon.
  const cape = 1 - smooth(76, 104, wide), lake = -3.4 + 3.1 * cape * smooth(4, -2, z);
  return lake + smooth(118, 210, away) * 7 + hills * smooth(95, 230, away) - (cape > 0.5 && z < 0 ? 0.35 : 0);
}

/** Rang d'une silhouette dans la liste des zones. 0 : toujours là. */
const rank = (id: ZoneId) => ZONE_IDS.indexOf(id) + 1;

export function buildHorizon(): Shape {
  const shape = new Shape(171);
  let group = 0;
  /** Lumière propre, dans la transparence : 0,5 pour une fenêtre, 1 pour la rosace. */
  const glow = new Map<number, number>();
  const flat = () => [group, 0] as const;
  // --- Le relief ---
  const cx = 0, cz = 110;
  const field = (x: number, z: number): { tint: P3 } => {
    const plot = wobble(Math.floor(x / 27 + wobble(x * 0.02, 1, z * 0.02) * 1.4) * 3.7 + 0.5, 1.5, Math.floor(z / 36 + wobble(x * 0.02, 5, z * 0.02)) * 2.9 + 0.5), near = 1 - smooth(70, 190, Math.abs(x)), wood = smooth(-0.05, 0.4, wobble(x * 0.017, 8, z * 0.017)) * smooth(90, 210, Math.hypot(x, z - 180)) * (z > 40 ? 1 - near * 0.85 : 1);
    const fade = Math.max(0.5 * smooth(60, 190, Math.abs(x)), near * 0.75), raw: P3 = plot > 0.25 ? [0.21, 0.165, 0.09] : plot > -0.15 ? [0.135, 0.145, 0.065] : [0.12, 0.1, 0.06], field: P3 = [lerp(raw[0], 0.145, fade), lerp(raw[1], 0.14, fade), lerp(raw[2], 0.07, fade)], k = (0.9 + wobble(x * 0.1, 2, z * 0.1) * 0.2) * (1 + near * 0.75);
    return { tint: [lerp(field[0], 0.045, wood) * k, lerp(field[1], 0.05, wood) * k, lerp(field[2], 0.024, wood) * k] };
  };
  // L'angle tourne à l'envers pour que les normales regardent le ciel. Dans l'autre sens, tout le lointain est noir.
  const spin = (u: number, v: number): readonly [number, number] => { const a = -u * Math.PI * 2, r = 6 + v ** 1.55 * 640; return [cx + Math.sin(a) * r, cz + Math.cos(a) * r]; };
  /** Le fond de la vallée se fait par zone : il s'efface sous le sol détaillé. Le reste passe dessous, au bord. */
  const inside = (x: number, z: number, margin: number) => Math.abs(x) < 60 - margin && z > 50 + margin && z < 366 - margin;
  shape.patch(72, 26, (u, v) => { const [x, z] = spin(u, v); return [x, farLand(x, z) - (inside(x, z, 0) ? 5 : 0), z]; }, flat, (_, __, [x, , z]) => field(x, z), (u, v) => !inside(...spin(u, v), 6));
  for (const [id, z0, z1] of [['orchard', 372, 222], ['hollow', 222, 128], ['shore', 128, 40]] as const) {
    group = rank(id);
    shape.patch(12, Math.round((z0 - z1) / 9), (u, v) => { const x = (u * 2 - 1) * 64, z = lerp(z0, z1, v); return [x, landAt(x, z) - 0.05, z]; }, flat, (_, __, [x, , z]) => field(x, z));
  }
  group = 0;

  const box = (x: number, y: number, z: number, w: number, h: number, d: number, tint: P3, turn = 0) => {
    const c = Math.cos(turn), s = Math.sin(turn), at = (i: number, j: number, k: number): P3 => { const lx = (i * w) / 2, lz = (k * d) / 2; return [x + lx * c + lz * s, y + (j ? h : 0), z - lx * s + lz * c]; }, look = { tint }, uv = [flat(), flat(), flat(), flat()] as const;
    shape.facet(at(-1, 0, 1), at(1, 0, 1), at(1, 1, 1), at(-1, 1, 1), uv, look); shape.facet(at(1, 0, -1), at(-1, 0, -1), at(-1, 1, -1), at(1, 1, -1), uv, look);
    shape.facet(at(1, 0, 1), at(1, 0, -1), at(1, 1, -1), at(1, 1, 1), uv, look); shape.facet(at(-1, 0, -1), at(-1, 0, 1), at(-1, 1, 1), at(-1, 1, -1), uv, look);
  };
  const point = (p: P3, n: P3, tint: P3) => shape.point(p, n, group, 0, { tint });
  /** Toit à deux pentes, le faîte dans la profondeur. */
  const ridge = (x: number, y: number, z: number, w: number, h: number, d: number, tint: P3, turn = 0, face: P3 = tint) => {
    const c = Math.cos(turn), s = Math.sin(turn), W = w / 2, D = d / 2, at = (lx: number, ly: number, lz: number): P3 => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c], uv = [flat(), flat(), flat(), flat()] as const;
    shape.facet(at(W, 0, D), at(W, 0, -D), at(0, h, -D), at(0, h, D), uv, { tint }); shape.facet(at(-W, 0, -D), at(-W, 0, D), at(0, h, D), at(0, h, -D), uv, { tint });
    for (const k of [1, -1]) { const n: P3 = [k * s, 0, k * c]; shape.tri(point(at(-W * k, 0, D * k), n, face), point(at(W * k, 0, D * k), n, face), point(at(0, h, D * k), n, face)); }
  };
  const spire = (x: number, y: number, z: number, w: number, h: number, tint: P3, sides = 4) => { for (let k = 0; k < sides; k++) { const a = ((k - 0.5) / sides) * 6.2832, b = ((k + 0.5) / sides) * 6.2832, r = w / 2 / Math.cos(Math.PI / sides), n = unit([Math.sin((k / sides) * 6.2832), 0.2, Math.cos((k / sides) * 6.2832)]); shape.tri(point([x + Math.sin(a) * r, y, z + Math.cos(a) * r], n, tint), point([x + Math.sin(b) * r, y, z + Math.cos(b) * r], n, tint), point([x, y + h, z], n, tint)); } };
  const lamp = (a: P3, b: P3, c: P3, d: P3, tint: P3, force: number) => { const first = shape.positions.length / 3; shape.facet(a, b, c, d, [flat(), flat(), flat(), flat()], { tint }); for (let i = first; i < shape.positions.length / 3; i++) glow.set(i, force); };

  // --- Haies, bosquets, et le ruban du chemin, zone par zone ---
  const bush = (x: number, z: number, r: number, tint: P3) => { const y = farLand(x, z); shape.patch(5, 2, (u, v) => { const a = -u * Math.PI * 2, b = v * 1.5, k = Math.cos(b) * r * (1 + wobble(x + a, b * 2, z) * 0.35); return [x + Math.cos(a) * k, y - 0.3 + Math.sin(b) * r * 1.35, z + Math.sin(a) * k]; }, flat, (_, v) => ({ tint: [tint[0] * (0.55 + v * 0.6), tint[1] * (0.55 + v * 0.6), tint[2] * (0.55 + v * 0.6)] })); };
  /** Un bosquet : trois à cinq têtes d'arbres inégales, serrées. */
  const grove = (x: number, z: number, size: number, tint: P3) => { const n = 3 + Math.floor(shape.random() * 3); for (let k = 0; k < n; k++) bush(x + shape.random(-1.6, 1.6) * size, z + shape.random(-1.2, 1.2) * size, size * shape.random(0.5, 0.95), tint); };
  for (let i = 0; i < 34; i++) {
    const side = shape.random() < 0.5 ? -1 : 1, z = 56 + shape.random() * 290, x = side * (72 + shape.random() ** 1.4 * 130), gold = shape.random();
    grove(x, z, shape.random(1.5, 2.6), [lerp(0.085, 0.17, gold), lerp(0.095, 0.11, gold), 0.045]);
  }
  for (const [id, z0, z1] of [['orchard', 366, 222], ['hollow', 222, 128], ['shore', 128, 47]] as const) {
    group = rank(id);
    shape.patch(1, Math.round((z0 - z1) / 6), (u, v) => { const z = lerp(Math.min(z0, 310), z1, v), x = wayX(z) + (u - 0.5) * 2.6; return [x, landAt(x, z) + 0.12, z]; }, flat, { tint: [0.17, 0.135, 0.09] });
    for (let i = 0; i < 26; i++) { const z = shape.random(z1, z0), side = i % 2 ? 1 : -1, gold = shape.random(); bush(wayX(Math.min(z, 325)) + side * shape.random(9, 52), z, shape.random(1.1, 2.4), [lerp(0.05, 0.15, gold), lerp(0.06, 0.082, gold), 0.026]); }
  }
  group = rank('hollow');
  for (const { x, z, turn } of HAMLET) { const y = landAt(x, z); box(x, y - 0.3, z, 10.4, 3.6, 8.2, [0.24, 0.2, 0.15], turn); for (const k of [-1, 1]) spire(x + k * 4.9 * Math.cos(turn), y + 3.2, z - k * 4.9 * Math.sin(turn), 2.6, 3, [0.2, 0.165, 0.125]); }
  box(OAK.x, landAt(OAK.x, OAK.z), OAK.z, 0.9, 6.5, 0.9, [0.06, 0.045, 0.035]);

  // --- La ville ---
  const house = ({ x, y, z, w, d, h, turn, steep, alive }: Home, k: number) => {
    const tone = 0.75 + wobble(x * 3.1, 1, z * 2.7) * 0.25, warm = 0.5 + wobble(x * 1.7, 4, z * 1.3) * 0.5, wall: P3 = [lerp(0.2, 0.3, warm) * tone, lerp(0.17, 0.24, warm) * tone, lerp(0.14, 0.17, warm) * tone], roof: P3 = [lerp(0.09, 0.15, warm) * tone, lerp(0.075, 0.075, warm) * tone, lerp(0.075, 0.055, warm) * tone];
    box(x, y - 0.5, z, w, h + 0.5, d, wall, turn); ridge(x, y + h - 0.4, z, w + 1.6, (w / 2) * steep * 1.35 + 0.5, d + 1.4, roof, turn, wall);
    const c = Math.cos(turn), s = Math.sin(turn), at = (lx: number, ly: number): P3 => [x + lx * c + (d / 2 + 0.12) * s, y + ly, z - lx * s + (d / 2 + 0.12) * c];
    for (const [lx, ly] of [[-0.28, 4.4], [0.08, 4.4], [0.32, 4.4], [0.24, 1.3]] as const) if (ly < h - 1.5 && Math.abs(wobble(x + lx * 9, ly, z + k)) < alive * 0.75) lamp(at(lx * w - 0.45, ly), at(lx * w + 0.45, ly), at(lx * w + 0.45, ly + 1.25), at(lx * w - 0.45, ly + 1.25), [1, 0.5, 0.18], 0.5);
  };
  group = rank('town');
  TOWN_HOMES.forEach(house);
  group = rank('alley');
  ALLEY_HOMES.forEach(house);
  group = rank('square');
  SQUARE_HOMES.forEach(house);
  group = rank('jetty');
  box(0, -3, 32, 5.2, 3, 36, [0.15, 0.135, 0.12]);
  for (let i = 0; i < 9; i++) for (const k of [-1, 1]) box(k * 2.62, 0, 45.4 - i * 3.9, 0.6, 1, 0.7, [0.17, 0.15, 0.13]);
  group = 0;
  box(0, -4, -31, 156, 3.7, 63, [0.13, 0.12, 0.11]);
  // Les remparts et le grand escalier se confondent avec le pied de la cathédrale : une seule silhouette.
  group = rank('forecourt');
  for (const k of [-1, 1]) { box(k * 32, -1, -62.6, 53, 8.6, 1.8, [0.16, 0.14, 0.12]); box(k * 24, 0, -92, 33, STAIRS.top - 0.2, 60, [0.15, 0.13, 0.11]); }

  // --- La cathédrale : deux tours inégales, le vaisseau, la rosace tournée vers la vallée ---
  group = rank('minster');
  const { y: Y, z: F } = MINSTER, stone: P3 = [0.185, 0.16, 0.13], slate: P3 = [0.085, 0.075, 0.075], trim: P3 = [0.25, 0.22, 0.18], hole: P3 = [0.02, 0.022, 0.03];
  box(0, 0, F - 20, 40, Y, 44, [0.15, 0.13, 0.11]);
  box(0, Y, F - 22, 27, 33, 42, stone); ridge(0, Y + 33, F - 22, 28.4, 13, 43, slate);
  box(0, Y, F + 0.2, 17, 12.4, 3.2, stone); ridge(0, Y + 12.4, F + 0.4, 9, 6.4, 3.2, stone); ridge(0, Y + 33, F - 0.6, 16, 9, 1.6, stone);
  for (const k of [-1, 1]) {
    const x = k * 13.4;
    box(x, Y, F - 3.4, 9.6, 47, 9.6, stone);
    for (const y of [12.4, 24, 35.6, 46]) box(x, Y + y, F - 3.4, 11.5, 0.8, 11.5, trim);
    for (const [y, h] of [[14.4, 8], [26, 8], [37.4, 7.4]] as const) for (const q of [-1.7, 1.7]) box(x + q, Y + y, F + 1.45, 1.8, h, 0.14, hole);
    spire(x, Y + 47, F - 3.4, 9.8, k < 0 ? 26 : 15, slate, 8);
    for (const [i, j] of [[-1, 1], [1, 1], [-1, -1], [1, -1]] as const) { box(x + i * 4.6, Y, F - 3.4 + j * 4.6, 1.9, 38, 1.9, stone); spire(x + i * 4.6, Y + 38, F - 3.4 + j * 4.6, 2.5, 6, stone); spire(x + i * 4.6, Y + 47, F - 3.4 + j * 4.6, 1.6, 6.5, stone); }
    for (let i = 0; i < 4; i++) { box(k * 22, Y, F - 13 - i * 8.5, 2, 19, 2.6, [0.18, 0.165, 0.145]); spire(k * 22, Y + 19, F - 13 - i * 8.5, 2.9, 6, stone); }
  }
  for (const [x, w, h] of [[0, 5.4, 7.4], [-6.4, 3.2, 5.2], [6.4, 3.2, 5.2]] as const) box(x, Y, F + 1.9, w, h, 0.3, [0.03, 0.026, 0.026]);
  const rose: P3 = [0, Y + 25, F + 0.2], ring = (r: number, a: number, d = 0): P3 => [rose[0] + Math.sin(a) * r, rose[1] + Math.cos(a) * r, rose[2] + d];
  shape.patch(28, 1, (u, v) => ring(v ? 7.1 : 8.4, u * 6.2832, 0.1), flat, { tint: [0.3, 0.275, 0.24] });
  const first = shape.positions.length / 3;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 6.2832, half = 0.215, n: P3 = [0, 0, 1], blue = i % 2 ? 1 : 0.72, tint: P3 = [0.4 * blue, 0.6 * blue, 0.95 * blue];
    const [p, q, r, s, t] = [ring(1.9, a - half * 0.5), ring(1.9, a + half * 0.5), ring(5.7, a + half), ring(6.7, a), ring(5.7, a - half)].map(v => point(v, n, tint)) as [number, number, number, number, number];
    shape.tri(q, p, s); shape.tri(p, t, s); shape.tri(q, s, r);
  }
  const core = Array.from({ length: 13 }, (_, i) => point(i ? ring(1.35, ((i - 1) / 12) * 6.2832) : ring(0, 0), [0, 0, 1], [0.7, 0.85, 1]));
  for (let i = 1; i <= 12; i++) shape.tri(core[0]!, core[(i % 12) + 1]!, core[i]!);
  for (let i = first; i < shape.positions.length / 3; i++) glow.set(i, 1);

  for (let i = 0; i < shape.positions.length / 3; i++) shape.colors[i * 4 + 3] = glow.get(i) ?? 0;
  return shape;
}

const VERTEX = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec2 uv; attribute vec4 color;
uniform mat4 world; uniform mat4 viewProjection; uniform float shown[16]; varying vec3 vWorld; varying vec3 vNormal; varying vec4 vColor;
void main() {
  vWorld = position; vNormal = normal; vColor = color;
  gl_Position = viewProjection * world * vec4(position, 1.0);
  if (shown[int(uv.x + 0.5)] < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const FRAGMENT = `precision highp float;
varying vec3 vWorld; varying vec3 vNormal; varying vec4 vColor;
uniform vec3 eye; uniform vec3 sunDir; uniform vec3 sun; uniform vec3 sky; uniform vec3 bounce; uniform vec3 haze; uniform vec3 hazeSun; uniform vec4 veil; uniform vec2 glow;
void main() {
  vec3 n = normalize(vNormal), d = vWorld - eye; float reach = length(d); d /= reach;
  vec3 c = vColor.rgb * (sun * max(dot(n, sunDir), 0.0) + mix(bounce, sky, n.y * 0.5 + 0.5));
  float pane = step(0.4, vColor.a) * (1.0 - step(0.75, vColor.a)), rose = step(0.75, vColor.a);
  c = mix(c, vColor.rgb * glow.x, pane); c = mix(c, vColor.rgb * glow.y, rose);
  float low = exp(-max(vWorld.y - veil.z, 0.0) * veil.w), f = 1.0 - exp(-reach * veil.x - reach * veil.y * low);
  f *= 1.0 - 0.6 * rose - 0.55 * pane;
  gl_FragColor = vec4(mix(c, mix(haze, hazeSun, pow(max(dot(d, sunDir), 0.0), 4.0)), f), 1.0);
}`;

export interface Horizon {
  readonly mesh: Mesh;
  /** Montre ou efface la silhouette d'une zone. */
  show(id: ZoneId, on: boolean): void;
  update(eye: { x: number; y: number; z: number }): void;
  weather(now: Weather['now']): void;
}

export function createHorizon(scene: Scene): Horizon {
  const mesh = toMesh(buildHorizon(), scene, 'horizon'), shown = new Array<number>(16).fill(1);
  const material = new ShaderMaterial('horizon', scene, { vertexSource: VERTEX, fragmentSource: FRAGMENT }, { attributes: ['position', 'normal', 'uv', 'color'], uniforms: ['world', 'viewProjection', 'shown', 'eye', 'sunDir', 'sun', 'sky', 'bounce', 'haze', 'hazeSun', 'veil', 'glow'] });
  material.backFaceCulling = false;
  material.setFloats('shown', shown);
  mesh.material = material;
  mesh.receiveShadows = false;
  mesh.alwaysSelectAsActiveMesh = true;
  return {
    mesh,
    show(id, on) {
      shown[rank(id)] = on ? 1 : 0;
    },
    update(eye) {
      material.setVector3('eye', eye as never);
    },
    weather(now) {
      const list = (v: Float32Array) => v as unknown as number[];
      material.setArray3('sunDir', list(now.farAim)); material.setArray3('sun', list(now.farSun)); material.setArray3('sky', list(now.farSky)); material.setArray3('bounce', list(now.farBounce));
      material.setArray3('haze', list(now.farHaze)); material.setArray3('hazeSun', list(now.farHazeSun)); material.setArray4('veil', list(now.veil)); material.setArray2('glow', list(now.lamps));
    },
  };
}
