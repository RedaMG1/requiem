import type { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import type { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { DefaultRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline';
import type { Scene } from '@babylonjs/core/scene';
import { GATE_Z } from '../map/plan';
import { Shape } from '../prologue/house/shape';
import { createSky } from '../prologue/house/sky';
import { createRoseWindow } from '../scene/arena';
import { captureSurroundings } from '../scene/environment';
import { focus } from './field';
import { createForge } from './forge';
import ForgeWorker from './forge.worker?worker&inline';
import { createHorizon } from './horizon';
import { pack } from './kit';
import { createLake } from './lake';
import { progressAt } from './land';
import { createLife } from './life';
import { createMatters, type Matters } from './matter';
import { type MoodKey, Weather } from './moods';
import { gateLeaf } from './recipes/city';
import { lend, solidify, uploads } from './solid';
import { type Step, Streamer } from './streamer';
import { MINSTER } from './town';
import { type MatterId, MATTERS, type PartData, type ZoneData, type ZoneId } from './types';
import { Wicks } from './wicks';
import { ZONES, zoneAt } from './zones';

/** Temps de préparation à chaque image, en millisecondes. Le reste attend l'image suivante. */
export const BUDGET_MS = 2;
/** Portée des ombres, avec de la marge pour ce qui est haut et pour un soleil bas. */
const SHADE = 23;
/** De loin, une touffe d'herbe ou une bougie fait moins d'un point à l'écran : on ne la dessine plus. En mètres. */
const reachOf = (id: ZoneId, part: PartData) => (id === 'minster' || id === 'town' ? Infinity : part.name.includes('grass') || part.name.includes('reeds') ? 82 : part.matter === 'props' ? 60 : Infinity);
/** Pièces qu'on découvre à la fois, toutes zones réunies : la première fois qu'on dessine un morceau, la carte graphique s'y prépare. */
const REVEAL = 3;
/** Au-delà de ce nombre de coordonnées, un morceau part en plusieurs fois. */
const HEFTY = 9000;

interface Piece {
  readonly mesh: Mesh;
  readonly part: PartData;
}
interface Loaded {
  readonly pieces: Piece[];
  /** Combien sont déjà découvertes. */
  shown: number;
  ready: boolean;
}

export interface Lights {
  readonly ambient: HemisphericLight;
  readonly star: DirectionalLight;
  readonly shadows: ShadowGenerator;
  readonly pipeline: DefaultRenderingPipeline;
  /** Les ombres qui comptent partout : les personnages. */
  readonly casters: readonly AbstractMesh[];
}

/** Zones que l'eau reflète, quand on les voit. */
const REFLECTED: readonly ZoneId[] = ['jetty', 'alley', 'minster', 'town'];
/** Dans l'eau, on ne lit que les masses et les lumières : ni les poutres, ni l'herbe. */
const MASSES: readonly MatterId[] = ['wall', 'ashlar', 'tile', 'glow'];
const CITY: readonly ZoneId[] = ['jetty', 'alley', 'square', 'cloister', 'graveyard', 'forecourt'];
const isCity = (id: ZoneId) => CITY.includes(id);

/** Change une liste d'un seul coup. La vider d'abord ferait revérifier l'éclairage de toutes les matières : jusqu'à vingt millisecondes. */
const swap = (list: AbstractMesh[], next: readonly AbstractMesh[]) => {
  if (list.length === next.length && next.every((m, i) => m === list[i])) return;
  list.splice(0, list.length, ...next);
};

export async function createWorld(scene: Scene, noise: Texture, start: { x: number; z: number }) {
  const matters = await createMatters(scene, noise), horizon = createHorizon(scene), lake = createLake(scene, noise), sky = createSky(scene, noise), life = createLife(scene), wicks = new Wicks(scene), weather = new Weather();
  // La lune n'éclaire pas la cathédrale : une lueur rasante la dessine à contre-jour.
  // Sans ça, libérer un seul maillage vide aussi les listes de dessin de toute la scène, à rebâtir à l'image suivante.
  scene.blockfreeActiveMeshesAndRenderingGroups = true;
  const zones = new Map<ZoneId, Loaded>(), samples: Mesh[] = [];
  let lights: Lights | null = null, here: ZoneId = zoneAt(start.x, start.z), stale = true, average = 1;

  /** La grille tourne, la rosace et les portes brillent : elles ne se fabriquent pas, elles restent. */
  const leaves = ([-1, 1] as const).map(side => {
    const shape = new Shape(5), node = new TransformNode('leaf', scene);
    gateLeaf(shape, side);
    node.position.set(side * 5, 0, GATE_Z);
    const mesh = solidify(scene, pack(shape, `gate${side}`, 'props'), matters.of.props);
    mesh.unfreezeWorldMatrix();
    mesh.doNotSyncBoundingInfo = false;
    mesh.parent = node;
    return { node, mesh };
  });
  const rose = createRoseWindow(scene);
  rose.unfreezeWorldMatrix();
  rose.position.set(0, MINSTER.y + 25, MINSTER.z - 0.72);
  rose.scaling.setAll(14.4 / 15);
  rose.computeWorldMatrix(true);
  rose.freezeWorldMatrix();
  (rose.material as PBRMaterial & { emissiveTexture: Texture }).emissiveTexture.level = 1.7;

  const prepare = (mesh: Mesh) => { mesh.material!.isReadyForSubMesh(mesh, mesh.subMeshes[0]!, false); };
  const shadeReady = (mesh: Mesh) => {
    const engine = scene.getEngine(), map = lights?.shadows.getShadowMap(), pass = engine.currentRenderPassId;
    if (!map) return;
    engine.currentRenderPassId = map.renderPassId;
    lights!.shadows.isReady(mesh.subMeshes[0]!, false, false);
    engine.currentRenderPassId = pass;
  };
  const steps = (id: ZoneId, data: ZoneData): Step[] => {
    const loaded: Loaded = { pieces: [], shown: 0, ready: false }, apart = id === 'minster';
    zones.set(id, loaded);
    return [...data.parts.flatMap((part): Step[] => {
      let mesh: Mesh;
      const sent: VertexBuffer[] = [];
      return [
        ...(part.positions.length > HEFTY ? uploads(scene, part, sent) : []),
        () => { mesh = solidify(scene, part, matters.of[part.matter], apart, sent); loaded.pieces.push({ mesh, part }); },
        // Le programme existe déjà : il s'agit de le retrouver, pour chaque dessin où ce morceau paraîtra. Sans ça, c'est la première image qui paie.
        () => { const engine = scene.getEngine(), pass = engine.currentRenderPassId; engine.currentRenderPassId = scene.activeCamera!.renderPassId; prepare(mesh); engine.currentRenderPassId = pass; },
        ...(part.casts ? [() => shadeReady(mesh)] : []),
        ...(REFLECTED.includes(id) && MASSES.includes(part.matter) ? [() => lake.rehearse(() => prepare(mesh))] : []),
      ];
    }), () => wicks.add(id, data.wicks)];
  };
  const streamer: Streamer<ZoneId> = new Streamer<ZoneId>(ZONES, {
    request: id => forge.ask(id),
    ready: id => { const zone = zones.get(id)!; zone.ready = true; stale = true; },
    leaving: id => { horizon.show(id, true); zones.get(id)!.ready = false; stale = true; },
    clear: id => {
      const zone = zones.get(id)!;
      return [() => wicks.remove(id), ...zone.pieces.map(({ mesh }): Step => () => mesh.dispose()), () => zones.delete(id)];
    },
  }, () => performance.now());
  const forge = createForge((id, data) => { if (streamer.phase(id) === 'asked') streamer.deliver(id, steps(id, data)); }, () => new ForgeWorker());

  const visible = (id: ZoneId) => id === here || ZONES[here].shows.includes(id);
  const away = ({ low, high }: PartData, x: number, z: number) => Math.hypot(Math.max(low[0] - x, x - high[0], 0), Math.max(low[2] - z, z - high[2], 0));
  /** Où l'on était quand on a choisi ce qui fait de l'ombre. */
  const shaded = { x: start.x, z: start.z };
  /** L'image des ombres ne couvre qu'une vingtaine de mètres : au-delà, un morceau n'a rien à y faire. */
  const shade = ({ x, z }: { x: number; z: number }) => {
    const cast = lights?.shadows.getShadowMap()?.renderList;
    if (!cast) return;
    const next: AbstractMesh[] = [...lights!.casters];
    for (const { mesh } of leaves) if (mesh.isEnabled(false)) next.push(mesh);
    for (const [id, zone] of zones) {
      if (id !== here && !ZONES[here].casts.includes(id)) continue;
      for (const { mesh, part } of zone.pieces) if (part.casts && mesh.isEnabled(false) && away(part, x, z) < SHADE) next.push(mesh);
    }
    swap(cast, next);
  };
  /** Met à jour ce qu'on dessine, ce qui se reflète et ce qui projette une ombre. */
  const arrange = () => {
    stale = false;
    const { mirror } = ZONES[here];
    const reflected: AbstractMesh[] = [sky.mesh, horizon.mesh, wicks.flame, rose];
    let more = 0;
    for (const [id, zone] of zones) {
      const on = zone.ready && visible(id);
      const from = more;
      zone.pieces.forEach(({ mesh, part }, i) => {
        // On découvre une zone par petits bouts, la première fois.
        const seen = on && (i < zone.shown || more++ < REVEAL) && away(part, shaded.x, shaded.z) < reachOf(id, part);
        if (mesh.isEnabled(false) !== seen) mesh.setEnabled(seen);
        if (seen && mirror && REFLECTED.includes(id) && MASSES.includes(part.matter)) reflected.push(mesh);
      });
      if (on && zone.shown < zone.pieces.length) { zone.shown = Math.min(zone.pieces.length, zone.shown + Math.max(0, Math.min(REVEAL, more) - Math.min(REVEAL, from))); stale = true; }
      // La silhouette ne s'efface que quand tout est là.
      horizon.show(id, !(zone.ready && zone.shown >= zone.pieces.length));
    }
    const near = visible('minster'), gate = here === 'square' || here === 'forecourt' || here === 'graveyard';
    rose.setEnabled(near && zones.get('minster')?.ready === true);
    for (const { mesh } of leaves) mesh.setEnabled(gate);
    shade(shaded);
    swap(lake.reflected, reflected);
    lake.mirror(mirror);
    const { birds, leaves: falling } = ZONES[here].ambience;
    life.set(falling, birds > 0 ? 0.8 : 0.2, birds);
  };
  const enter = (id: ZoneId, now: number) => {
    here = id;
    focus(id);
    streamer.enter(id, now);
    stale = true;
  };

  const list = (v: Float32Array) => v as unknown as number[];
  const relight = () => {
    const now: Record<MoodKey, Float32Array> = weather.now;
    for (const part of [horizon, lake, life, matters]) part.weather(now);
    for (const name of ['top', 'low', 'halo', 'lit', 'dark'] as const) sky.material.setArray3(name, list(now[name]));
    sky.material.setArray3('aim', list(now.glow));
    sky.material.setArray4('disc', list(now.disc));
    sky.material.setArray4('cloud', list(now.cloud));
    // Les matières attendent une couleur d'écran, et la ramènent elles-mêmes en lumière.
    scene.fogColor.set(now.fog[0]! ** (1 / 2.2), now.fog[1]! ** (1 / 2.2), now.fog[2]! ** (1 / 2.2));
    scene.fogDensity = now.fog[3]!;
    scene.clearColor.set(now.fog[0]!, now.fog[1]!, now.fog[2]!, 1);
    // Une seule photo du ciel, grise : chaque heure la teinte. Les matières du héros la suivent aussi.
    for (const m of scene.materials) if (m instanceof PBRMaterial) m.reflectionColor.set(now.glint[0]! / average, now.glint[1]! / average, now.glint[2]! / average);
    if (!lights) return;
    const { star, ambient, shadows, pipeline } = lights;
    star.direction.set(-now.aim[0]!, -now.aim[1]!, -now.aim[2]!);
    star.diffuse.set(now.star[0]!, now.star[1]!, now.star[2]!);
    ambient.diffuse.set(now.above[0]!, now.above[1]!, now.above[2]!);
    ambient.groundColor.set(now.below[0]!, now.below[1]!, now.below[2]!);
    shadows.darkness = now.shade[0]!;
    // Par la porte de derrière : le réglage officiel fait revérifier toutes les matières, à chaque image du chemin.
    const picture = pipeline.imageProcessing.imageProcessingConfiguration as unknown as { _exposure: number; vignetteWeight: number };
    picture._exposure = now.image[0]!;
    picture.vignetteWeight = now.image[1]!;
  };

  const up = new Vector3(), right = new Vector3();
  let progress = -1;
  return {
    matters, wicks, weather, life, lake, horizon, rose, sky, streamer, forge, zones,
    leaves: leaves.map(l => l.node),
    get here() { return here; },
    get city() { return isCity(here); },
    /** Tout ce qui doit se dessiner autour de la photo du ciel. */
    async photograph(at: Vector3): Promise<void> {
      weather.set(0.42);
      relight();
      const show = [sky.mesh, horizon.mesh];
      sky.material.setVector3('eye', at);
      horizon.update(at);
      await captureSurroundings(scene, show, at);
      const poly = scene.environmentTexture?.sphericalPolynomial?.preScaledHarmonics.l00;
      average = poly ? Math.max(0.05, (poly.x + poly.y + poly.z) / 3) : 1;
      progress = -1;
    },
    /** Branche les lumières, une fois la chaîne d'image prête. */
    light(next: Lights): void { lights = next; stale = true; progress = -1; },
    /** Fabrique et pose tout de suite ce qu'il faut autour d'un point. Au chargement seulement. */
    settle(x: number, z: number): void {
      enter(zoneAt(x, z), 0);
      shaded.x = x;
      shaded.z = z;
      for (const id of streamer.wanted(here)) if (streamer.phase(id) === 'asked') streamer.deliver(id, steps(id, forge.now(id)));
      for (let i = 0; i < 5000 && !streamer.settled; i++) streamer.update(0, 1000);
      for (let i = 0; i < 60 && (stale || i === 0); i++) arrange();
    },
    /**
     * Un minuscule échantillon de chaque matière, avec chaque éclairage possible : on les dessine une fois au chargement,
     * et plus aucun programme ne se prépare ensuite, quelle que soit la zone.
     */
    rehearse(on: boolean): void {
      if (on && !samples.length) for (const matter of MATTERS) for (const apart of [false, true]) {
        const shape = new Shape(1);
        shape.box([0, -40, 0], [0.1, 0.1, 0.1]);
        const mesh = solidify(scene, pack(shape, `sample-${matter}`, matter), matters.of[matter], apart);
        mesh.alwaysSelectAsActiveMesh = true;
        samples.push(mesh);
      }
      if (on && samples.length === MATTERS.length * 2) {
        // Une pièce étirée : la lanterne d'un veilleur en porte, et son ombre a un programme à part.
        const stretched = samples[0]!.clone('sample-stretched', null);
        stretched.unfreezeWorldMatrix();
        stretched.scaling.set(1, 2, 1);
        samples.push(stretched);
      }
      for (const m of samples) m.setEnabled(on);
      const cast = lights?.shadows.getShadowMap()?.renderList;
      // Le reflet aussi, même si l'on part d'un endroit où l'eau n'en a pas.
      if (on) { cast?.push(...samples); lake.reflected.push(...samples); lake.mirror(true); } else stale = true;
    },
    /** À chaque image, avant de dessiner. */
    update(x: number, z: number, eye: Vector3, dt: number, time: number, now: number): void {
      const next = zoneAt(x, z, here);
      if (next !== here) enter(next, now);
      const spent = forge.work(BUDGET_MS);
      if (spent === 0) streamer.update(now, BUDGET_MS);
      // Tous les quatre mètres, on refait le tour de ce qui se voit et de ce qui fait de l'ombre.
      if (Math.abs(x - shaded.x) + Math.abs(z - shaded.z) > 4) { shaded.x = x; shaded.z = z; stale = true; }
      if (stale) arrange();
      // L'heure suit le chemin, en douceur : revenir sur ses pas ramène le jour, sans à-coup.
      const goal = z > 47 ? progressAt(z) : 1;
      progress = progress < 0 ? goal : progress + (goal - progress) * Math.min(1, dt * 1.4);
      if (weather.set(Math.abs(goal - progress) < 2e-5 ? goal : progress)) relight();
      const camera = scene.activeCamera!;
      camera.getDirectionToRef(Vector3.RightReadOnly, right);
      camera.getDirectionToRef(Vector3.UpReadOnly, up);
      sky.material.setVector3('eye', eye);
      sky.material.setFloat('time', time);
      horizon.update(eye);
      lake.update(eye, time);
      life.update(eye, right, up, dt, time);
      wicks.update(dt, time);
      matters.update(eye, right, time, weather.now.image[2]!);
    },
    enter,
    /** Prête à une autre scène les morceaux visibles d'une zone, sans rien recopier. */
    lend(into: Scene, theirs: Matters, ids: readonly ZoneId[], keep: (part: PartData) => boolean): { id: ZoneId; matter: MatterId; name: string; mesh: Mesh }[] {
      return ids.flatMap(id => (zones.get(id)?.pieces ?? []).filter(({ part }) => part.fight !== 'never' && keep(part)).map(({ mesh, part }) => ({ id, matter: part.matter, name: part.name, mesh: lend(into, mesh, theirs.of[part.matter], id === 'minster') })));
    },
  };
}
export type World = Awaited<ReturnType<typeof createWorld>>;
