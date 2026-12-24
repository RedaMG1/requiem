import { Constants } from '@babylonjs/core/Engines/constants';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { SpotLight } from '@babylonjs/core/Lights/spotLight';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateLathe } from '@babylonjs/core/Meshes/Builders/latheBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem';
import '@babylonjs/core/Particles/particleSystemComponent';
import { Scene } from '@babylonjs/core/scene';
import { createRng, type Rng } from '../core/rng';
import { loadModel, setSurface } from './actor';
import { createMaterial } from './materials';

/** Lumière et air d'un décor. Les facteurs se comparent à ceux de la nef. */
export interface Mood {
  ambient: number;
  sky: Color3;
  ground: Color3;
  back: number;
  key: number;
  lamps: number;
  fog: Color3;
  density: number;
  clear: Color3;
  exposure: number;
}
export const NAVE: Mood = {
  ambient: 1, sky: new Color3(0.3, 0.27, 0.34), ground: new Color3(0.22, 0.12, 0.07), back: 1, key: 1, lamps: 1,
  fog: new Color3(0.03, 0.022, 0.026), density: 0.034, clear: new Color3(0.012, 0.009, 0.012), exposure: 1.45,
};

export interface Arena {
  /** Tout ce qui n'existe que dans la nef. */
  readonly decor: readonly AbstractMesh[];
  setMood(mood: Mood): void;
  readonly shadows: ShadowGenerator;
  /** Décor lointain, pour les reflets du sol et du métal. */
  readonly backdrop: readonly Mesh[];
  readonly stones: readonly Mesh[];
  /** Ajuste la lumière aux bougies encore allumées. */
  update(glow: number, dawn: number, nowMs: number): void;
}

interface Placement {
  x: number;
  y?: number;
  z: number;
  turn?: number;
  scale?: number;
}

const COLUMN_X = 7.4;
const COLUMN_Z = [7, 2, -3, -8, -13];

/** Emplacements des bougies : au pied des colonnes, puis le long de l'allée. */
export function candleSpots(count: number, rng: Rng): Vector3[] {
  const spots: Vector3[] = [];
  const free = (x: number, z: number) => spots.every(s => Math.hypot(s.x - x, s.z - z) > 0.36);
  const centers = COLUMN_Z.flatMap(z => [-1, 1].map(side => ({ x: side * (COLUMN_X - 1.3), z: z + 0.4 })));
  for (let guard = 0; spots.length < count && guard < 20000; guard++) {
    const clustered = spots.length < count * 0.8;
    const center = centers[Math.floor(rng.next() * centers.length)]!;
    const angle = rng.next() * Math.PI * 2;
    const reach = Math.sqrt(rng.next()) * 1.5;
    const x = clustered ? center.x + Math.cos(angle) * reach : (rng.next() < 0.5 ? -1 : 1) * (4.4 + rng.next() * 1.6);
    const z = clustered ? center.z + Math.sin(angle) * reach : 6 - rng.next() * 20;
    if (Math.abs(x) > 4.2 && free(x, z)) spots.push(new Vector3(x, 0.02, z));
  }
  return spots;
}

/** Copie un modèle en instances : un seul dessin par matériau, quel que soit le nombre. */
async function scatter(scene: Scene, model: string, places: readonly Placement[], tint: Color3): Promise<Mesh[]> {
  const container = await loadModel(scene, model);
  const meshes = container.meshes.filter(m => m.getTotalVertices() > 0) as Mesh[];
  setSurface(meshes, tint, { metallic: 0, roughness: 0.95 });
  for (const mesh of meshes) {
    const local = mesh.computeWorldMatrix(true).clone();
    mesh.parent = null;
    mesh.position.setAll(0);
    mesh.rotationQuaternion = Quaternion.Identity();
    mesh.scaling.setAll(1);
    const matrices = new Float32Array(places.length * 16);
    places.forEach((p, i) => {
      const world = Matrix.Compose(
        new Vector3(1, 1, 1).scale(p.scale ?? 1),
        Quaternion.RotationAxis(Vector3.Up(), p.turn ?? 0),
        new Vector3(p.x, p.y ?? 0, p.z),
      );
      local.multiply(world).copyToArray(matrices, i * 16);
    });
    mesh.thinInstanceSetBuffer('matrix', matrices, 16, true);
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.isPickable = false;
  }
  return meshes;
}

/** Rosace du fond, dessinée par le code : verre pâle, plombs noirs. */
export function createRoseWindow(scene: Scene): Mesh {
  const size = 1024;
  const texture = new DynamicTexture('rose', { width: size, height: size }, scene, true);
  const ctx = texture.getContext() as unknown as CanvasRenderingContext2D;
  const c = size / 2;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, size, size);
  const glass = ctx.createRadialGradient(c, c, 0, c, c, c);
  glass.addColorStop(0, '#dfeaf2');
  glass.addColorStop(0.45, '#8fa9bd');
  glass.addColorStop(1, '#2c4256');
  const pane = (draw: () => void) => {
    ctx.beginPath();
    draw();
    ctx.fillStyle = glass;
    ctx.fill();
  };
  pane(() => ctx.arc(c, c, 62, 0, 7));
  for (let i = 0; i < 12; i++) {
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate((i * Math.PI) / 6);
    ctx.translate(-c, -c);
    pane(() => {
      ctx.moveTo(c, c - 84);
      ctx.bezierCurveTo(c + 40, c - 130, c + 62, c - 210, c + 44, c - 268);
      ctx.arc(c, c - 268, 44, 0, Math.PI, true);
      ctx.bezierCurveTo(c - 62, c - 210, c - 40, c - 130, c, c - 84);
    });
    ctx.rotate(0);
    ctx.restore();
    const a = (i * Math.PI) / 6 + Math.PI / 12;
    pane(() => ctx.arc(c + Math.sin(a) * 372, c - Math.cos(a) * 372, 62, 0, 7));
    const b = (i * Math.PI) / 6;
    pane(() => ctx.arc(c + Math.sin(b) * 414, c - Math.cos(b) * 414, 26, 0, 7));
  }
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 7;
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12 + 0.05;
    ctx.beginPath();
    ctx.moveTo(c + Math.sin(a) * 60, c - Math.cos(a) * 60);
    ctx.lineTo(c + Math.sin(a) * 470, c - Math.cos(a) * 470);
    ctx.stroke();
  }
  texture.update(false);

  const material = new StandardMaterial('rose', scene);
  material.disableLighting = true;
  material.emissiveTexture = texture;
  material.emissiveColor = Color3.Black();
  texture.level = 1.25;
  material.alphaMode = Constants.ALPHA_ADD;
  material.alpha = 0.999;
  material.fogEnabled = false;
  material.backFaceCulling = false;
  const plane = CreatePlane('rose', { size: 15 }, scene);
  plane.position.set(0, 10.4, -20);
  plane.material = material;

  plane.freezeWorldMatrix();
  return plane;
}

/** Rais de lumière pâle, de la rosace jusqu’au sol de la nef. Un seul dessin. Rend de quoi les faire vivre. */
export function createShafts(scene: Scene, rng: Rng): (dawn: number, nowMs: number) => void {
  const texture = new DynamicTexture('shaft', { width: 32, height: 256 }, scene, true);
  const ctx = texture.getContext() as unknown as CanvasRenderingContext2D;
  for (let x = 0; x < 32; x++) {
    const side = Math.sin((x / 31) * Math.PI) ** 2;
    const fade = ctx.createLinearGradient(0, 0, 0, 256);
    for (const [at, strength] of [[0, 0], [0.12, 0.75], [0.3, 1], [0.7, 0.4], [1, 0]] as const) fade.addColorStop(at, `rgba(150,182,210,${strength * side})`);
    ctx.fillStyle = fade;
    ctx.fillRect(x, 0, 1, 256);
  }
  texture.hasAlpha = true;
  texture.update(true);

  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const COUNT = 9;
  for (let i = 0; i < COUNT; i++) {
    const x = ((i + 0.5) / COUNT - 0.5) * 11 + (rng.next() - 0.5) * 0.9;
    const top = { x, y: 9.2 + Math.cos(x * 0.24) * 2.6, z: -19, half: 0.35 + rng.next() * 0.3 };
    const foot = { x: x * 1.35 + (rng.next() - 0.5) * 1.6, y: -0.4, z: -1 + rng.next() * 6, half: 0.9 + rng.next() * 0.9 };
    const first = positions.length / 3;
    for (const [end, v] of [[top, 1], [foot, 0]] as const) {
      positions.push(end.x - end.half, end.y, end.z, end.x + end.half, end.y, end.z);
      uvs.push(0, v, 1, v);
    }
    const strength = 0.45 + rng.next() * 0.55;
    for (let k = 0; k < 4; k++) colors.push(1, 1, 1, strength);
    indices.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
  }
  const data = new VertexData();
  Object.assign(data, { positions, colors, uvs, indices });
  const mesh = new Mesh('shafts', scene);
  data.applyToMesh(mesh);
  mesh.hasVertexAlpha = true;
  mesh.isPickable = false;
  mesh.freezeWorldMatrix();
  const material = new StandardMaterial('shafts', scene);
  material.disableLighting = true;
  material.emissiveTexture = texture;
  material.opacityTexture = texture;
  material.emissiveColor = Color3.Black();
  material.alphaMode = Constants.ALPHA_ADD;
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.fogEnabled = false;
  mesh.material = material;
  return (dawn, nowMs) => {
    material.alpha = 0.3 + 0.38 * dawn + 0.05 * Math.sin(nowMs * 0.00037) + 0.03 * Math.sin(nowMs * 0.00091 + 2);
  };
}

/** Hautes lancettes des bas-côtés, entre les colonnes : de la profondeur là où il n'y avait que du noir. */
function createLancets(scene: Scene): Mesh {
  const [width, height] = [256, 768];
  const texture = new DynamicTexture('lancet', { width, height }, scene, true);
  const ctx = texture.getContext() as unknown as CanvasRenderingContext2D;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, width, height);
  const outline = (inset: number) => {
    const left = 18 + inset, right = width - 18 - inset, spring = 210;
    ctx.beginPath();
    ctx.moveTo(left, height - 14 - inset);
    ctx.lineTo(left, spring);
    ctx.quadraticCurveTo(left + 4, 74 + inset, width / 2, 14 + inset * 1.6);
    ctx.quadraticCurveTo(right - 4, 74 + inset, right, spring);
    ctx.lineTo(right, height - 14 - inset);
    ctx.closePath();
  };
  const glass = ctx.createLinearGradient(0, 0, 0, height);
  glass.addColorStop(0, '#9db9cd');
  glass.addColorStop(0.5, '#54718a');
  glass.addColorStop(1, '#1b2b3a');
  outline(0);
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.save();
  outline(6);
  ctx.clip();
  // Quelques losanges plus sombres, comme du verre remplacé au fil des siècles.
  const step = 44;
  for (let row = -1; row * step < height + step; row++) {
    for (let col = -1; col * step < width + step; col++) {
      const pick = (row * 7 + col * 13 + 91) % 11;
      if (pick > 3) continue;
      const x = col * step + (row % 2 ? step / 2 : 0), y = row * step;
      ctx.beginPath();
      ctx.moveTo(x, y - step);
      ctx.lineTo(x + step / 2, y);
      ctx.lineTo(x, y + step);
      ctx.lineTo(x - step / 2, y);
      ctx.fillStyle = ['#0b131bb0', '#c7d9e455', '#0b131b80', '#7a3a2f55'][pick]!;
      ctx.fill();
    }
  }
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  for (let i = -20; i < 40; i++) {
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step + height / 2, height);
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step - height / 2, height);
  }
  ctx.stroke();
  ctx.restore();
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.moveTo(width / 2, 60);
  ctx.lineTo(width / 2, height);
  for (const y of [270, 440, 610]) { ctx.moveTo(18, y); ctx.lineTo(width - 18, y); }
  ctx.stroke();
  texture.update(true);
  texture.level = 0.5;
  const material = new StandardMaterial('lancet', scene);
  material.disableLighting = true;
  material.emissiveTexture = texture;
  material.emissiveColor = Color3.Black();
  material.alphaMode = Constants.ALPHA_ADD;
  material.alpha = 0.999;
  material.backFaceCulling = false;
  material.fogEnabled = false;
  const mesh = CreatePlane('lancet', { width: 2.5, height: 7.5 }, scene);
  mesh.material = material;
  const places = COLUMN_Z.slice(1).flatMap((z, i) => [-1, 1].map(side => ({ side, z: (z + COLUMN_Z[i]!) / 2 })));
  const matrices = new Float32Array(places.length * 16);
  places.forEach(({ side, z }, i) =>
    Matrix.Compose(Vector3.One(), Quaternion.RotationAxis(Vector3.Up(), (side * Math.PI) / 2), new Vector3(side * 12.6, 6.4, z)).copyToArray(matrices, i * 16));
  mesh.thinInstanceSetBuffer('matrix', matrices, 16, true);
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.isPickable = false;
  return mesh;
}

function createDust(scene: Scene): void {
  const texture = new DynamicTexture('mote', { width: 32, height: 32 }, scene, false);
  const ctx = texture.getContext() as unknown as CanvasRenderingContext2D;
  const dot = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  dot.addColorStop(0, 'rgba(255,255,255,1)');
  dot.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = dot;
  ctx.fillRect(0, 0, 32, 32);
  texture.hasAlpha = true;
  texture.update();
  const dust = new ParticleSystem('dust', 160, scene);
  dust.particleTexture = texture;
  dust.emitter = new Vector3(0, 0, -2);
  dust.minEmitBox = new Vector3(-7, 0.2, -10);
  dust.maxEmitBox = new Vector3(7, 7, 9);
  dust.color1 = new Color4(1, 0.7, 0.4, 0.28);
  dust.color2 = new Color4(0.7, 0.8, 0.95, 0.18);
  dust.colorDead = new Color4(0, 0, 0, 0);
  dust.minSize = 0.015;
  dust.maxSize = 0.05;
  dust.minLifeTime = 6;
  dust.maxLifeTime = 14;
  dust.emitRate = 16;
  dust.blendMode = ParticleSystem.BLENDMODE_ADD;
  dust.gravity = new Vector3(0, 0.015, 0);
  dust.direction1 = new Vector3(-0.1, 0.05, -0.1);
  dust.direction2 = new Vector3(0.1, 0.14, 0.1);
  dust.minEmitPower = 0.2;
  dust.maxEmitPower = 0.6;
  dust.preWarmCycles = 600;
  dust.start();
}

/** Colonnes en faisceau et arcs brisés, de chaque côté de l'allée. */
function createNave(scene: Scene): Mesh[] {
  const stone = createMaterial(scene, 'stone', { color: new Color3(0.2, 0.175, 0.165), roughness: 0.94 });
  const HEIGHT = 9;
  const parts: Mesh[] = [];
  const profile = [[1.02, 0], [1.02, 0.32], [0.86, 0.42], [0.86, 0.72], [0.62, 0.98], [0.5, 1.15], [0.5, HEIGHT - 1], [0.62, HEIGHT - 0.8], [0.6, HEIGHT - 0.6], [0.92, HEIGHT - 0.1], [0.92, HEIGHT + 0.2]];
  const core = CreateLathe('core', { shape: profile.map(([x, y]) => new Vector3(x!, y!, 0)), tessellation: 16 }, scene);
  parts.push(core);
  for (let i = 0; i < 8; i++) {
    const shaft = CreateCylinder('shaft', { height: HEIGHT - 1.4, diameter: 0.26, tessellation: 8 }, scene);
    const angle = (i * Math.PI) / 4;
    shaft.position.set(Math.sin(angle) * 0.52, HEIGHT / 2 + 0.25, Math.cos(angle) * 0.52);
    parts.push(shaft);
  }
  const column = Mesh.MergeMeshes(parts, true, true)!;

  // Arc brisé entre deux colonnes : deux courbes qui se croisent au sommet.
  const span = Math.abs(COLUMN_Z[0]! - COLUMN_Z[1]!);
  const curve = (side: 1 | -1) =>
    Array.from({ length: 13 }, (_, i) => {
      const a = (i / 12) * 1.12;
      return new Vector3(0, HEIGHT + 0.1 + Math.sin(a) * span * 0.88, side * (span / 2 - (1 - Math.cos(a)) * span * 0.88));
    });
  const ribs = ([1, -1] as const).map(side => CreateTube('rib', { path: curve(side), radius: 0.3, tessellation: 8 }, scene));
  const arch = Mesh.MergeMeshes(ribs, true, true)!;

  const place = (mesh: Mesh, zs: readonly number[]) => {
    const spots = zs.flatMap(z => [-1, 1].map(side => Matrix.Translation(side * COLUMN_X, 0, z)));
    const matrices = new Float32Array(spots.length * 16);
    spots.forEach((m, i) => m.copyToArray(matrices, i * 16));
    mesh.thinInstanceSetBuffer('matrix', matrices, 16, true);
    mesh.material = stone;
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.isPickable = false;
    return mesh;
  };
  return [place(column, COLUMN_Z), place(arch, COLUMN_Z.slice(1).map((z, i) => (z + COLUMN_Z[i]!) / 2))];
}

export async function createArena(scene: Scene, rng: Rng): Promise<Arena> {
  scene.clearColor = new Color4(0.012, 0.009, 0.012, 1);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.034;
  scene.fogColor = new Color3(0.03, 0.022, 0.026);

  const floor: Placement[] = [];
  const cracked: Placement[] = [];
  for (let x = -3; x <= 3; x++) {
    for (let z = -6; z <= 4; z++) {
      const place = { x: x * 4, z: z * 4, turn: Math.floor(rng.next() * 4) * (Math.PI / 2) };
      (rng.next() < 0.32 && Math.abs(x) > 0 ? cracked : floor).push(place);
    }
  }
  const stone = new Color3(0.42, 0.38, 0.38);
  const [tiles, rocks] = await Promise.all([
    scatter(scene, 'floor_tile_large', floor, stone),
    scatter(scene, 'floor_tile_large_rocks', cracked, stone),
  ]);
  const nave = createNave(scene);
  const rose = createRoseWindow(scene);
  const lancets = createLancets(scene);
  const before = new Set<AbstractMesh>(scene.meshes);
  createDust(scene);
  const shine = createShafts(scene, createRng(12));
  const air = scene.meshes.filter(m => !before.has(m));

  const ambient = new HemisphericLight('ambient', new Vector3(0, 1, 0), scene);
  ambient.diffuse = new Color3(0.3, 0.27, 0.34);
  ambient.groundColor = new Color3(0.22, 0.12, 0.07);
  ambient.specular = Color3.Black();

  // Contre-jour froid venu de la rosace.
  const back = new DirectionalLight('back', new Vector3(0, -0.55, 1), scene);
  back.diffuse = new Color3(0.55, 0.72, 0.9);

  // Lumière principale, chaude et rasante. La seule à projeter des ombres.
  const key = new SpotLight('key', new Vector3(-8, 6.2, 9.5), new Vector3(0.72, -0.42, -0.9).normalize(), 1.25, 2, scene);
  key.diffuse = new Color3(1, 0.56, 0.26);
  key.shadowMinZ = 2;
  key.shadowMaxZ = 32;
  const shadows = new ShadowGenerator(1024, key);
  shadows.usePercentageCloserFiltering = true;
  shadows.bias = 0.002;
  shadows.normalBias = 0.02;
  shadows.darkness = 0.12;
  const stones = [...tiles, ...rocks, ...nave];
  for (const mesh of stones) {
    mesh.receiveShadows = true;
    mesh.freezeWorldMatrix();
  }

  const lamps = [new Vector3(-5.6, 1.3, 2.4), new Vector3(5.6, 1.3, 2.4), new Vector3(0, 1.6, -7.5)].map((at, i) => {
    const lamp = new PointLight(`lamp${i}`, at, scene);
    lamp.diffuse = new Color3(1, 0.47, 0.17);
    lamp.range = 15;
    return lamp;
  });

  let mood = NAVE;
  return {
    shadows,
    decor: [...stones, rose, lancets, ...air],
    setMood(next) {
      mood = next;
      ambient.diffuse = next.sky;
      ambient.groundColor = next.ground;
      scene.fogColor = next.fog;
      scene.fogDensity = next.density;
      scene.clearColor = new Color4(next.clear.r, next.clear.g, next.clear.b, 1);
    },
    backdrop: [rose, lancets, ...nave],
    stones,
    update(glow, dawn, nowMs) {
      const t = nowMs * 0.001;
      const flicker = (i: number) => 0.93 + 0.05 * Math.sin(t * 7.3 + i * 2) + 0.03 * Math.sin(t * 17.1 + i * 5);
      const warmth = 0.12 + 0.88 * glow;
      shine(dawn, nowMs);
      ambient.intensity = (0.32 + 0.22 * glow) * mood.ambient;
      back.intensity = (3.6 + 3.4 * dawn) * mood.back;
      key.intensity = 760 * warmth * flicker(0) * mood.key;
      lamps.forEach((lamp, i) => {
        lamp.intensity = (i === 2 ? 42 : 60) * warmth * flicker(i + 1) * mood.lamps;
      });
    },
  };
}
