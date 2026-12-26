/** Page d'essai, servie seulement en développement : les trois humains côte à côte, entre une lumière chaude et basse et une froide dans leur dos. */
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { Engine } from '@babylonjs/core/Engines/engine';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { SceneInstrumentation } from '@babylonjs/core/Instrumentation/sceneInstrumentation';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { MeshoptCompression } from '@babylonjs/core/Meshes/Compression/meshoptCompression';
import { Scene } from '@babylonjs/core/scene';
import { createHuman } from '../prologue/human';
import { METER, type Expression, type Held, type Human, type HumanId } from '../prologue/types';
import { createPipeline } from '../scene/engine';
import { createMaterial, rgb } from '../scene/materials';

const IDS: readonly HumanId[] = ['brother', 'sister', 'mother', 'stranger'];

interface View {
  who?: HumanId | 'trio';
  shot?: 'full' | 'bust' | 'face' | 'hand' | 'table';
  /** Angle de la caméra autour du sujet, en degrés. */
  yaw?: number;
  pitch?: number;
  clip?: string;
  seconds?: number;
  face?: Expression;
  held?: Held;
  sleep?: boolean;
  talk?: number;
  blink?: number;
  /** Décalage de ce qu'il regarde, vu de lui, en unités. `null` : droit devant. */
  look?: [number, number, number] | null;
  light?: 'mood' | 'flat' | 'cold';
  /** Fond rouge vif : le moindre trou se voit. */
  bright?: boolean;
}

const canvas = document.querySelector('canvas')!;
const engine = new Engine(canvas, false, { preserveDrawingBuffer: true, audioEngine: false });
MeshoptCompression.Configuration.decoder.url = `${import.meta.env.BASE_URL}lib/meshopt_decoder.js`;
const scene = new Scene(engine);
scene.useRightHandedSystem = true;
scene.clearColor = new Color4(0.008, 0.011, 0.022, 1);
const camera = new UniversalCamera('camera', new Vector3(0, 1.6, 6), scene);
camera.minZ = 0.05;
camera.fov = 0.6;
const pipeline = createPipeline(scene);
pipeline.grainEnabled = false;
pipeline.samples = 4;

const warm = new PointLight('warm', new Vector3(-1.6, 1.0, 2.6), scene);
warm.diffuse = rgb(1, 0.62, 0.32);
const fill = new PointLight('fill', new Vector3(1.5, 2.6, 3.4), scene);
fill.diffuse = rgb(1, 0.86, 0.72);
const cold = new DirectionalLight('cold', new Vector3(-0.35, -0.75, 1), scene);
cold.diffuse = rgb(0.45, 0.62, 1);
cold.position = new Vector3(2, 6, -6);
cold.shadowMinZ = 0;
cold.shadowMaxZ = 16;
const sky = new HemisphericLight('sky', Vector3.Up(), scene);
sky.diffuse = rgb(0.42, 0.52, 0.75);
sky.groundColor = rgb(0.16, 0.10, 0.07);
sky.specular = Color3.Black();
const shadows = new ShadowGenerator(1024, cold);
shadows.usePercentageCloserFiltering = true;
shadows.bias = 0.002;
shadows.normalBias = 0.01;

function setLight(kind: NonNullable<View['light']>): void {
  const flat = kind === 'flat';
  warm.intensity = flat ? 3 : 22;
  fill.intensity = flat ? 42 : 16;
  cold.intensity = flat ? 1.2 : 5.5;
  sky.intensity = flat ? 1.6 : 0.55;
  if (kind === 'cold') warm.intensity = fill.intensity = sky.intensity = 0;
}

const floor = CreateGround('floor', { width: 30, height: 30 }, scene);
floor.material = createMaterial(scene, 'floor', { color: rgb(0.035, 0.04, 0.055), roughness: 0.75 });
floor.receiveShadows = true;
const seat = CreateBox('seat', { width: 0.6, depth: 0.6, height: 0.06 }, scene);
seat.material = createMaterial(scene, 'seat', { color: rgb(0.12, 0.07, 0.04) });
seat.setEnabled(false);

const people = Object.fromEntries(await Promise.all(IDS.map(async id => [id, await createHuman(scene, id)]))) as Record<HumanId, Human>;
const PLACES: Record<HumanId, number> = { brother: -1.45, sister: 0, mother: 1.5, stranger: 3 };
for (const id of IDS) for (const mesh of people[id].meshes) {
  shadows.addShadowCaster(mesh, false);
  mesh.receiveShadows = true;
}

const stats = new SceneInstrumentation(scene);
let now = 0;
const step = (ms: number) => {
  for (let left = ms; left > 0; left -= 16) {
    now += 16;
    for (const id of IDS) people[id].update(16, now);
  }
};

function show({ who = 'trio', shot = 'full', yaw = 0, pitch = 0, clip = 'Idle', seconds = 0.3, face = 'calm', held = null, sleep = false, talk, blink, look = [0, 0, 6], light = 'mood', bright = false }: View): { draws: number; triangles: number } {
  setLight(light);
  scene.clearColor.set(bright ? 1 : 0.008, bright ? 0.1 : 0.011, bright ? 0.1 : 0.022, 1);
  floor.setEnabled(!bright);
  for (const id of IDS) {
    const human = people[id];
    const shown = who === 'trio' || who === id;
    human.setEnabled(shown);
    human.root.position.set(who === 'trio' ? PLACES[id] : 0, 0, 0);
    human.feel(face, 1);
    human.sleep(sleep);
    human.give(held === 'sword' && id !== 'brother' && id !== 'stranger' ? (id === 'sister' ? 'stick' : null) : held === 'broken' && id !== 'brother' && id !== 'stranger' ? null : id === 'mother' ? null : held);
    if (human.duration(clip) > 0) human.hold(clip, seconds, 1);
    human.look(null);
  }
  step(48);
  scene.render();
  for (const id of IDS) {
    const { eyes, head } = people[id];
    if (!look) continue;
    head.computeWorldMatrix(true);
    people[id].look(eyes.getAbsolutePosition().add(new Vector3(...look)));
  }
  step(2400);
  if (!sleep) for (const id of IDS) {
    const manager = people[id].meshes.find(m => m.name === 'Tête')!.morphTargetManager!;
    for (let i = 0; i < manager.numTargets; i++) {
      const target = manager.getTarget(i);
      if (target.name === 'blink') target.influence = blink ?? 0;
      if (target.name === 'talk' && talk !== undefined) target.influence = talk;
    }
  }
  const subject = people[who === 'trio' ? 'sister' : who];
  subject.root.computeWorldMatrix(true);
  const aim = new Vector3();
  let distance = 7.6;
  if (shot === 'full' || shot === 'table') {
    const top = who === 'sister' ? 1.93 : 2.6;
    aim.set(0, top * (shot === 'table' ? 0.42 : 0.5), 0);
    distance = who === 'trio' ? 5.6 : top * 2.0;
  } else if (shot === 'hand') {
    aim.copyFrom(subject.rightHand.getAbsolutePosition());
    distance = 1.5;
  } else {
    aim.copyFrom(subject.eyes.getAbsolutePosition());
    aim.y -= shot === 'face' ? 0.045 : 0.28;
    distance = shot === 'face' ? 0.95 : 2.2;
  }
  const a = (yaw * Math.PI) / 180, e = (pitch * Math.PI) / 180;
  camera.position.set(aim.x + Math.sin(a) * Math.cos(e) * distance, aim.y + Math.sin(e) * distance, aim.z + Math.cos(a) * Math.cos(e) * distance);
  camera.setTarget(aim);
  seat.setEnabled(shot === 'table');
  if (shot === 'table') {
    const hips = subject.root.getDescendants(false).find(n => n.name === 'upperleg.l') as typeof subject.root;
    seat.position.set(subject.root.position.x, hips.getAbsolutePosition().y - 0.17, hips.getAbsolutePosition().z);
  }
  scene.render();
  scene.render();
  return { draws: stats.drawCallsCounter.current, triangles: scene.getActiveIndices() / 3 };
}

declare global {
  var humans: { show: typeof show; people: Record<HumanId, Human>; meter: number } | undefined;
}

await scene.whenReadyAsync();
const picks = { clip: 'Idle', face: 'calm' as Expression, held: null as Held, shot: 'full' as NonNullable<View['shot']> };
if (new URLSearchParams(location.search).has('bare')) {
  document.body.classList.add('bare');
} else {
  setLight('mood');
  const fillList = (id: string, values: readonly string[], change: (value: string) => void) => {
    const list = document.querySelector<HTMLSelectElement>(`#${id}`)!;
    list.append(...values.map(value => new Option(value, value)));
    list.onchange = () => change(list.value);
  };
  const names = ['Idle', 'Walking_A', 'Running_A', 'Sit_Chair_Idle', 'Garde', 'Taille', 'Estocade', 'Interact', 'PickUp', 'Use_Item', 'Hit_A', 'Block', 'Cheer', 'Lie_Idle', '1H_Melee_Attack_Chop'];
  const apply = () => {
    show({ who: 'trio', shot: 'full', held: picks.held });
    for (const id of IDS) {
      people[id].feel(picks.face);
      if (people[id].duration(picks.clip) > 0) people[id].play(picks.clip, { loop: true });
    }
  };
  fillList('clip', names, value => { picks.clip = value; apply(); });
  fillList('face', ['calm', 'smile', 'fear', 'grief', 'anger'], value => { picks.face = value as Expression; apply(); });
  fillList('held', ['rien', 'sword', 'broken', 'stick'], value => { picks.held = value === 'rien' ? null : value as Held; apply(); });
  fillList('shot', ['full', 'brother', 'sister', 'mother'], value => { if (value === 'full') apply(); else show({ who: value as HumanId, shot: 'face', held: picks.held }); });
  apply();
  engine.runRenderLoop(() => {
    const dt = Math.min(50, engine.getDeltaTime());
    now += dt;
    for (const id of IDS) people[id].update(dt, now);
    scene.render();
  });
}
globalThis.humans = { show, people, meter: METER };
