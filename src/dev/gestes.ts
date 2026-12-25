/** Page d'essai, servie seulement en développement : dessine une planche par geste, de face et de profil, sur fond clair. Voir `scripts/gestes/planche.mjs`. */
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { Engine } from '@babylonjs/core/Engines/engine';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { MeshoptCompression } from '@babylonjs/core/Meshes/Compression/meshoptCompression';
import { Scene } from '@babylonjs/core/scene';
import { createGiant } from '../prologue/giant';
import { createHuman } from '../prologue/human';
import type { Held, HumanId } from '../prologue/types';
import { createMaterial, rgb } from '../scene/materials';

type Who = 'boss' | HumanId;
interface Sheet {
  who: Who;
  clip: string;
  times: number[];
  /** Angles autour du sujet, en degrés : 0 de face, 90 de profil. */
  views?: number[];
  /** Tout en noir : on ne juge que la silhouette. */
  shadow?: boolean;
  held?: Held;
  /** Distance de l'adversaire, dessiné en transparence. */
  prey?: number;
  tile?: [number, number];
  /** Hauteur vue, et hauteur du milieu de l'image. */
  span?: number;
  middle?: number;
  /** Avance du corps, comme dans le jeu. */
  idle?: string;
  /** Part de cette pose, en fondu, comme en jeu. */
  fadeMs?: number;
}

const canvas = document.querySelector('canvas')!;
const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, audioEngine: false });
MeshoptCompression.Configuration.decoder.url = `${import.meta.env.BASE_URL}lib/meshopt_decoder.js`;
const scene = new Scene(engine);
scene.useRightHandedSystem = true;
scene.clearColor = new Color4(0.8, 0.8, 0.79, 1);
const camera = new ArcRotateCamera('camera', 0, Math.PI / 2 - 0.05, 60, new Vector3(0, 3, 0), scene);
camera.minZ = 1;
camera.maxZ = 120;
const sky = new HemisphericLight('sky', Vector3.Up(), scene);
const sun = new DirectionalLight('sun', new Vector3(-0.5, -0.8, -0.5), scene);
sky.groundColor = rgb(0.5, 0.45, 0.4);
const floor = CreateGround('floor', { width: 60, height: 60 }, scene);
floor.material = createMaterial(scene, 'floor', { color: rgb(0.5, 0.49, 0.47), roughness: 1 });
const prey = CreateCylinder('prey', { height: 2.6, diameterBottom: 0.8, diameterTop: 0.35, tessellation: 16 }, scene);
const ghost = createMaterial(scene, 'ghost', { color: rgb(0.7, 0.1, 0.06), roughness: 1 });
ghost.alpha = 0.45;
prey.material = ghost;

const giant = await createGiant(scene);
const people = Object.fromEntries(await Promise.all((['brother', 'sister'] as const).map(async id => [id, await createHuman(scene, id)]))) as Record<'brother' | 'sister', Awaited<ReturnType<typeof createHuman>>>;
const bodies = { boss: giant, ...people } as Record<Who, typeof giant | (typeof people)['brother']>;
let now = 0;

function setUp(who: Who, held: Held): void {
  for (const id of Object.keys(bodies) as Who[]) bodies[id].setEnabled(id === who);
  if (who !== 'boss') people[who as 'brother'].give(held);
}

function sheet({ who, clip, times, views = [0, 90], shadow = false, held = null, prey: far = 0, tile = [220, 240], span = who === 'boss' ? 9 : 3.4, middle = span * 0.42, idle, fadeMs = 1 }: Sheet): string {
  const body = bodies[who];
  setUp(who, held);
  const [w, h] = tile;
  engine.setSize(w, h);
  sky.intensity = shadow ? 0 : 1.3;
  sun.intensity = shadow ? 0 : 2.6;
  scene.environmentIntensity = 0;
  scene.imageProcessingConfiguration.exposure = 1;
  floor.setEnabled(!shadow);
  prey.setEnabled(far > 0 && !shadow);
  prey.position.set(0, 1.3, far);
  body.root.position.setAll(0);
  body.root.rotation.setAll(0);
  camera.fov = 2 * Math.atan(span / 2 / camera.radius);
  camera.target.set(0, middle, 0);
  const out = document.createElement('canvas');
  out.width = w * times.length;
  out.height = h * views.length;
  const ink = out.getContext('2d')!;
  ink.font = '13px sans-serif';
  const step = (ms: number) => {
    now += ms;
    body.update(ms, now);
  };
  body.play(idle ?? clip, { loop: true, fadeMs: 0 });
  for (let i = 0; i < 60; i++) step(16);
  let at = 0;
  body.hold(clip, 0, fadeMs);
  step(0);
  times.forEach((time, i) => {
    while (at < time * 1000 - 1e-3) {
      const ms = Math.min(1000 / 60, time * 1000 - at);
      at += ms;
      body.hold(clip, at / 1000, fadeMs);
      step(ms);
    }
    views.forEach((angle, v) => {
      camera.alpha = Math.PI / 2 - (angle * Math.PI) / 180;
      const aim = angle % 180 === 0 ? 0 : far * 0.4;
      camera.target.z = aim;
      scene.render();
      ink.drawImage(canvas, 0, 0, w, h, i * w, v * h, w, h);
      if (v === 0) {
        ink.fillStyle = '#a00';
        ink.fillText(`${clip} ${time.toFixed(2)}`, i * w + 6, 15);
      }
    });
  });
  return out.toDataURL('image/jpeg', 0.85);
}

/** Temps de calcul d'une image pour ce corps, sans dessin : médiane par paquets de 1000, en microsecondes. */
function cost(who: Who, clips: readonly string[], fadeMs = 120, held: Held = null): number {
  const body = bodies[who];
  setUp(who, held);
  const packs: number[] = [];
  let k = 0;
  for (let p = 0; p < 20; p++) {
    const start = performance.now();
    for (let i = 0; i < 1000; i++) {
      // Un nouveau geste toutes les vingt-cinq images, comme au plus fort d'un combat.
      if (i % 25 === 0) body.play(clips[k++ % clips.length]!, { fadeMs });
      now += 16;
      body.update(16, now);
    }
    packs.push(((performance.now() - start) / 1000) * 1000);
  }
  return packs.sort((a, b) => a - b)[10]!;
}

declare global {
  var gestes: { sheet: typeof sheet; cost: typeof cost; duration: (who: Who, clip: string) => number } | undefined;
}
sun.diffuse = Color3.White();
await scene.whenReadyAsync();
globalThis.gestes = { sheet, cost, duration: (who, clip) => bodies[who].duration(clip) };
