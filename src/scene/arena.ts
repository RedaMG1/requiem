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
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem';
import '@babylonjs/core/Particles/particleSystemComponent';
import { Scene } from '@babylonjs/core/scene';
import { createRng, type Rng } from '../core/rng';
import type { Pane } from '../map/glow';
import { COLUMN_X, COLUMN_Z, createGlass, createNave, type Masonry } from './nave';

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
  ambient: 1.7, sky: new Color3(0.27, 0.29, 0.44), ground: new Color3(0.24, 0.13, 0.08), back: 1, key: 1, lamps: 1,
  fog: new Color3(0.03, 0.022, 0.026), density: 0.034, clear: new Color3(0.012, 0.009, 0.012), exposure: 1.7,
};

export interface Arena {
  /** Tout ce qui n'existe que dans la nef. */
  readonly decor: readonly AbstractMesh[];
  setMood(mood: Mood): void;
  readonly shadows: ShadowGenerator;
  /** Décor lointain, pour les reflets du sol et du métal. */
  readonly backdrop: readonly Mesh[];
  readonly stones: readonly Mesh[];
  /** Les vitraux qui réchauffent la pierre. */
  readonly panes: readonly Pane[];
  /** Ajuste la lumière aux bougies encore allumées. */
  update(glow: number, dawn: number, nowMs: number): void;
}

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

/** Les verres de la rosace : de la glace, du gris, un peu de brume, et quelques éclats d'ambre au cœur. */
const ICE = ['#c9dbe6', '#b4cad8', '#a2bccd', '#bfd0d8', '#93afc2', '#dbe7ec', '#adc3d1'];
const EMBER = ['#d9a25c', '#c58644'];

/** Rosace du fond, dessinée par le code : douze pétales de verres pâles, sertis de plomb. */
export function createRoseWindow(scene: Scene): Mesh {
  const size = 1024;
  const texture = new DynamicTexture('rose', { width: size, height: size }, scene, true);
  const ctx = texture.getContext() as unknown as CanvasRenderingContext2D;
  const c = size / 2, rng = createRng(417);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, size, size);
  /** Une baie de pierre, remplie de petits verres. `warm` : la part d'ambre. */
  const pane = (outline: () => void, [x0, y0, x1, y1]: readonly [number, number, number, number], piece: number, warm: number) => {
    ctx.save();
    ctx.beginPath();
    outline();
    ctx.clip();
    ctx.strokeStyle = '#04070a';
    ctx.lineWidth = 3.5;
    const [half, tall] = [piece / 2, piece * 0.8];
    for (let y = y0, row = 0; y < y1 + tall; y += tall, row++) for (let x = x0 + (row % 2 ? half : 0); x < x1 + half; x += piece) {
      const list = rng.next() < warm ? EMBER : ICE;
      ctx.beginPath();
      ctx.moveTo(x, y - tall);
      ctx.lineTo(x + half, y);
      ctx.lineTo(x, y + tall);
      ctx.lineTo(x - half, y);
      ctx.closePath();
      ctx.fillStyle = list[Math.floor(rng.next() * list.length)]!;
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  };
  pane(() => ctx.arc(c, c, 62, 0, 7), [c - 64, c - 64, c + 64, c + 64], 30, 0.55);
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
    }, [c - 66, c - 316, c + 66, c - 80], 34, 0.07);
    ctx.rotate(0);
    ctx.restore();
    for (const [a, reach, radius, piece] of [[(i * Math.PI) / 6 + Math.PI / 12, 372, 62, 32], [(i * Math.PI) / 6, 414, 26, 22]] as const) {
      const [x, y] = [c + Math.sin(a) * reach, c - Math.cos(a) * reach];
      pane(() => ctx.arc(x, y, radius, 0, 7), [x - radius, y - radius, x + radius, y + radius], piece, 0.1);
    }
  }
  // La lumière vient du milieu et faiblit vers le bord.
  const fade = ctx.createRadialGradient(c, c, 60, c, c, c * 0.88);
  fade.addColorStop(0, 'rgba(8,16,24,0)');
  fade.addColorStop(0.5, 'rgba(8,16,24,0.1)');
  fade.addColorStop(1, 'rgba(8,16,24,0.55)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, size, size);
  texture.update(false);

  const material = new StandardMaterial('rose', scene);
  material.disableLighting = true;
  material.emissiveTexture = texture;
  material.emissiveColor = Color3.Black();
  texture.level = 1.4;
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

export function createArena(scene: Scene, masonry: Masonry): Arena {
  scene.clearColor = new Color4(0.012, 0.009, 0.012, 1);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.034;
  scene.fogColor = new Color3(0.03, 0.022, 0.026);

  const nave = createNave(scene, masonry);
  const rose = createRoseWindow(scene);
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
  const { stones, glass, floor } = nave;
  for (const mesh of stones) mesh.receiveShadows = true;
  glass.material = createGlass(scene);

  const lamps = [new Vector3(-5.6, 1.3, 2.4), new Vector3(5.6, 1.3, 2.4), new Vector3(0, 1.6, -7.5)].map((at, i) => {
    const lamp = new PointLight(`lamp${i}`, at, scene);
    lamp.diffuse = new Color3(1, 0.47, 0.17);
    lamp.range = 15;
    return lamp;
  });

  let mood = NAVE;
  return {
    shadows,
    decor: [...stones, rose, glass, ...air],
    setMood(next) {
      mood = next;
      ambient.diffuse = next.sky;
      ambient.groundColor = next.ground;
      scene.fogColor = next.fog;
      scene.fogDensity = next.density;
      scene.clearColor = new Color4(next.clear.r, next.clear.g, next.clear.b, 1);
    },
    backdrop: [rose, glass, ...stones.filter(mesh => mesh !== floor)],
    stones,
    panes: nave.panes,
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
