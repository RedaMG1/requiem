/** Page d'essai, servie seulement en développement : les bras, les mains et ce qu'elles tiennent, comme en jeu, en ville et en combat. Voir `scripts/tenue.mjs`. */
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { Engine } from '@babylonjs/core/Engines/engine';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { MeshoptCompression } from '@babylonjs/core/Meshes/Compression/meshoptCompression';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import { Gesture } from '../map/gesture';
import { Kindling } from '../map/kindling';
import { createLamp } from '../map/lamp';
import { createLights } from '../map/nature';
import { FALLEN, fallen } from '../map/nightlights';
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
  /** En ville : un geste, vu aux instants de `times`. `kindle` : ramasser et allumer une bougie. `door` : pousser une porte. */
  task?: 'kindle' | 'door';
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

// Une niche comme celles de la ville (`shrine`, dans `world.ts`), ouverte vers le frère.
const niche = { x: 0, z: 0, a: 0 }, spots = fallen(niche, 0), vector = ({ x, y, z }: { x: number; y: number; z: number }) => new Vector3(x, y, z);
const stone = createMaterial(scene, 'stone', { color: rgb(0.42, 0.4, 0.37), roughness: 1 });
const block = (x: number, y: number, z: number, width: number, height: number, depth: number) => { const box = CreateBox('block', { width, height, depth }, scene); box.position.set(x, y + height / 2, z); box.material = stone; return box; };
const shrine = [block(0, -0.1, 0, 0.92, 0.28, 0.62), block(0, 0.18, 0, 0.74, 0.62, 0.46), block(0, 0.8, 0.02, 0.86, 0.1, 0.56), block(-0.33, 0.9, 0, 0.13, 0.66, 0.44), block(0.33, 0.9, 0, 0.13, 0.66, 0.44), block(0, 0.9, -0.18, 0.56, 0.66, 0.08), block(0, 1.56, 0, 0.9, 0.12, 0.56)];
const wall = [block(0, 0, -0.1, 4, 3.4, 0.2)];
const lights = createLights(scene, [{ x: 0, y: 0.9, z: 0.06, lit: false, size: 0.62, pool: 0.02 }, { x: -0.16, y: 0.9, z: 0.1, lit: false, size: 0.42, pool: 0.02 }, { ...spots.home, lit: false, size: 0.48, tall: FALLEN.tall, wide: FALLEN.wide, pool: 0.02, lies: spots.lies, along: spots.along }], 'dev');
const gesture = new Gesture(walker), kindling = new Kindling(walker, gesture, node(town, 'handslot.r'), lamp.glow);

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

/** Joue ce geste depuis le début, jusqu'à cet instant. Comme dans `main.ts`. */
function perform(task: 'kindle' | 'door', until: number): void {
  const dt = 1 / 60, wish = { course: 0, want: 0, run: false, yaw: 0, turn: undefined as number | undefined };
  gesture.end(0.001);
  kindling.state = 'idle';
  lights.reset();
  if (task === 'kindle') { walker.place(0.5, 1.9, Math.PI + 0.3); kindling.start(niche, { home: vector(spots.home), lies: vector(spots.lies), along: vector(spots.along), tall: FALLEN.tall }); }
  else walker.place(0, 3, Math.PI);
  for (let t = 0; t < until - 1e-6; t += dt) {
    wish.want = 0;
    if (task === 'kindle') kindling.steer(dt, false, wish);
    const moved = walker.move(dt, wish), beat = kindling.update(dt);
    if (beat === 'light') lights.light(2);
    if (beat === 'rest') { lights.move(2, kindling.base, kindling.axis); lights.light(0); lights.light(1); }
    town.right = gesture.grip ?? (moved > 2.6 ? 'run' : 'soft');
    town.update(dt * 1000, null);
    gesture.lead(dt);
    walker.stride(dt);
    gesture.apply(dt);
    kindling.follow();
    if (kindling.moves) lights.move(2, kindling.base, kindling.axis);
    lamp.hang(lampHand, walker, dt);
    lights.update(dt, t);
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

function sheet({ who, route, task, speeds = [0], phases = [0], clip = 'Garde', times = [0], views = [0, 90, 180], shot = 'full', pitch = 4, tile = [230, 300] }: Sheet): string {
  const body = cast[who], [w, h] = tile;
  for (const one of Object.values(cast)) one.root.setEnabled(one === body);
  // Les habits ne sont pas accrochés au corps : chacun garde les siens.
  for (const [name, costume] of Object.entries(dressed)) if (name !== 'boss' && name !== 'wanderer') for (const mesh of costume.meshes) mesh.setEnabled(name === who);
  lamp.root.setEnabled(who === 'town');
  engine.setSize(w, h);
  for (const line of ruler) line.setEnabled(Boolean(route));
  for (const part of shrine) part.setEnabled(task === 'kindle');
  for (const part of wall) part.setEnabled(task === 'door');
  for (const part of [lights.wax, lights.flame, lights.pool]) part.setEnabled(task === 'kindle');
  const cells: { label: string; pose: () => void }[] = task
    ? times.map(time => ({ label: `${time.toFixed(2)} s`, pose: () => perform(task, time) }))
    : route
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
