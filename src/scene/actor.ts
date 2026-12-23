import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import '@babylonjs/core/Animations/animatable';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { readFile } from '../files';

export interface PlayOptions {
  loop?: boolean;
  /** Fondu depuis l'animation précédente. */
  fadeMs?: number;
  /** Multiplicateur de vitesse. */
  speed?: number;
}

export interface ActorView {
  readonly root: TransformNode;
  readonly head: TransformNode;
  readonly hand: TransformNode;
  readonly chest: TransformNode;
  readonly meshes: AbstractMesh[];
  play(clip: string, options?: PlayOptions): void;
  /** Fige l'animation à un instant précis : c'est l'horloge du jeu qui la fait avancer. */
  setClipTime(clip: string, seconds: number): void;
  readonly clip: string;
  duration(clip: string): number;
  update(dtMs: number): void;
}

export interface ActorDef {
  model: string;
  weapon?: string;
  idle: string;
  position: Vector3;
  /** Angle autour de la verticale, en radians. */
  facing: number;
  scale: number;
  /** Assombrit et teinte les couleurs du modèle. */
  tint: Color3;
  /** Rehausse le corps : la robe cache la différence, la silhouette s'allonge. */
  lift: number;
  /** Allonge les bras. */
  reach: number;
  /** Épaisseur des bras et des mains. */
  armScale: number;
  weaponScale?: Vector3;
  /** Incline l'arme dans la main, en radians. */
  weaponTilt?: number;
}

interface Layer {
  group: AnimationGroup;
  seconds: number;
  speed: number;
  loop: boolean;
  weight: number;
  manual: boolean;
}

/** Hauteur de l'os du torse couché, puis debout, en unités du modèle. */
const LYING = 0.25;
const UPRIGHT = 0.6;

export async function loadModel(scene: Scene, name: string) {
  const container = await LoadAssetContainerAsync(await readFile(`assets/${name}.glb`), scene, { pluginExtension: '.glb' });
  container.addAllToScene();
  return container;
}

export function setSurface(meshes: readonly AbstractMesh[], tint: Color3, metallic = 0, roughness = 0.82) {
  for (const mesh of meshes) {
    const { material } = mesh;
    if (!(material instanceof PBRMaterial)) continue;
    material.albedoColor = tint;
    material.metallic = metallic;
    material.roughness = roughness;
    material.maxSimultaneousLights = 6;
  }
}

export async function createActor(scene: Scene, def: ActorDef): Promise<ActorView> {
  const [body, weapon] = await Promise.all([loadModel(scene, def.model), def.weapon ? loadModel(scene, def.weapon) : null]);
  const root = new TransformNode(def.model, scene);
  root.position.copyFrom(def.position);
  root.rotation.y = def.facing;
  root.scaling.setAll(def.scale);
  const posture = new TransformNode(`${def.model}-posture`, scene);
  posture.parent = root;
  for (const node of body.rootNodes) node.parent = posture;

  const find = (name: string): TransformNode => {
    const node = [...body.transformNodes, ...body.meshes].find(n => n.name === name);
    if (!node) throw new Error(`${def.model} : nœud « ${name} » absent`);
    return node;
  };
  const head = find('head');
  const hand = find('handslot.r');
  const chest = find('chest');
  // Du modèle d'origine on ne garde que les bras : tout le reste est caché par le costume.
  for (const mesh of body.meshes) if (mesh.getTotalVertices() > 0 && !/_Arm(Left|Right)/.test(mesh.name)) mesh.setEnabled(false);
  for (const name of ['lowerarm.l', 'lowerarm.r', 'wrist.l', 'wrist.r']) find(name).position.scaleInPlace(def.reach);
  for (const name of ['upperarm.l', 'upperarm.r']) find(name).scaling.setAll(def.armScale);
  setSurface(body.meshes, def.tint);
  if (weapon) {
    for (const node of weapon.rootNodes) {
      node.parent = hand;
      (node as TransformNode).rotationQuaternion = null;
      (node as TransformNode).rotation.set(0, Math.PI, def.weaponTilt ?? 0);
      if (def.weaponScale) (node as TransformNode).scaling.copyFrom(def.weaponScale);
    }
    setSurface(weapon.meshes, new Color3(0.75, 0.72, 0.7), 0.55, 0.38);
  }

  const groups = new Map(body.animationGroups.map(group => [group.name, group]));
  for (const group of groups.values()) group.stop();
  const layers: Layer[] = [];
  let fadeMs = 1;

  const start = (clip: string): AnimationGroup => {
    const group = groups.get(clip);
    if (!group) throw new Error(`${def.model} : animation « ${clip} » absente`);
    group.start(false);
    group.pause();
    return group;
  };
  const push = (clip: string, layer: Omit<Layer, 'group' | 'weight'>, fade: number) => {
    // Une animation relancée reprend sa place : deux couches du même groupe se contrediraient.
    const existing = layers.findIndex(l => l.group.name === clip);
    if (existing >= 0) layers.splice(existing, 1);
    layers.push({ ...layer, group: start(clip), weight: layers.length === 0 || fade <= 0 ? 1 : 0 });
    fadeMs = Math.max(1, fade);
  };
  const lengthOf = (group: AnimationGroup) => (group.to - group.from) / (group.targetedAnimations[0]?.animation.framePerSecond ?? 60);

  const view: ActorView = {
    root,
    head,
    hand,
    chest,
    meshes: [...body.meshes, ...(weapon?.meshes ?? [])].filter(m => m.getTotalVertices() > 0 && m.isEnabled()),
    get clip() {
      return layers.at(-1)?.group.name ?? '';
    },
    duration: clip => {
      const group = groups.get(clip);
      return group ? lengthOf(group) : 0;
    },
    play(clip, { loop = false, fadeMs: fade = 140, speed = 1 } = {}) {
      push(clip, { seconds: 0, speed, loop, manual: false }, fade);
    },
    setClipTime(clip, seconds) {
      const top = layers.at(-1);
      if (top?.group.name !== clip || !top.manual) push(clip, { seconds, speed: 1, loop: false, manual: true }, 90);
      layers.at(-1)!.seconds = seconds;
    },
    update(dtMs) {
      const top = layers.at(-1);
      if (!top) return;
      top.weight = Math.min(1, top.weight + dtMs / fadeMs);
      let rest = 1 - top.weight;
      for (let i = layers.length - 2; i >= 0; i--) {
        const layer = layers[i]!;
        layer.weight = Math.min(layer.weight, rest);
        rest = Math.max(0, rest - layer.weight);
        if (layer.weight > 0.001) continue;
        layer.group.stop();
        layers.splice(i, 1);
      }
      for (const layer of layers) {
        const length = lengthOf(layer.group);
        if (!layer.manual) layer.seconds += (dtMs / 1000) * layer.speed;
        const at = layer.loop && length > 0 ? layer.seconds % length : Math.min(Math.max(0, layer.seconds), length);
        const fps = layer.group.targetedAnimations[0]?.animation.framePerSecond ?? 60;
        layer.group.setWeightForAllAnimatables(layer.weight);
        layer.group.goToFrame(layer.group.from + at * fps, layers.length > 1);
      }
      // Debout, le corps est rehaussé. À terre, il redescend au sol.
      const height = Vector3.Distance(chest.getAbsolutePosition(), posture.getAbsolutePosition()) / def.scale;
      const standing = Math.min(1, Math.max(0, (chest.getAbsolutePosition().y / def.scale - posture.position.y - LYING) / (UPRIGHT - LYING)));
      posture.position.y = def.lift * standing * Math.min(1, height / UPRIGHT);
    },
  };
  view.play(def.idle, { loop: true, fadeMs: 0 });
  return view;
}
