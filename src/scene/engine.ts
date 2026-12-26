import { Engine } from '@babylonjs/core/Engines/engine';
import { Effect } from '@babylonjs/core/Materials/effect';
import { ColorCurves } from '@babylonjs/core/Materials/colorCurves';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Viewport } from '@babylonjs/core/Maths/math.viewport';
import { MeshoptCompression } from '@babylonjs/core/Meshes/Compression/meshoptCompression';
import { DefaultRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline';
import '@babylonjs/core/Rendering/depthRendererSceneComponent';
import { Scene } from '@babylonjs/core/scene';
import '@babylonjs/loaders/glTF/2.0';
import { createRng } from '../core/rng';
import { createWarmth, type Region } from '../map/glow';
import type { ActorId } from '../core/types';
import type { Lead } from '../data/heroes';
import { createActor, type ActorDef, type ActorView } from './actor';
import { candleSpots, createArena, NAVE, type Mood } from './arena';
import { createCameraRig, type CameraRig } from './camera';
import { CANDLE_COUNT, createCandles, createCrown, type CandleField, type Crown } from './candles';
import { asIs, createCostume, wornAlready, type Costume } from './costume';
import { captureSurroundings, createMist, createWetFloor, noiseTexture } from './environment';
import { type Air, breathe, createAir, GRADE } from './film';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { createKit, loadSkins } from './materials';
import { loadMasonry, type Masonry } from './nave';
import { LEVELS } from './quality';
import { createVeilleur } from './veilleur';
import { createWeapon } from './weapons';

export type SceneErrorCode = 'webgl' | 'assets';

/** Erreur dont le message peut être montré au joueur. */
export class SceneError extends Error {
  readonly code: SceneErrorCode;
  constructor(code: SceneErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.code = code;
  }
}

/** Un décor apporté par la carte, à la place de la nef. */
export interface Stage {
  readonly mood: Mood;
  /** À l'arrivée, puis au départ. */
  show(on: boolean): void;
  update(eye: Vector3, nowMs: number): void;
}

export interface SceneRig {
  /** Qui tient la première place. */
  readonly lead: Lead;
  /** Taille de l'adversaire, comparée au Veilleur. */
  readonly stature: number;
  /** Où se passe le combat. `null` : dans la nef. */
  setStage(stage: Stage | null): void;
  /** Contre qui : le Veilleur, ou un veilleur errant, plus petit, une lanterne pour tête. */
  setOpponent(hooded: boolean): void;
  readonly engine: Engine;
  readonly scene: Scene;
  /** La lueur qui baigne la scène. La carte y ajoute celle de ses fenêtres. */
  readonly air: Air;
  readonly actors: Record<ActorId, ActorView>;
  readonly costumes: Record<ActorId, Costume>;
  readonly candles: CandleField;
  /** Bougies autour de la tête du boss. */
  readonly crown: Crown;
  readonly camera: CameraRig;
  /** Qui chacun suit des yeux. */
  readonly gaze: Record<ActorId, ActorId | null>;
  /** Place de chacun au repos. */
  readonly homes: Record<ActorId, Vector3>;
  /** Orientation de chacun au repos. */
  facing(actor: ActorId): number;
  /** Position à l'écran d'un personnage, en part de la largeur et de la hauteur. */
  project(actor: ActorId): { x: number; y: number };
  /** Où viser un personnage : la poitrine d'un héros, le ventre du boss. */
  aimPoint(actor: ActorId, out: Vector3): void;
  /** Remet tout le monde en place pour un nouveau combat. */
  reset(): void;
  /** Applique un niveau de `LEVELS`. */
  setQuality(level: number): void;
  /** Lumière du jour dans la rosace : 0 pendant le combat, 1 quand le boss est tombé. */
  setDawn(value: number): void;
  /** Multiplie la lumière de toute l'image. */
  setBrightness(value: number): void;
  /** `realMs` : temps écoulé pour le joueur, plus long que `dtMs` pendant un ralenti. */
  update(dtMs: number, nowMs: number, realMs?: number): void;
  render(): void;
  dispose(): void;
}

export const ACTORS: Record<ActorId, ActorDef> = {
  duelist: {
    model: 'duelist', held: 'Rapière', breath: 0, idle: 'Garde', position: new Vector3(0, 0, 4), facing: Math.PI,
    scale: 1.05, lift: 0, reach: 1, armScale: 1, tint: new Color3(0.72, 0.72, 0.72),
  },
  colossus: {
    model: 'colossus', breath: 0.7, idle: '2H_Melee_Idle', position: new Vector3(3.5, 0, 4.5), facing: Math.PI + 0.28,
    scale: 1.26, lift: 0.78, reach: 1.6, armScale: 0.86, twoHands: true,
  },
  mage: {
    model: 'mage', breath: 0.45, idle: 'Idle', position: new Vector3(-3, 0, 5.1), facing: Math.PI - 0.24,
    scale: 1.0, lift: 0.86, reach: 1.75, armScale: 0.72, weaponTilt: -Math.PI / 2,
  },
  boss: {
    model: 'boss', held: 'Lame', hands: 'watcher', edge: 0.55, hot: true, forged: true, breath: 0.2, idle: 'Garde', position: new Vector3(0, 0, -3.4), facing: 0,
    scale: 2.3, lift: 1.35, reach: 2.0, armScale: 0.85,
  },
};

/** Ses habits sont sombres : dans la nef et dans la nuit, il prend un peu plus de lumière que les autres, directe puis ambiante. */
const LIT = [1.7, 1.8] as const;

/** Le corps de celui qui mène. Les mêmes gestes pour les deux. */
export const LEADS: Record<Lead, ActorDef> = {
  duelist: ACTORS.duelist,
  // Depuis le prologue, il se bat avec ce qui reste de son épée.
  brother: { ...ACTORS.duelist, model: 'brother', held: 'Épée brisée', scale: 1, tint: new Color3(1, 1, 1) },
};

/** Taille d'un veilleur errant, comparée au Veilleur. */
const WANDERER_SIZE = 0.72;
const RESIZE_MS = 150;
const DAWN_MS = 2600;
const NAVE_STAGE = { mood: NAVE };
/** Ce que couvre l'image de ses vitraux. */
const NAVE_REGION: Region = { x: -16, z: -23, metres: 42, pixels: 128 };

export function createPipeline(scene: Scene): DefaultRenderingPipeline {
  const pipeline = new DefaultRenderingPipeline('image', true, scene, scene.cameras);
  pipeline.bloomEnabled = true;
  pipeline.bloomThreshold = GRADE.bloomThreshold;
  pipeline.bloomWeight = GRADE.bloomWeight;
  pipeline.bloomKernel = 72;
  pipeline.bloomScale = 0.3;
  pipeline.grainEnabled = true;
  pipeline.grain.intensity = 4;
  pipeline.grain.animated = true;
  const image = pipeline.imageProcessing;
  image.toneMappingEnabled = true;
  image.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  image.exposure = 1.45;
  image.contrast = GRADE.contrast;
  image.vignetteEnabled = true;
  image.vignetteWeight = GRADE.vignette;
  image.vignetteColor = new Color4(0, 0, 0, 0);
  image.vignetteBlendMode = ImageProcessingConfiguration.VIGNETTEMODE_MULTIPLY;
  const curves = new ColorCurves();
  curves.globalSaturation = GRADE.saturation;
  curves.shadowsHue = GRADE.shadowsHue;
  curves.shadowsDensity = GRADE.shadowsDensity;
  image.colorCurvesEnabled = true;
  image.colorCurves = curves;
  return pipeline;
}

/** `shared` et `town` : le moteur et les pierres de la carte, quand le combat s'y joue. */
export async function createScene(canvas: HTMLCanvasElement, shared?: Engine, lead: Lead = 'duelist', town?: Masonry): Promise<SceneRig> {
  let engine: Engine;
  try {
    engine = shared ?? new Engine(canvas, false, { powerPreference: 'high-performance', audioEngine: false });
  } catch (cause) {
    throw new SceneError('webgl', 'Ton navigateur ne peut pas afficher la 3D', { cause });
  }
  const sharpness = 1 / Math.min(window.devicePixelRatio || 1, 1.5);
  if (!shared) engine.setHardwareScalingLevel(sharpness);
  MeshoptCompression.Configuration.decoder.url = `${import.meta.env.BASE_URL}lib/meshopt_decoder.js`;
  // Garde les programmes déjà préparés : revenir à un niveau de qualité connu ne recompile rien.
  Effect.PersistentMode = true;
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.skipPointerMovePicking = true;
  const rng = createRng(1791);

  try {
    const ids = Object.keys(ACTORS) as ActorId[];
    const [skins, masonry] = await Promise.all([loadSkins(scene), loadMasonry(scene, town)]);
    const kit = createKit(scene, skins);
    const { cloth } = kit;
    /** Matière des avant-bras et des mains. */
    const gloves: Partial<Record<ActorId, PBRMaterial>> = { colossus: kit.iron, mage: kit.leather, boss: kit.satin };
    const arena = createArena(scene, masonry);
    const views = await Promise.all(ids.map(id => createActor(scene, id === 'duelist' ? LEADS[lead] : ACTORS[id], id === 'colossus' || id === 'mage' ? createWeapon(scene, id, kit) : null, gloves[id])));
    const actors = Object.fromEntries(ids.map((id, i) => [id, views[i]!])) as Record<ActorId, ActorView>;

    const watcher = createVeilleur(scene, actors.boss, kit, { wanderer: true });
    const costumes: Record<ActorId, Costume> = {
      duelist: lead === 'brother' ? asIs(actors.duelist) : wornAlready(scene, actors.duelist, kit.satin, skins.weave),
      colossus: createCostume(scene, 'colossus', actors.colossus, kit),
      mage: createCostume(scene, 'mage', actors.mage, kit),
      boss: watcher,
    };
    if (lead === 'brother') for (const { material } of actors.duelist.meshes) if (material instanceof PBRMaterial) [material.directIntensity, material.environmentIntensity] = LIT;
    const crown = createCrown(scene, watcher.skull, watcher.flames, 1.25);
    const candles = createCandles(scene, candleSpots(CANDLE_COUNT, rng), rng);
    for (const mesh of ids.flatMap(id => costumes[id].silhouette)) arena.shadows.addShadowCaster(mesh, false);
    for (const id of ids) arena.shadows.addShadowCaster(actors[id].weapon.blade, false);
    for (const mesh of ids.flatMap(id => [...actors[id].meshes, ...costumes[id].meshes])) {
      mesh.receiveShadows = true;
      mesh.alwaysSelectAsActiveMesh = true;
    }
    // La lanterne de l'adversaire baigne la scène : sa robe, les nôtres, le sol et les murs.
    const nave = { sheet: createWarmth(scene, arena.panes, NAVE_REGION).texture, x: NAVE_REGION.x, z: NAVE_REGION.z, metres: NAVE_REGION.metres, panes: 3 };
    const air = createAir({ ...nave, flame: 22 });
    breathe([...ids.flatMap(id => [...actors[id].meshes, ...costumes[id].meshes]), ...arena.stones].map(mesh => mesh.material), air);
    const noise = noiseTexture(scene);
    const mist = createMist(scene, noise);
    const reflected = [...arena.backdrop, candles.flames, candles.wax, crown.flames, actors.boss.weapon.blade, ...ids.flatMap(id => costumes[id].silhouette)];
    const homes = Object.fromEntries(ids.map(id => [id, ACTORS[id].position])) as Record<ActorId, Vector3>;
    const gaze: Record<ActorId, ActorId | null> = { duelist: null, colossus: null, mage: null, boss: null };
    /** Le visage, un peu au-dessus de la base du cou. */
    const faceOf = (id: ActorId) => actors[id].head.getAbsolutePosition().add(new Vector3(0, 0.35 * ACTORS[id].scale, 0));
    const watchedBy = (id: ActorId) => (gaze[id] ? faceOf(gaze[id]) : null);
    const camera = createCameraRig(scene, id => homes[id], () => actors.boss.root.position.clone(), lead === 'brother');
    scene.activeCamera = camera.camera;
    // Avant la prise de vue : la chaîne d'image change les programmes de toutes les matières.
    const wet = createWetFloor(scene, noise, reflected, masonry.paving);
    const pipeline = createPipeline(scene);
    // Un plus, pas une nécessité : sans ces reflets, le jeu reste jouable.
    const reflectNave = () =>
      captureSurroundings(scene, [...arena.stones, ...arena.backdrop, candles.flames, candles.wax]).catch((error: unknown) => console.warn('Reflets de la nef indisponibles', error));
    await reflectNave();
    scene.environmentIntensity = 0.9;
    const image = pipeline.imageProcessing;
    let brightness = 1;
    let stage: Stage | null = null;
    let mirrored = true;
    let dawn = 0;
    let wantedDawn = 0;
    const setQuality = (index: number) => {
      const level = LEVELS[index]!;
      engine.setHardwareScalingLevel(sharpness * level.scale);
      pipeline.samples = level.samples;
      pipeline.fxaaEnabled = level.samples === 1;
      mirrored = level.reflections;
      wet.setEnabled(mirrored && !stage);
      mist.setEnabled(level.mist);
      if (arena.shadows.mapSize !== level.shadows) arena.shadows.mapSize = level.shadows;
      if (cloth.detailMap.isEnabled === level.weave) return;
      cloth.unfreeze();
      cloth.detailMap.isEnabled = level.weave;
      scene.onAfterRenderObservable.addOnce(() => cloth.freeze());
    };

    // Chaque changement de taille refait toutes les images intermédiaires : on attend que la fenêtre ne bouge plus.
    let resizing: ReturnType<typeof setTimeout> | undefined;
    const resize = new ResizeObserver(() => {
      clearTimeout(resizing);
      resizing = setTimeout(() => engine.resize(), RESIZE_MS);
    });
    if (!shared) resize.observe(canvas);
    // Un téléphone peut vider la carte graphique quand on change d'application.
    engine.onContextRestoredObservable.add(() => {
      crown.restore();
      candles.restore();
      void reflectNave();
    });
    const update = (dtMs: number, nowMs: number, realMs = dtMs) => {
      for (const id of ids) {
        actors[id].update(dtMs, watchedBy(id));
        costumes[id].update(dtMs, nowMs);
      }
      camera.update(dtMs, nowMs, realMs);
      candles.update(dtMs, nowMs);
      crown.update(dtMs, nowMs);
      const { glow } = candles;
      dawn += Math.sign(wantedDawn - dawn) * Math.min(Math.abs(wantedDawn - dawn), dtMs / DAWN_MS);
      arena.update(glow, dawn, nowMs);
      mist.update(glow, nowMs);
      air.lamp.copyFrom(watcher.skull.getAbsolutePosition());
      if (stage) stage.update(camera.camera.position, nowMs);
      else wet.update();
      // Pendant l'attente d'un coup, les bords s'assombrissent et la couleur se retire. Un choc éclaire tout.
      const { tension, jolt } = camera;
      image.vignetteWeight = GRADE.vignette + 3.4 * tension;
      image.exposure = ((stage?.mood ?? NAVE).exposure + 0.45 * jolt * jolt) * brightness;
      if (image.colorCurves) image.colorCurves.globalSaturation = GRADE.saturation - 50 * tension;
    };
    const project = (id: ActorId) => {
      const point = actors[id].head.getAbsolutePosition().add(new Vector3(0, id === 'boss' ? -0.6 : 0.5, 0));
      const { x, y } = Vector3.Project(point, Matrix.IdentityReadOnly, scene.getTransformMatrix(), new Viewport(0, 0, 1, 1));
      return { x: Math.min(0.94, Math.max(0.06, x)), y: Math.min(0.8, Math.max(0.14, y)) };
    };
    const aimPoint = (id: ActorId, out: Vector3) => {
      out.copyFrom(actors[id].chest.getAbsolutePosition());
      if (id === 'boss') out.y -= 1.1 * camera.stature;
    };
    const reset = () => {
      for (const id of ids) {
        actors[id].root.position.copyFrom(homes[id]);
        actors[id].root.rotation.set(0, ACTORS[id].facing, 0);
        Object.assign(actors[id], { crouch: 0, twist: 0, arch: 0 });
        gaze[id] = id === 'boss' ? null : 'boss';
        actors[id].weapon.heat(Color3.Black(), 0);
        actors[id].play(ACTORS[id].idle, { loop: true, fadeMs: 0 });
        costumes[id].setCracks(0);
      }
      candles.setLit(CANDLE_COUNT);
      crown.light();
      dawn = wantedDawn = 0;
    };
    const setStage = (next: Stage | null) => {
      if (next === stage) return;
      stage?.show(false);
      stage = next;
      for (const mesh of arena.decor) mesh.setEnabled(!stage);
      wet.setEnabled(mirrored && !stage);
      arena.setMood((stage ?? NAVE_STAGE).mood);
      camera.camera.maxZ = stage ? 420 : 60;
      if (stage) stage.show(true);
      else Object.assign(air, nave);
    };
    const setOpponent = (hooded: boolean) => {
      camera.stature = hooded ? WANDERER_SIZE : 1;
      actors.boss.root.scaling.setAll(ACTORS.boss.scale * camera.stature);
      costumes.boss.hood?.(hooded);
      crown.setEnabled(!hooded);
    };
    reset();
    update(0, 0);
    await scene.whenReadyAsync();
    // Ces matières ne changent plus : inutile de les revérifier à chaque image. L'acier du boss, lui, chauffe.
    for (const material of [...Object.values(kit), ...arena.stones.map(m => m.material), candles.wax.material]) material?.freeze();
    return {
      lead, engine, scene, air, actors, gaze, costumes, candles, crown, camera, homes, project, aimPoint, reset, update,
      facing: id => ACTORS[id].facing,
      setQuality, setStage, setOpponent,
      get stature() {
        return camera.stature;
      },
      setDawn(value) {
        wantedDawn = value;
      },
      setBrightness(value) {
        brightness = value;
      },
      render: () => scene.render(),
      dispose() {
        resize.disconnect();
        clearTimeout(resizing);
        if (shared) scene.dispose();
        else engine.dispose();
      },
    };
  } catch (cause) {
    if (!shared) engine.dispose();
    throw new SceneError('assets', 'Un fichier du jeu n’a pas pu être chargé', { cause });
  }
}
