import { Engine } from '@babylonjs/core/Engines/engine';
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
import type { ActorId } from '../core/types';
import { createActor, type ActorDef, type ActorView } from './actor';
import { candleSpots, createArena } from './arena';
import { createCameraRig, type CameraRig } from './camera';
import { attachCandles, CANDLE_COUNT, createCandles, type CandleField } from './candles';
import { createCostume, CROWN, type Costume } from './costume';

export type SceneErrorCode = 'webgl' | 'assets';

/** Erreur dont le message peut être montré au joueur. */
export class SceneError extends Error {
  readonly code: SceneErrorCode;
  constructor(code: SceneErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.code = code;
  }
}

export interface SceneRig {
  readonly engine: Engine;
  readonly scene: Scene;
  readonly actors: Record<ActorId, ActorView>;
  readonly costumes: Record<ActorId, Costume>;
  readonly candles: CandleField;
  readonly camera: CameraRig;
  /** Place de chacun au repos. */
  readonly homes: Record<ActorId, Vector3>;
  /** Position à l'écran d'un personnage, en part de la largeur et de la hauteur. */
  project(actor: ActorId): { x: number; y: number };
  /** Remet tout le monde en place pour un nouveau combat. */
  reset(): void;
  /** Baisse la résolution : 1 est la pleine qualité. */
  setQuality(scale: number): void;
  update(dtMs: number, nowMs: number): void;
  render(): void;
  dispose(): void;
}

export const ACTORS: Record<ActorId, ActorDef> = {
  duelist: {
    model: 'duelist', weapon: 'sword_1handed', idle: 'Idle', position: new Vector3(0, 0, 4), facing: Math.PI,
    scale: 1.05, lift: 0.78, reach: 1.75, armScale: 0.74, tint: new Color3(0.16, 0.1, 0.1), weaponScale: new Vector3(0.75, 1.75, 0.8),
  },
  colossus: {
    model: 'colossus', weapon: 'axe_2handed', idle: '2H_Melee_Idle', position: new Vector3(3.5, 0, 4.5), facing: Math.PI + 0.28,
    scale: 1.26, lift: 0.78, reach: 1.6, armScale: 0.86, tint: new Color3(0.2, 0.16, 0.14), weaponScale: new Vector3(1.0, 1.35, 1.0),
  },
  mage: {
    model: 'mage', weapon: 'staff', idle: 'Idle', position: new Vector3(-3, 0, 5.1), facing: Math.PI - 0.24,
    scale: 1.0, lift: 0.86, reach: 1.75, armScale: 0.72, tint: new Color3(0.14, 0.13, 0.16), weaponScale: new Vector3(1.0, 1.75, 1.0), weaponTilt: -Math.PI / 2,
  },
  boss: {
    model: 'boss', weapon: 'sword_2handed', idle: 'Idle_Combat', position: new Vector3(0, 0, -3.4), facing: 0,
    scale: 2.3, lift: 1.35, reach: 2.0, armScale: 0.85, tint: new Color3(0.42, 0.38, 0.35), weaponScale: new Vector3(1.05, 1.9, 1.05),
  },
};

function createPipeline(scene: Scene): void {
  const pipeline = new DefaultRenderingPipeline('image', true, scene, scene.cameras);
  pipeline.samples = 4;
  pipeline.fxaaEnabled = true;
  pipeline.bloomEnabled = true;
  pipeline.bloomThreshold = 0.62;
  pipeline.bloomWeight = 0.42;
  pipeline.bloomKernel = 72;
  pipeline.bloomScale = 0.5;
  pipeline.grainEnabled = true;
  pipeline.grain.intensity = 4;
  pipeline.grain.animated = true;
  const image = pipeline.imageProcessing;
  image.toneMappingEnabled = true;
  image.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  image.exposure = 1.45;
  image.contrast = 1.22;
  image.vignetteEnabled = true;
  image.vignetteWeight = 3.2;
  image.vignetteColor = new Color4(0, 0, 0, 0);
  image.vignetteBlendMode = ImageProcessingConfiguration.VIGNETTEMODE_MULTIPLY;
  const curves = new ColorCurves();
  curves.globalSaturation = -22;
  curves.shadowsHue = 15;
  curves.shadowsDensity = 40;
  image.colorCurvesEnabled = true;
  image.colorCurves = curves;
}

export async function createScene(canvas: HTMLCanvasElement): Promise<SceneRig> {
  let engine: Engine;
  try {
    engine = new Engine(canvas, false, { powerPreference: 'high-performance', audioEngine: false });
  } catch (cause) {
    throw new SceneError('webgl', 'Ton navigateur ne peut pas afficher la 3D', { cause });
  }
  const sharpness = 1 / Math.min(window.devicePixelRatio || 1, 1.5);
  engine.setHardwareScalingLevel(sharpness);
  MeshoptCompression.Configuration.decoder.url = `${import.meta.env.BASE_URL}lib/meshopt_decoder.js`;
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.skipPointerMovePicking = true;
  const rng = createRng(1791);

  try {
    const ids = Object.keys(ACTORS) as ActorId[];
    const [arena, ...views] = await Promise.all([createArena(scene, rng), ...ids.map(id => createActor(scene, ACTORS[id]))]);
    const actors = Object.fromEntries(ids.map((id, i) => [id, views[i]!])) as Record<ActorId, ActorView>;

    const costumes = Object.fromEntries(ids.map(id => [id, createCostume(scene, id, actors[id])])) as Record<ActorId, Costume>;
    const crown = attachCandles(scene, actors.boss.head, CROWN, 1.25);
    const candles = createCandles(scene, candleSpots(CANDLE_COUNT, rng), rng);
    for (const mesh of ids.flatMap(id => [...actors[id].meshes, ...costumes[id].meshes])) {
      arena.shadows.addShadowCaster(mesh, false);
      mesh.receiveShadows = true;
      mesh.alwaysSelectAsActiveMesh = true;
    }
    const homes = Object.fromEntries(ids.map(id => [id, ACTORS[id].position])) as Record<ActorId, Vector3>;
    const camera = createCameraRig(scene, id => homes[id], () => actors.boss.root.position.clone());
    scene.activeCamera = camera.camera;
    createPipeline(scene);

    const resize = new ResizeObserver(() => engine.resize());
    resize.observe(canvas);
    const update = (dtMs: number, nowMs: number) => {
      for (const id of ids) {
        actors[id].update(dtMs);
        costumes[id].update(dtMs, nowMs);
      }
      camera.update(dtMs, nowMs);
      candles.update(dtMs, nowMs);
      crown.update(nowMs);
      arena.update(candles.glow, nowMs);
    };
    const project = (id: ActorId) => {
      const point = actors[id].head.getAbsolutePosition().add(new Vector3(0, id === 'boss' ? -0.6 : 0.5, 0));
      const { x, y } = Vector3.Project(point, Matrix.IdentityReadOnly, scene.getTransformMatrix(), new Viewport(0, 0, 1, 1));
      return { x: Math.min(0.94, Math.max(0.06, x)), y: Math.min(0.8, Math.max(0.14, y)) };
    };
    const reset = () => {
      for (const id of ids) {
        actors[id].root.position.copyFrom(homes[id]);
        actors[id].root.rotation.y = ACTORS[id].facing;
        actors[id].play(ACTORS[id].idle, { loop: true, fadeMs: 0 });
        costumes[id].setCracks(0);
      }
      candles.setLit(CANDLE_COUNT);
    };
    update(0, 0);
    await scene.whenReadyAsync();
    return {
      engine, scene, actors, costumes, candles, camera, homes, project, reset, update,
      setQuality: scale => engine.setHardwareScalingLevel(sharpness * scale),
      render: () => scene.render(),
      dispose() {
        resize.disconnect();
        engine.dispose();
      },
    };
  } catch (cause) {
    engine.dispose();
    throw new SceneError('assets', 'Un fichier du jeu n’a pas pu être chargé', { cause });
  }
}
