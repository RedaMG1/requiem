import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import '@babylonjs/core/Cameras/Inputs/arcRotateCameraMouseWheelInput';
import { Engine } from '@babylonjs/core/Engines/engine';
import { Effect } from '@babylonjs/core/Materials/effect';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateCapsule } from '@babylonjs/core/Meshes/Builders/capsuleBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { createHouse, type Homestead } from '../prologue/house';
import type { FireId } from '../prologue/house/blaze';
import { floorAt } from '../prologue/stroll';
import type { MarkId, Mood, Side } from '../prologue/types';
import { createPipeline } from '../scene/engine';
import { createMaterial, rgb } from '../scene/materials';

/** Page d'essai de la maison : on tourne autour, on change d'heure, et `scripts/house-shots.mjs` la photographie. */
const canvas = document.querySelector('canvas')!, shooting = new URLSearchParams(location.search).has('shoot');
document.body.classList.toggle('shoot', shooting);
const engine = new Engine(canvas, false, { audioEngine: false, preserveDrawingBuffer: shooting });
Effect.PersistentMode = true;
const scene = new Scene(engine);
scene.useRightHandedSystem = true;
const camera = new ArcRotateCamera('camera', 0, 1.2, 8, new Vector3(0, 1.4, 0), scene);
Object.assign(camera, { minZ: 0.15, maxZ: 900, fov: 0.75, wheelDeltaPercentage: 0.02 });
createPipeline(scene);

// Des silhouettes à la taille des personnages, pour juger l'échelle.
const skin = createMaterial(scene, 'silhouette', { color: rgb(0.34, 0.28, 0.24), roughness: 0.85 });
skin.maxSimultaneousLights = 4;
const person = (tall: number, seated = false) => {
  const legs = seated ? 0.65 : tall * 0.5, body = CreateCapsule('body', { height: tall * 0.44, radius: tall * 0.095, tessellation: 14 }, scene), head = CreateSphere('head', { diameter: tall * 0.13, segments: 10 }, scene);
  body.position.y = legs + tall * 0.15;
  head.scaling.y = 1.25;
  head.position.y = legs + tall * 0.42;
  const parts = [body, head];
  for (const s of [-1, 1]) {
    const leg = CreateCapsule('leg', { height: tall * 0.52, radius: tall * 0.045, tessellation: 10 }, scene);
    if (seated) { leg.rotation.x = Math.PI / 2; leg.position.set(s * tall * 0.055, 0.72, tall * 0.13); } else leg.position.set(s * tall * 0.055, tall * 0.26, 0);
    parts.push(leg);
  }
  const mesh = Mesh.MergeMeshes(parts, true)!;
  mesh.material = skin;
  mesh.receiveShadows = true;
  mesh.setEnabled(false);
  return mesh;
};
const cast: Partial<Record<MarkId, Mesh>> = {};
const CAST: Partial<Record<MarkId, readonly [tall: number, seated?: boolean]>> = {
  duelBrother: [2.61], duelStranger: [2.6], tableBrother: [2.61, true], tableSister: [1.9, true], tableMother: [2.42, true], window: [2.42], hearth: [2.42], fence: [2.61], neighbour: [2.61], porch: [2.61],
  altar: [2.61], grate: [2.61], cellMother: [2.42], cellSister: [1.9],
};
for (const [id, [tall, seated]] of Object.entries(CAST) as [MarkId, readonly [number, boolean?]][]) cast[id] = person(tall, seated);

const started = performance.now(), house = (await createHouse(scene)) as Homestead, loadMs = performance.now() - started;
for (const [id, mesh] of Object.entries(cast) as [MarkId, Mesh][]) {
  const { x, z } = house.marks[id].position;
  mesh.position.set(x, floorAt(x, z), z);
  mesh.rotation.y = house.marks[id].facing;
}
house.cast(Object.values(cast));

export interface Shot {
  mood: Mood;
  from: [number, number, number];
  to: [number, number, number];
  fov?: number;
  cut?: Side[];
  people?: MarkId[];
  candle?: number;
  shutters?: number;
  tear?: number;
  /** Porte de la maison, et de la chambre. */
  door?: number;
  chamber?: number;
  fires?: Partial<Record<FireId, number>>;
  /** Où tombe la lumière du feu, et la petite flamme portée. */
  glow?: [number, number, number, number];
  lantern?: [number, number, number];
  gate?: number;
  /** Souffle la bougie juste avant la photo. */
  snuff?: boolean;
  /** Temps qui passe avant la photo. */
  settle?: number;
  now?: number;
}
const set = ({ mood, from, to, fov = 0.75, cut = [], people = [], candle, shutters, tear, door, chamber, fires = {}, glow, lantern, gate = 0, settle = 0, now = 5000, snuff = false }: Shot) => {
  house.setMood(mood);
  if (candle !== undefined) house.setCandle(candle);
  if (snuff) house.setCandle(0);
  if (shutters !== undefined) house.setShutters(shutters);
  if (tear !== undefined) house.tearRoof(tear);
  if (door !== undefined) house.setDoor(door);
  if (chamber !== undefined) house.setChamber(chamber);
  for (const [id, power] of Object.entries(fires) as [FireId, number][]) house.setFire(id, power);
  house.setGlow(glow ? { x: glow[0], y: glow[1], z: glow[2], power: glow[3] } : null);
  house.setLantern(lantern ? new Vector3(...lantern) : null);
  if (mood === 'church') { house.setGate(gate); house.candles.reset(); }
  house.follow(new Vector3(...to));
  house.setCut(cut);
  for (const [id, mesh] of Object.entries(cast) as [MarkId, Mesh][]) mesh.setEnabled(people.includes(id));
  camera.fov = fov;
  camera.setTarget(new Vector3(...to));
  camera.setPosition(new Vector3(...from));
  scene.render();
  if (settle) house.update(settle, now);
  house.update(16, now);
};
const render = () => {
  engine.beginFrame();
  scene.render();
  engine.endFrame();
};
Object.assign(window, { trial: { house, scene, engine, camera, loadMs, set, render } });

if (!shooting) {
  camera.attachControl(canvas, true);
  const nav = document.querySelector('nav')!, button = (text: string, act: () => void) => { const b = document.createElement('button'); b.textContent = text; b.onclick = act; nav.append(b); };
  button('Matin', () => { house.setMood('morning'); house.setDoor(1); });
  button('Nuit tombante', () => house.setMood('dusk'));
  button('Soir', () => { house.setMood('evening'); house.setCandle(1); });
  button('Feu', () => { house.setMood('fire'); house.setDoor(1); for (const id of ['room', 'house', 'street'] as const) house.setFire(id, 1); });
  button('Aube', () => { house.setMood('dawn'); house.setFire('ashes', 1); });
  button('Cathédrale', () => house.setMood('church'));
  let last = performance.now();
  engine.runRenderLoop(() => {
    const now = performance.now(), dt = Math.min(50, now - last);
    last = now;
    house.update(dt, now);
    scene.render();
  });
  addEventListener('resize', () => engine.resize());
}
document.body.dataset.ready = 'yes';
