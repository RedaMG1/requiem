import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { ActorView } from './actor';
import { createCostume, type Costume } from './costume';
import type { Kit } from './materials';
import { createSkirt } from './skirt';
import { soften } from './film';

/** Vu des lampes et du sol mouillé, jamais de la caméra. */
const UNSEEN = 0x10000000;
/** Son velours est presque noir : il prend plus de lumière que les autres, directe puis ambiante, pour se détacher de la nef. */
const LIT = [1.8, 2] as const;
/** L'or qui passe dans les fissures du masque quand il s'enrage. Elles sont fines : il en faut beaucoup pour les voir depuis la place du joueur. */
const RAGE = [40, 9.5, 1.3] as const;

/** Le Veilleur d'Astra, préparé par `scripts/veilleur.mjs` : son corps, sa robe et sa couronne tiennent en un seul dessin. */
export interface Veilleur extends Costume {
  /** Crâne : il porte le regard, les flammes et le masque. */
  readonly skull: TransformNode;
  /** Où brûlent les bougies de sa couronne, dans le repère du crâne. */
  readonly flames: readonly Vector3[];
  /** Le milieu du masque, dans le même repère. */
  readonly face: Vector3;
  readonly material: PBRMaterial;
}

/** `wanderer` : prépare aussi l'habit des veilleurs errants, qui se battent avec les mêmes bras et les mêmes gestes. */
export function createVeilleur(scene: Scene, actor: ActorView, kit: Kit, { wanderer = false } = {}): Veilleur {
  const part = (name: string) => {
    const mesh = actor.meshes.find(m => m.name === name);
    if (!mesh) throw new Error(`Veilleur : maillage « ${name} » absent`);
    return mesh as Mesh;
  };
  const body = part('Veilleur'), shade = part('Ombre'), hands = part('Mains');
  const skull = actor.head.parent as TransformNode;
  const marks = (skull.metadata as { gltf: { extras: { flames: number[][]; face: number[] } } }).gltf.extras;

  const material = body.material as PBRMaterial;
  material.maxSimultaneousLights = 6;
  // Le velours boit la lumière : presque aucun reflet, sauf sur les fils de métal.
  material.metallicF0Factor = 0.3;
  [material.directIntensity, material.environmentIntensity] = LIT;
  material.enableSpecularAntiAliasing = true;
  // Sans son velours autour, ses mains pâles prendraient toute la lumière : elles brilleraient dans la nuit.
  const pale = material.clone('Mains');
  [pale.directIntensity, pale.environmentIntensity] = [0.7, 0.9];
  pale.albedoColor.scaleInPlace(0.5); // et sa propre lanterne est juste au-dessus
  hands.material = pale;
  for (const one of [material, pale]) soften(one);
  // Le corps allégé ne sert qu'aux ombres et aux reflets.
  shade.layerMask = UNSEEN;

  const rings = (chain: string) => actor.root.getDescendants(false).filter(node => node.name.startsWith(`${chain}.`)).sort((a, b) => a.name.localeCompare(b.name)) as TransformNode[];
  const hips = actor.root.getDescendants(false).find(node => node.name === 'hips') as TransformNode;
  const skirt = createSkirt({ root: actor.root, hips, chest: actor.chest, robe: rings('robe'), cape: rings('cape') }, 4.6);

  const other = wanderer ? createCostume(scene, 'boss', { ...actor, head: skull }, kit) : null;
  let hooded = false;
  const wear = (on: boolean) => {
    hooded = on && other !== null;
    for (const mesh of [body, shade]) mesh.setEnabled(!hooded);
    for (const mesh of [hands, ...(other?.meshes ?? [])]) mesh.setEnabled(hooded);
  };
  wear(false);
  return {
    skull, material,
    flames: marks.flames.map(p => Vector3.FromArray(p)),
    face: Vector3.FromArray(marks.face),
    meshes: other?.meshes ?? [],
    silhouette: [shade, ...(other?.silhouette ?? [])],
    setCracks: amount => material.emissiveColor.set(RAGE[0] * amount, RAGE[1] * amount, RAGE[2] * amount),
    shove: (x, z) => (hooded ? other!.shove?.(x, z) : skirt.shove(x, z)),
    hood: wear,
    update(dtMs, nowMs) {
      if (hooded) other!.update(dtMs, nowMs);
      else skirt.update(dtMs, nowMs);
    },
  };
}
