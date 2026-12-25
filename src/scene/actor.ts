import '@babylonjs/core/Animations/animatable';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { readFile } from '../files';
import { dressHuman } from './flesh';
import type { ArmBones } from './garment';
import { easeGaze, gazeTo } from './gaze';
import { createHands, type Grip, type Whose } from './hands';
import { findLimb, holdShaft } from './reach';
import { bakeClips, ClipPlayer, lookWith, Pose, twistBone } from './pose';
import type { Weapon } from './weapons';

export interface PlayOptions {
  loop?: boolean;
  /** Fondu depuis l'animation précédente. */
  fadeMs?: number;
  /** Multiplicateur de vitesse. */
  speed?: number;
}

export interface ActorView {
  readonly root: TransformNode;
  /** Tête, regard compris : la coiffe s’y accroche. */
  readonly head: TransformNode;
  readonly hand: TransformNode;
  readonly chest: TransformNode;
  readonly arms: readonly [ArmBones, ArmBones];
  readonly weapon: Weapon;
  /** Ce que fait sa main gauche. `null` : elle se ferme d'elle-même sur la poignée quand un geste l'y amène. */
  left: Grip | null;
  /** Ce que fait sa main droite quand elle est vide. Armée, elle tient toujours son arme. */
  right: Grip;
  /** Le corps, puis l'arme. */
  readonly meshes: AbstractMesh[];
  play(clip: string, options?: PlayOptions): void;
  /** Fige l'animation à un instant précis : c'est l'horloge du jeu qui la fait avancer. */
  setClipTime(clip: string, seconds: number, fadeMs?: number): void;
  /** Annonce un nouveau geste : le prochain `setClipTime` part en fondu, même si le geste a le même nom. */
  renew(): void;
  readonly clip: string;
  /** Fléchit le corps, de 0 à 1 : la robe reste au sol et le torse descend. */
  crouch: number;
  /** Torsion du buste, en radians : positive, il se tourne vers sa gauche. */
  twist: number;
  /** Buste qui se ferme vers l'avant, en radians. Négatif, il se cambre. */
  arch: number;
  duration(clip: string): number;
  /** `watched` : ce que le personnage suit des yeux. */
  update(dtMs: number, watched: Vector3 | null): void;
}

export interface ActorDef {
  model: string;
  idle: string;
  position: Vector3;
  /** Angle autour de la verticale, en radians. */
  facing: number;
  scale: number;
  /** Assombrit et teinte un modèle qui a ses propres couleurs. */
  tint?: Color3;
  /** Rehausse le corps : la robe cache la différence, la silhouette s'allonge. */
  lift: number;
  /** Ses gestes sont forgés à ses mesures (`scripts/gestes`) : ils disent eux-mêmes jusqu'où il plie ou tombe. */
  forged?: boolean;
  /** Son arme se tient à deux mains : la gauche va chercher la hampe. */
  twoHands?: boolean;
  /** Forme de ses mains, si elles ont des doigts. */
  hands?: Whose;
  /** Allonge les bras. */
  reach: number;
  /** Épaisseur des bras et des mains. */
  armScale: number;
  /** Avance dans sa boucle de repos, en secondes, pour que tous ne respirent pas ensemble. */
  breath: number;
  /** Le modèle est complet : corps, habits, matières et arme, sous ce nom. Rien d'autre ne l'habille. */
  held?: string;
  /** Part de cette arme, depuis la main, où commence le tranchant qui laisse une traînée. */
  edge?: number;
  /** Elle rougit pour annoncer un coup. */
  hot?: boolean;
  /** Incline l'arme dans la main, en radians. */
  weaponTilt?: number;
}

/** Hauteur de l'os du torse couché, puis debout, en unités du modèle. */
const LYING = 0.25;
const UPRIGHT = 0.6;
/** Part de la hauteur ajoutée que le corps perd en se fléchissant complètement. */
const CROUCH_DEPTH = 0.62;
/** Du milieu de l'autre main à la poignée, en unités du modèle : en deçà, la main se ferme dessus. */
const HANDLE = 0.13;
/** Où la main gauche peut prendre la poignée : loin sous la main droite, ou juste au-dessus. Plus haut, c'est la lame. */
const HANDLE_ENDS = [-0.6, 0.34] as const;
/** Retard des épaules sur les reins dans une torsion. */
const FOLLOW_MS = 38;

export async function loadModel(scene: Scene, name: string) {
  const container = await LoadAssetContainerAsync(await readFile(`assets/${name}.glb`), scene, { pluginExtension: '.glb' });
  container.addAllToScene();
  return container;
}

/** Teinte un modèle. Sans `skin`, ses propres cartes de métal et de rugosité restent en place. */
export function setSurface(meshes: readonly AbstractMesh[], tint: Color3, skin?: { metallic: number; roughness: number }) {
  for (const { material } of meshes) {
    if (!(material instanceof PBRMaterial)) continue;
    material.albedoColor = tint;
    if (skin) Object.assign(material, skin);
    material.maxSimultaneousLights = 6;
  }
}

/** Arme déjà dans la main du modèle, la lame vers le haut de `hand`. */
function heldWeapon(scene: Scene, mesh: AbstractMesh, hand: TransformNode, { edge = 0.35, hot = false }: ActorDef): Weapon {
  const blade = mesh as Mesh;
  blade.computeWorldMatrix(true);
  hand.computeWorldMatrix(true);
  const toHand = blade.getWorldMatrix().multiply(Matrix.Invert(hand.getWorldMatrix()));
  const length = Math.max(...blade.getBoundingInfo().boundingBox.vectors.map(corner => Vector3.TransformCoordinates(corner, toHand).y));
  const node = new TransformNode(`${mesh.name}-weapon`, scene);
  node.parent = hand;
  // Plus claire que le corps, dont elle partage la matière : il faut suivre la lame dans le noir. Une lame qui chauffe, large comme un homme, se voit déjà.
  const steel = (blade.material as PBRMaterial).clone(`${mesh.name}-steel`);
  steel.albedoColor = hot ? Color3.White() : new Color3(1.5, 1.45, 1.4);
  // L'image des fissures, s'il y en a une, ne concerne que le corps : la lame, elle, luit tout entière.
  steel.emissiveTexture = null;
  const calm = new Color3(0.1, 0.09, 0.08).scale(hot ? 0.3 : 1);
  steel.emissiveColor = calm.clone();
  blade.material = steel;
  return {
    node, meshes: [blade], blade, base: new Vector3(0, length * edge, 0), tip: new Vector3(0, length, 0),
    heat(color, amount) {
      if (hot) steel.emissiveColor.set(calm.r + color.r * amount, calm.g + color.g * amount, calm.b + color.b * amount);
    },
  };
}

/** `made` : l'arme fabriquée par le jeu, pour un modèle qui n'a pas la sienne. `gloves` : la matière de ses mains. */
export async function createActor(scene: Scene, def: ActorDef, made: Weapon | null, gloves?: PBRMaterial): Promise<ActorView> {
  const body = await loadModel(scene, def.model);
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
  const skull = find('head');
  const head = new TransformNode(`${def.model}-gaze`, scene);
  head.parent = skull;
  const toHead = new Matrix();
  const seen = new Vector3();
  const hand = find('handslot.r');
  const chest = find('chest');
  for (const name of ['lowerarm.l', 'lowerarm.r', 'wrist.l', 'wrist.r']) find(name).position.scaleInPlace(def.reach);
  for (const name of ['upperarm.l', 'upperarm.r']) find(name).scaling.setAll(def.armScale);
  if (gloves) {
    // Les mains reprennent une matière commune : leur couleur est déjà portée par leurs sommets.
    for (const mesh of body.meshes) if (mesh.name === 'arms') mesh.material = gloves;
  } else if (def.tint) setSurface(body.meshes, def.tint);
  dressHuman(body.meshes);
  const weapon = made ?? heldWeapon(scene, find(def.held!) as AbstractMesh, hand, def);
  if (made) {
    made.node.parent = hand;
    made.node.rotation.set(0, Math.PI, def.weaponTilt ?? 0);
  }
  // Un modèle peut porter plusieurs objets dans la main : ici, il n'en tient qu'un.
  if (def.held) for (const other of body.meshes.filter(m => m !== weapon.blade && m.getTotalVertices() > 0 && m.isDescendantOf(hand))) {
    body.meshes.splice(body.meshes.indexOf(other), 1);
    other.dispose();
  }
  const flesh = body.meshes.filter(m => m.getTotalVertices() > 0 && m !== weapon.blade);
  const armOf = (side: 'l' | 'r'): ArmBones => ({ shoulder: find(`upperarm.${side}`), elbow: find(`lowerarm.${side}`), wrist: find(`wrist.${side}`) });

  const spine = find('spine');
  const { bones, clips } = bakeClips(body.animationGroups);
  const player = new ClipPlayer(clips, new Pose(bones));
  const hands = createHands(body.transformNodes, def.hands);
  const otherHand = find('handslot.l');
  const helper = def.twoHands ? findLimb(root, 'l') : null;
  const toHandle = new Matrix();
  const reached = new Vector3();
  /** Ce que touche l'autre main : la poignée, le plat de la lame, ou rien. On le lit sur l'image d'avant, sans rien recalculer. */
  const touched = (): Grip => {
    hand.getWorldMatrix().invertToRef(toHandle);
    const { x, y, z } = Vector3.TransformCoordinatesToRef(otherHand.getAbsolutePosition(), toHandle, reached);
    if (Math.hypot(x, z) > HANDLE || y < HANDLE_ENDS[0] || y > weapon.tip.y) return 'run';
    return y < HANDLE_ENDS[1] ? 'fist' : 'flat';
  };
  /** Torsion et cambrure du haut du buste : elles suivent celles du bas avec un temps de retard. */
  let followTwist = 0;
  let followArch = 0;

  const view: ActorView = {
    root,
    head,
    hand,
    chest,
    arms: [armOf('l'), armOf('r')],
    weapon,
    meshes: [...flesh, ...weapon.meshes],
    crouch: 0,
    twist: 0,
    arch: 0,
    left: null,
    right: 'soft',
    get clip() {
      return player.top?.clip.name ?? '';
    },
    duration: clip => clips.get(clip)?.seconds ?? 0,
    play(clip, { loop = false, fadeMs: fade = 140, speed = 1 } = {}) {
      player.push(clip, { seconds: loop ? def.breath : 0, speed, loop, manual: false }, fade);
    },
    setClipTime(clip, seconds, fade = 90) {
      player.hold(clip, seconds, fade);
    },
    renew: () => player.renew(),
    update(dtMs, watched) {
      player.update(dtMs);
      if (hands) {
        const armed = weapon.blade.isEnabled(false);
        hands.right.hold(armed ? 'fist' : view.right);
        hands.left.hold(view.left ?? (armed ? touched() : 'soft'));
        hands.left.update(dtMs);
        hands.right.update(dtMs);
      }
      // Le coup part du bassin : les reins tournent, puis les épaules, et la tête reste sur sa cible.
      const catchUp = 1 - Math.exp(-dtMs / FOLLOW_MS);
      followTwist += (view.twist - followTwist) * catchUp;
      followArch += (view.arch - followArch) * catchUp;
      twistBone(spine, view.twist * 0.5, view.arch * 0.45);
      twistBone(chest, followTwist * 0.5, followArch * 0.55);
      twistBone(skull, (view.twist + followTwist) * -0.35, (view.arch + followArch) * -0.3);
      if (def.forged) posture.position.y = def.lift * (1 - view.crouch * CROUCH_DEPTH);
      else {
      // Debout, le corps est rehaussé. À terre, il redescend au sol.
      const height = Vector3.Distance(chest.getAbsolutePosition(), posture.getAbsolutePosition()) / root.scaling.y;
      const standing = Math.min(1, Math.max(0, (chest.getAbsolutePosition().y / root.scaling.y - posture.position.y - LYING) / (UPRIGHT - LYING)));
      posture.position.y = def.lift * standing * Math.min(1, height / UPRIGHT) * (1 - view.crouch * CROUCH_DEPTH);
      }
      if (helper) holdShaft(helper, otherHand, hand);
      if (watched) {
        skull.computeWorldMatrix(true).invertToRef(toHead);
        Vector3.TransformCoordinatesToRef(watched, toHead, seen);
      }
      const { yaw, pitch } = gazeTo(watched && seen);
      head.rotation.set(easeGaze(head.rotation.x, pitch, dtMs), easeGaze(head.rotation.y, yaw, dtMs), 0);
      // Un modèle complet n'a pas de coiffe accrochée à `head` : c'est son crâne qui tourne.
      if (def.held) lookWith(skull, head.rotation.y, head.rotation.x);
    },
  };
  view.play(def.idle, { loop: true, fadeMs: 0 });
  return view;
}
