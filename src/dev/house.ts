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
Object.assign(camera, { minZ: 0.15, maxZ: 60, fov: 0.75, wheelDeltaPercentage: 0.02 });
createPipeline(scene);

// Des silhouettes à la taille des personnages, pour juger l'échelle.
const skin = createMaterial(scene, 'silhouette', { color: rgb(0.34, 0.28, 0.24), roughness: 0.85 }), white = createMaterial(scene, 'mask', { color: rgb(0.75, 0.72, 0.68), roughness: 0.5 });
skin.maxSimultaneousLights = white.maxSimultaneousLights = 4;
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
  mesh.material = tall > 5 ? white : skin;
  mesh.receiveShadows = true;
  mesh.setEnabled(false);
  return mesh;
};
const cast: Partial<Record<MarkId, Mesh>> = {};
const TALL = { Brother: 2.61, Sister: 1.9, Mother: 2.42, Watcher: 7 } as const;
for (const scenery of ['lesson', 'table', 'night', 'dawn'] as const) for (const who of ['Brother', 'Sister', 'Mother', 'Watcher'] as const) {
  if (!['lessonBrother', 'lessonSister', 'tableBrother', 'tableSister', 'tableMother', 'nightBrother', 'nightSister', 'nightMother', 'nightWatcher', 'dawnBrother', 'dawnMother'].includes(scenery + who)) continue;
  cast[`${scenery}${who}` as MarkId] = person(TALL[who], scenery === 'table');
}

const started = performance.now(), house = (await createHouse(scene)) as Homestead, loadMs = performance.now() - started;
for (const [id, mesh] of Object.entries(cast) as [MarkId, Mesh][]) {
  mesh.position.copyFrom(house.marks[id].position);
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
  grave?: boolean;
  /** Souffle la bougie juste avant la photo. */
  snuff?: boolean;
  /** Temps qui passe avant la photo. */
  settle?: number;
  now?: number;
}
const set = ({ mood, from, to, fov = 0.75, cut = [], people = [], candle, shutters, tear, grave = false, settle = 0, now = 5000, snuff = false }: Shot) => {
  house.setMood(mood);
  if (candle !== undefined) house.setCandle(candle);
  if (snuff) house.setCandle(0);
  if (shutters !== undefined) house.setShutters(shutters);
  if (tear !== undefined) house.tearRoof(tear);
  house.setGrave(grave);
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
  let tear = 0, tearing = false;
  button('Jour', () => house.setMood('day'));
  button('Soir', () => { house.setMood('evening'); house.setCandle(1); });
  button('Nuit', () => { house.setMood('night'); tear = 0; tearing = false; });
  button('Arracher', () => { tearing = true; tear = 0; });
  button('Aube', () => { tearing = false; house.setMood('dawn'); house.setGrave(true); });
  button('Souffler', () => house.setCandle(0));
  let last = performance.now();
  engine.runRenderLoop(() => {
    const now = performance.now(), dt = Math.min(50, now - last);
    last = now;
    if (tearing && tear < 1) house.tearRoof((tear = Math.min(1, tear + dt / 4500)));
    house.update(dt, now);
    scene.render();
  });
  addEventListener('resize', () => engine.resize());
}
document.body.dataset.ready = 'yes';
