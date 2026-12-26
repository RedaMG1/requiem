/** Page d'essai, servie seulement en développement : les bras, les mains et ce qu'elles tiennent, comme en jeu, en ville et en combat. Voir `scripts/tenue.mjs`. */
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { Engine } from '@babylonjs/core/Engines/engine';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { MeshoptCompression } from '@babylonjs/core/Meshes/Compression/meshoptCompression';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import { createLamp } from '../map/lamp';
import { Walker } from '../map/walker';
import { createActor, type ActorView } from '../scene/actor';
import { createCostume, type Costume } from '../scene/costume';
import { ACTORS, LEADS } from '../scene/engine';
import { createKit, createMaterial, loadSkins, rgb } from '../scene/materials';
import { createVeilleur } from '../scene/veilleur';
import { createWeapon } from '../scene/weapons';

type Shot = 'full' | 'top' | 'waist' | 'legs' | 'left' | 'right';
interface Sheet {
  who: 'town' | 'brother' | 'duelist' | 'colossus' | 'mage' | 'boss' | 'wanderer';
  /** En ville : ses allures, en m/s, une case par allure et par instant du pas. */
  speeds?: number[];
  /** Instants du pas, de 0 à 1. */
  phases?: number[];
  /** En ville : un trajet, `[instant, route en degrés, allure]`, vu aux instants de `times`. Le sol porte alors un trait tous les 50 cm : un pied posé ne doit pas bouger d'une case à l'autre. */
  route?: [number, number, number][];
  /** En combat : le geste, et ses instants. */
  clip?: string;
  times?: number[];
  /** Angles autour du sujet, en degrés : 0 de face, 90 à sa gauche, 180 de dos. */
  views?: number[];
  shot?: Shot;
  pitch?: number;
  tile?: [number, number];
}

const canvas = document.querySelector('canvas')!;
const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, audioEngine: false });
MeshoptCompression.Configuration.decoder.url = `${import.meta.env.BASE_URL}lib/meshopt_decoder.js`;
const scene = new Scene(engine);
scene.useRightHandedSystem = true;
scene.clearColor = new Color4(0.8, 0.8, 0.79, 1);
scene.environmentIntensity = 0;
const camera = new ArcRotateCamera('camera', 0, Math.PI / 2, 30, Vector3.Zero(), scene);
camera.minZ = 1;
camera.maxZ = 80;
const sky = new HemisphericLight('sky', Vector3.Up(), scene);
sky.intensity = 1.7;
sky.groundColor = rgb(0.5, 0.45, 0.4);
const sun = new DirectionalLight('sun', new Vector3(-0.5, -0.8, -0.5), scene);
sun.intensity = 3;
sun.diffuse = Color3.White();
const floor = CreateGround('floor', { width: 400, height: 400 }, scene);
floor.material = createMaterial(scene, 'floor', { color: rgb(0.5, 0.49, 0.47), roughness: 1 });

const ruler = Array.from({ length: 121 }, (_, i) => {
  const line = CreateGround('line', { width: 40, height: i % 2 ? 0.02 : 0.05 }, scene);
  line.position.set(0, 0.004, (i - 40) * 0.5);
  line.material = floor.material!.clone('line');
  (line.material as PBRMaterial).albedoColor = rgb(0.2, 0.2, 0.25);
  return line;
});

const at = Vector3.Zero();
const kit = createKit(scene, await loadSkins(scene));
const [town, brother, duelist, colossus, mage, boss, wanderer] = await Promise.all([
  createActor(scene, { ...LEADS.brother, idle: 'Idle', position: at }, null),
  createActor(scene, { ...LEADS.brother, position: at, facing: 0 }, null),
  createActor(scene, { ...LEADS.duelist, position: at, facing: 0 }, null),
  createActor(scene, { ...ACTORS.colossus, position: at, facing: 0 }, createWeapon(scene, 'colossus', kit), kit.iron),
  createActor(scene, { ...ACTORS.mage, position: at, facing: 0 }, createWeapon(scene, 'mage', kit), kit.leather),
  createActor(scene, { ...ACTORS.boss, position: at, facing: 0 }, null, kit.satin),
  createActor(scene, { ...ACTORS.boss, position: at, facing: 0 }, null, kit.satin),
]);
const cast: Record<Sheet['who'], ActorView> = { town, brother, duelist, colossus, mage, boss, wanderer };
const hooded = createVeilleur(scene, wanderer, kit, { wanderer: true });
hooded.hood?.(true);
const dressed: Partial<Record<Sheet['who'], Costume>> = { colossus: createCostume(scene, 'colossus', colossus, kit), mage: createCostume(scene, 'mage', mage, kit), boss: createVeilleur(scene, boss, kit), wanderer: hooded };
for (const mesh of town.weapon.meshes) mesh.setEnabled(false);
town.left = 'hook';
const node = (body: ActorView, name: string) => body.root.getDescendants(false).find(n => n.name === name) as TransformNode;
const flat = { ground: () => 0, slide: () => {} };
const walker = new Walker(town.root, flat);
const lamp = await createLamp(scene, createMaterial(scene, 'iron', { color: rgb(0.2, 0.19, 0.18), roughness: 0.5 }), createMaterial(scene, 'fire', { color: rgb(1, 0.6, 0.2), roughness: 1 }));
const lampHand = node(town, 'handslot.l');

/** Le fait marcher à cette allure jusqu'à l'instant du pas voulu. */
function walk(speed: number, phase: number): void {
  const dt = 1 / 120;
  let left = 240;
  for (let i = 0; i < 2000; i++) {
    const before = walker.gait.phase;
    const moved = walker.move(dt, { course: 0, want: speed, run: speed > 6, yaw: Math.PI });
    town.update(dt * 1000, null);
    walker.stride(dt);
    town.right = moved > 2.6 ? 'run' : 'soft';
    lamp.hang(lampHand, walker, dt);
    left--;
    if (left <= 0 && (speed === 0 || (before <= phase && walker.gait.phase >= phase) || walker.gait.phase < before && phase < walker.gait.phase)) break;
  }
}

/** Joue ce trajet depuis le début, jusqu'à cet instant. */
function follow(route: [number, number, number][], until: number): void {
  const dt = 1 / 60;
  walker.place(0, 0, 0);
  for (let t = 0; t < until - 1e-6; t += dt) {
    const [, course, want] = route.findLast(([at]) => at <= t) ?? [0, 0, 0];
    const moved = walker.move(dt, { course: (course * Math.PI) / 180, want, run: want > 6, yaw: Math.PI });
    town.right = moved > 2.6 ? 'run' : 'soft';
    town.update(dt * 1000, null);
    walker.stride(dt);
    lamp.hang(lampHand, walker, dt);
  }
}

/** Une seconde de jeu dans la même pose : comme une image après l'autre, chaque main lit où est l'épée. */
function settle(body: ActorView, costume?: Costume): void {
  const bones = body.root.getDescendants(false) as TransformNode[];
  for (let i = 0; i < 60; i++) {
    body.update(16, null);
    costume?.update(16, i * 16);
    for (const bone of bones) bone.computeWorldMatrix(true);
  }
}

function sheet({ who, route, speeds = [0], phases = [0], clip = 'Garde', times = [0], views = [0, 90, 180], shot = 'full', pitch = 4, tile = [230, 300] }: Sheet): string {
  const body = cast[who], [w, h] = tile;
  for (const one of Object.values(cast)) one.root.setEnabled(one === body);
  // Les habits ne sont pas accrochés au corps : chacun garde les siens.
  for (const [name, costume] of Object.entries(dressed)) if (name !== 'boss' && name !== 'wanderer') for (const mesh of costume.meshes) mesh.setEnabled(name === who);
  lamp.root.setEnabled(who === 'town');
  engine.setSize(w, h);
  for (const line of ruler) line.setEnabled(Boolean(route));
  const cells: { label: string; pose: () => void }[] = route
    ? times.map(time => ({ label: `${time.toFixed(2)} s`, pose: () => follow(route, time) }))
    : who === 'town'
    ? speeds.flatMap(speed => (speed === 0 ? [0] : phases).map(phase => ({ label: `${speed} m/s ${phase.toFixed(2)}`, pose: () => walk(speed, phase) })))
    : times.map(time => ({ label: `${clip} ${time.toFixed(2)}`, pose: () => { body.setClipTime(clip, time, 1); settle(body, dressed[who]); } }));
  if (who === 'town') { walker.place(0, 0, 0); town.play('Idle', { loop: true, fadeMs: 0 }); }
  const out = document.createElement('canvas');
  out.width = w * cells.length;
  out.height = h * views.length;
  const ink = out.getContext('2d')!;
  ink.font = '13px sans-serif';
  const huge = who === 'boss' || who === 'wanderer', size = ACTORS[who === 'town' || who === 'brother' || who === 'wanderer' ? 'duelist' : who].scale * (who === 'wanderer' ? 2.2 : 1);
  cells.forEach(({ label, pose }, i) => {
    pose();
    body.root.computeWorldMatrix(true);
    const from = body.root.getAbsolutePosition(), target = camera.target;
    const close = shot === 'left' ? 'handslot.l' : shot === 'right' ? 'handslot.r' : null;
    if (close) { const hand = node(body, close); hand.computeWorldMatrix(true); target.copyFrom(hand.getAbsolutePosition()); }
    else target.set(from.x, from.y + { full: 1.35, top: 1.75, waist: 1.35, legs: 0.6 }[shot as 'full'] * (huge ? 2.9 : size), from.z);
    const span = (close ? 0.8 : { full: 3.2, top: 1.9, waist: 1.1, legs: 1.5 }[shot as 'full']) * (huge && !close ? 2.9 : size);
    camera.fov = 2 * Math.atan(span / 2 / camera.radius);
    views.forEach((angle, v) => {
      camera.alpha = Math.PI / 2 - (angle * Math.PI) / 180;
      camera.beta = Math.PI / 2 - (pitch * Math.PI) / 180;
      scene.render();
      ink.drawImage(canvas, 0, 0, w, h, i * w, v * h, w, h);
      if (v === 0) { ink.fillStyle = '#a00'; ink.fillText(label, i * w + 6, 15); }
    });
  });
  return out.toDataURL('image/jpeg', 0.9);
}

declare global {
  var tenue: { sheet: typeof sheet; cast: typeof cast; walker: Walker; walk: typeof walk; node: typeof node } | undefined;
}
await scene.whenReadyAsync();
globalThis.tenue = { sheet, cast, walker, walk, node };
