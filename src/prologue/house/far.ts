import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import type { Scene } from '@babylonjs/core/scene';
import { MINSTER } from './layout';
import { clamp, lerp, type P3, Shape, smooth, unit, wobble } from './shape';
import { pathAt } from './yard';

/** Relief de la vallée, loin derrière la clôture. */
function land(x: number, z: number): number {
  const away = Math.hypot(x, z + 9), hills = smooth(230, 430, away) * (25 + wobble(x * 0.0065, 3, z * 0.0065) * 27) + smooth(60, 160, away) * wobble(x * 0.0105, 1, z * 0.0105) * 6;
  const knoll = 13 * Math.exp(-((Math.hypot(x - MINSTER.x, z - MINSTER.z) / 44) ** 2));
  return -3 - smooth(22, 120, away) * 18 + hills * (z < 0 ? 1 : 0.6) + knoll;
}

/** Collines, champs, haies, la ville et la cathédrale : un seul dessin, sans lumière du moteur. */
export function buildFar(): Shape {
  const shape = new Shape(71), rings = 18, spokes = 54;
  /** L'opacité des sommets porte la lumière propre : 0,5 pour une fenêtre, 1 pour la rosace. */
  const glow: number[] = [];
  const paint = (look: P3) => ({ tint: look });
  const roadAt = (z: number) => (z > -60 ? pathAt(z) : lerp(pathAt(-60), MINSTER.x, smooth(-60, -205, z)) + Math.sin(z * 0.055) * 11 * smooth(-60, -90, z) * smooth(-205, -170, z));
  shape.patch(spokes, rings, (u, v) => { const a = u * Math.PI * 2, r = 25 + (v ** 1.7) * 470; const x = Math.sin(a) * r, z = -9 + Math.cos(a) * r; return [x, land(x, z) - (v === 0 ? 4 : 0), z]; }, () => [0, 0], (_, __, [x, , z]) => {
    // Parcelles d'automne : chaumes, labours, prés.
    const plot = wobble(Math.floor(x / 23 + wobble(x * 0.02, 1, z * 0.02) * 1.4) * 3.7 + 0.5, 1.5, Math.floor(z / 31 + wobble(x * 0.02, 5, z * 0.02)) * 2.9 + 0.5), wood = smooth(0.1, 0.5, wobble(x * 0.022, 8, z * 0.022)) * smooth(110, 260, Math.hypot(x, z));
    const fade = 0.7 * smooth(80, 165, Math.hypot(x, z)), raw: P3 = plot > 0.25 ? [0.2, 0.15, 0.075] : plot > -0.15 ? [0.105, 0.115, 0.045] : [0.09, 0.062, 0.038], field: P3 = [lerp(raw[0], 0.11, fade), lerp(raw[1], 0.1, fade), lerp(raw[2], 0.048, fade)], k = 0.9 + wobble(x * 0.1, 2, z * 0.1) * 0.2 * (1 - fade);
    return paint([lerp(field[0], 0.045, wood) * k, lerp(field[1], 0.05, wood) * k, lerp(field[2], 0.024, wood) * k]);
  });
  // Le chemin, clair, jusqu'à la ville.
  shape.patch(1, 44, (u, v) => { const z = lerp(-34, -214, v), x = roadAt(z) + (u - 0.5) * lerp(1.8, 3.4, v); return [x, land(x, z) + 0.35 + v * 0.3, z]; }, () => [0, 0], paint([0.15, 0.12, 0.08]));
  // Haies et bosquets : des boules sombres, posées en lignes.
  const bush = (x: number, z: number, r: number, tone: P3) => { const y = land(x, z); shape.patch(5, 2, (u, v) => { const a = -u * Math.PI * 2, b = v * 1.5, k = Math.cos(b) * r * (1 + wobble(x + a, b * 2, z) * 0.35); return [x + Math.cos(a) * k, y - 0.3 + Math.sin(b) * r * 1.15, z + Math.sin(a) * k]; }, () => [0, 0], (_, v) => paint([tone[0] * (0.55 + v * 0.6), tone[1] * (0.55 + v * 0.6), tone[2] * (0.55 + v * 0.6)])); };
  for (let i = 0; i < 52; i++) {
    const side = shape.random(-1, 1), z = -72 - shape.random() ** 1.2 * 145, x = i % 3 ? Math.round(side * 6) * 17 + wobble(z * 0.05, i % 5, 1) * 9 : roadAt(z) + (side > 0 ? 1 : -1) * shape.random(4, 8), autumn = shape.random();
    if (Math.hypot(x - MINSTER.x, z - MINSTER.z) < 34) continue;
    bush(x, z, shape.random(1.3, 3.1) * lerp(0.8, 1.35, clamp(-z / 200)), [lerp(0.05, 0.16, autumn), lerp(0.06, 0.085, autumn), 0.026]);
  }
  // Quelques arbres nus de silhouette près de la crête, pour cacher la jonction.
  for (const [x, z, r] of [[-27, -46, 2.2], [-34, -44, 2.7], [29, -50, 2.2]] as const) bush(x, z, r, [0.095, 0.075, 0.028]);
  const plain = shape.positions.length / 3;

  // La ville, serrée au pied de l'église.
  const block = (x: number, y: number, z: number, w: number, h: number, d: number, tone: P3, turn = 0) => shape.box([x, y + h / 2, z], [w, h, d], turn, { tint: tone });
  const ridge = (x: number, y: number, z: number, w: number, h: number, d: number, tone: P3, turn = 0) => {
    const c = Math.cos(turn), s = Math.sin(turn), at = (lx: number, ly: number, lz: number): P3 => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c], W = w / 2, D = d / 2, flat = [[0, 0], [0, 0], [0, 0], [0, 0]] as const, look = { tint: tone };
    shape.facet(at(-W, 0, D), at(W, 0, D), at(W, h, 0), at(-W, h, 0), [...flat], look);
    shape.facet(at(W, 0, -D), at(-W, 0, -D), at(-W, h, 0), at(W, h, 0), [...flat], look);
    for (const k of [-1, 1]) { const a = at(k * W, 0, k * -D), b = at(k * W, 0, k * D), t = at(k * W, h, 0), n: P3 = [k * c, 0, -k * s]; const ids = [a, b, t].map(p => shape.point(p, n, 0, 0, look)); shape.tri(ids[1]!, ids[0]!, ids[2]!); }
  };
  const spire = (x: number, y: number, z: number, w: number, h: number, tone: P3) => { const W = w / 2; for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2, p = (s: number): P3 => { const lx = s * W, lz = W; return [x + lx * Math.cos(a) + lz * Math.sin(a), y, z - lx * Math.sin(a) + lz * Math.cos(a)]; }, n = unit([Math.sin(a), 0.2, Math.cos(a)]); const ids = [p(-1), p(1), [x, y + h, z] as P3].map(q => shape.point(q, n, 0, 0, { tint: tone })); shape.tri(ids[0]!, ids[1]!, ids[2]!); } };
  const stone: P3 = [0.185, 0.16, 0.13], slate: P3 = [0.075, 0.08, 0.095];
  const { x: X, z: Z } = MINSTER, Y = land(X, Z) - 1;
  const homes: [x: number, y: number, z: number, w: number, d: number, turn: number][] = [];
  for (let i = 0; i < 46; i++) {
    const a = shape.random(0, 6.28), r = 11 + shape.random() ** 0.8 * 27, x = X + Math.cos(a) * r * 1.35, z = Z + 9 + Math.sin(a) * r * 0.85;
    if (Math.abs(x - X) < 9 && z < Z + 12) continue;
    const w = shape.random(3, 5.4), h = shape.random(2.4, 4.6), d = shape.random(2.8, 4.2), t = shape.random(-0.4, 0.4) + (i % 2 ? 1.57 : 0), y = land(x, z) - 0.5, tone = shape.random(0.7, 1.1), warm = shape.random();
    homes.push([x, y, z, w, d, t]);
    block(x, y, z, w, h, d, [lerp(0.2, 0.3, warm) * tone, lerp(0.17, 0.24, warm) * tone, lerp(0.14, 0.17, warm) * tone], t);
    ridge(x, y + h, z, w + 0.5, h * 0.75, d + 0.6, [lerp(0.09, 0.15, warm) * tone, lerp(0.075, 0.075, warm) * tone, lerp(0.075, 0.05, warm) * tone], t);
  }
  // La cathédrale : deux tours inégales, le vaisseau, la rosace tournée vers la maison.
  const front = Z + 9, trim: P3 = [0.25, 0.22, 0.18];
  block(X, Y, Z - 6, 9, 17, 26, stone); ridge(X, Y + 17, Z - 6, 26.4, 7, 9.6, slate, Math.PI / 2);
  block(X, Y, front - 0.6, 8, 19.5, 2, stone); ridge(X, Y + 19.5, front - 0.6, 2, 5.4, 8, stone, Math.PI / 2);
  for (const s of [-1, 1]) {
    const x = X + s * 6.3, h = s < 0 ? 27 : 25;
    block(x, Y, front - 2.4, 5, h, 5, stone);
    for (const [y, k] of [[8, 5.6], [18, 5.5], [h, 5.7]] as const) block(x, Y + y, front - 2.4, k, 0.5, k, trim);
    for (const k of [-0.95, 0.95]) for (const [y, tall] of [[10, 5.6], [19.6, 4.6]] as const) block(x + k, Y + y, front + 0.12, 0.9, tall, 0.14, [0.02, 0.022, 0.03]);
    spire(x, Y + h + 0.4, front - 2.4, 5.2, s < 0 ? 15 : 8.5, slate);
    for (const [i, j] of [[-1, 1], [1, 1], [-1, -1], [1, -1]] as const) spire(x + i * 2.4, Y + h + 0.4, front - 2.4 + j * 2.4, 0.9, 3.4, stone);
    for (let i = 0; i < 4; i++) block(X + s * 6.6, Y, Z - 2 - i * 4.6, 4, 9.5, 0.9, [0.18, 0.165, 0.145]);
  }
  for (const [x, w, h] of [[0, 2.4, 4.4], [-6.3, 1.7, 3.2], [6.3, 1.7, 3.2]] as const) block(X + x, Y, front + 0.4, w, h, 0.3, [0.03, 0.026, 0.026]);
  for (let i = 0; i < shape.positions.length / 3; i++) glow.push(0);

  // Rosace : douze pétales de verre dans un cercle de pierre.
  const rose: P3 = [X, Y + 13.4, front + 0.5], ring = (radius: number, a: number, d = 0): P3 => [rose[0] + Math.sin(a) * radius, rose[1] + Math.cos(a) * radius, rose[2] + d];
  shape.patch(24, 1, (u, v) => ring(v ? 2.75 : 3.35, u * 6.2832, 0.12), () => [0, 0], paint([0.3, 0.275, 0.24]));
  while (glow.length < shape.positions.length / 3) glow.push(0);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 6.2832, half = 0.21, n: P3 = [0, 0, 1], blue = i % 2 ? 1 : 0.72;
    const ids = [ring(0.72, a - half * 0.5, 0.1), ring(0.72, a + half * 0.5, 0.1), ring(2.2, a + half, 0.1), ring(2.62, a, 0.1), ring(2.2, a - half, 0.1)].map(p => shape.point(p, n, 0, 0, { tint: [0.4 * blue, 0.6 * blue, 0.95 * blue] }));
    shape.tri(ids[1]!, ids[0]!, ids[3]!); shape.tri(ids[0]!, ids[4]!, ids[3]!); shape.tri(ids[1]!, ids[3]!, ids[2]!);
  }
  const core = Array.from({ length: 13 }, (_, i) => shape.point(i ? ring(0.5, ((i - 1) / 12) * 6.2832, 0.1) : ring(0, 0, 0.1), [0, 0, 1], 0, 0, { tint: [0.7, 0.85, 1] }));
  for (let i = 1; i <= 12; i++) shape.tri(core[0]!, core[(i % 12) + 1]!, core[i]!);
  while (glow.length < shape.positions.length / 3) glow.push(1);

  // Quelques fenêtres : la nuit, on sait qu'il y a des gens là-bas.
  for (const [x, y, z, w, d, turn] of homes) {
    if (shape.random() < 0.35) continue;
    const c = Math.cos(turn), k = Math.sin(turn), front = Math.abs(c) > 0.7, out = (front ? d : w) / 2 + 0.06, n = front ? Math.sign(c) : -Math.sign(k), lx = front ? 0 : n * out, lz = front ? n * out : 0, off = shape.random(-0.8, 0.8);
    const cx = x + lx * c + lz * k + off * (front ? c : k) * (front ? 1 : -n) * 0.6, cz = z - lx * k + lz * c;
    shape.facet([cx - 0.24, y + 1.2, cz + 0.12], [cx + 0.24, y + 1.2, cz + 0.12], [cx + 0.24, y + 2, cz + 0.12], [cx - 0.24, y + 2, cz + 0.12], [[0, 0], [0, 0], [0, 0], [0, 0]], { tint: [1, 0.5, 0.18] });
  }
  while (glow.length < shape.positions.length / 3) glow.push(0.5);
  glow.forEach((g, i) => { shape.colors[i * 4 + 3] = i < plain ? 0 : g; });
  return shape;
}

const VERTEX = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec4 color;
uniform mat4 viewProjection; uniform vec3 eye; varying vec3 vWorld; varying vec3 vNormal; varying vec4 vColor;
void main() {
  vWorld = position; vNormal = normal; vColor = color;
  gl_Position = viewProjection * vec4(position, 1.0);
  // Toujours derrière la cour, et jamais coupé par la limite de vue de la caméra.
  gl_Position.z = gl_Position.w * mix(0.9995, 0.99996, clamp(distance(position, eye) / 700.0, 0.0, 1.0));
}`;
const FRAGMENT = `precision highp float;
varying vec3 vWorld; varying vec3 vNormal; varying vec4 vColor;
uniform vec3 eye; uniform vec3 sunDir; uniform vec3 sun; uniform vec3 sky; uniform vec3 bounce; uniform vec3 haze; uniform vec3 hazeSun; uniform vec4 veil; uniform vec2 glow;
void main() {
  vec3 n = normalize(vNormal), d = vWorld - eye; float reach = length(d); d /= reach;
  vec3 c = vColor.rgb * (sun * max(dot(n, sunDir), 0.0) + mix(bounce, sky, n.y * 0.5 + 0.5));
  float pane = step(0.4, vColor.a) * (1.0 - step(0.75, vColor.a)), rose = step(0.75, vColor.a);
  c = mix(c, vColor.rgb * glow.x, pane); c = mix(c, vColor.rgb * glow.y, rose);
  // Brume : plus dense au fond de la vallée et vers le soleil.
  float low = exp(-max(vWorld.y - veil.z, 0.0) * veil.w), f = 1.0 - exp(-reach * veil.x - reach * veil.y * low);
  f *= 1.0 - 0.6 * rose - 0.55 * pane;
  gl_FragColor = vec4(mix(c, mix(haze, hazeSun, pow(max(dot(d, sunDir), 0.0), 4.0)), f), 1.0);
}`;

export function createFarMaterial(scene: Scene): ShaderMaterial {
  const material = new ShaderMaterial('house-far', scene, { vertexSource: VERTEX, fragmentSource: FRAGMENT }, {
    attributes: ['position', 'normal', 'color'], uniforms: ['viewProjection', 'eye', 'sunDir', 'sun', 'sky', 'bounce', 'haze', 'hazeSun', 'veil', 'glow'],
  });
  material.backFaceCulling = false;
  return material;
}
