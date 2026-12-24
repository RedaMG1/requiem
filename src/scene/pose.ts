import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';

/** Images par seconde des gestes d'origine. Entre deux images, on mélange. */
const RATE = 30;
/** Par os et par image : quatre nombres pour sa rotation, trois pour sa position. */
const STRIDE = 7;
/** Ces gestes tournent sur eux-mêmes. La mise en scène s'en charge : sinon les deux tours s'additionnent, ou s'annulent. */
const TURNED_BY_SCENE = new Set(['2H_Melee_Attack_Spinning']);

export interface Bone {
  node: TransformNode;
  /** Vrai si un geste déplace cet os : sinon on ne touche jamais à sa position. */
  moves: boolean;
}

export interface Clip {
  name: string;
  seconds: number;
  frames: number;
  data: Float32Array;
}

interface Key {
  frame: number;
  value: Quaternion | Vector3;
}

/** Valeur entre deux clés. `cursor` avance avec le temps : les images se lisent dans l'ordre. */
function between(keys: readonly Key[], frame: number, cursor: number, out: Quaternion | Vector3): number {
  let i = cursor;
  while (i < keys.length - 2 && keys[i + 1]!.frame <= frame) i += 1;
  const a = keys[i]!, b = keys[Math.min(i + 1, keys.length - 1)]!;
  const f = b.frame > a.frame ? Math.min(1, Math.max(0, (frame - a.frame) / (b.frame - a.frame))) : 0;
  if (out instanceof Quaternion) Quaternion.SlerpToRef(a.value as Quaternion, b.value as Quaternion, f, out);
  else Vector3.LerpToRef(a.value as Vector3, b.value as Vector3, f, out);
  return i;
}

/**
 * Relit chaque geste une fois pour toutes dans un tableau de nombres, puis jette les animations d'origine.
 * Les fichiers ne gardent que ce qui bouge : un os dont un geste ne parle pas y est tenu au repos.
 * À appeler avant de jouer quoi que ce soit : la pose présente est prise pour celle du repos.
 */
export function bakeClips(groups: readonly AnimationGroup[]): { bones: Bone[]; clips: Map<string, Clip> } {
  const bones: Bone[] = [];
  const indexOf = new Map<TransformNode, number>();
  for (const { targetedAnimations } of groups) {
    for (const { target, animation } of targetedAnimations) {
      const node = target as TransformNode;
      if (!indexOf.has(node)) {
        indexOf.set(node, bones.length);
        bones.push({ node, moves: false });
      }
      if (animation.targetProperty === 'position') bones[indexOf.get(node)!]!.moves = true;
    }
  }
  for (const { node } of bones) node.rotationQuaternion ??= Quaternion.FromEulerVector(node.rotation);

  const rotation = new Quaternion();
  const position = new Vector3();
  const clips = new Map<string, Clip>();
  for (const group of groups) {
    const fps = group.targetedAnimations[0]?.animation.framePerSecond ?? 60;
    const seconds = (group.to - group.from) / fps;
    const frames = Math.max(1, Math.round(seconds * RATE) + 1);
    const data = new Float32Array(frames * bones.length * STRIDE);
    bones.forEach(({ node }, b) => {
      for (let f = 0; f < frames; f++) {
        const at = (f * bones.length + b) * STRIDE;
        node.rotationQuaternion!.toArray(data, at);
        node.position.toArray(data, at + 4);
      }
    });
    for (const { target, animation } of group.targetedAnimations) {
      const b = indexOf.get(target as TransformNode)!;
      const turns = animation.targetProperty === 'rotationQuaternion';
      if (!turns && animation.targetProperty !== 'position') continue;
      if (turns && TURNED_BY_SCENE.has(group.name) && target.name === 'root') continue;
      const keys = animation.getKeys() as Key[];
      let cursor = 0;
      for (let f = 0; f < frames; f++) {
        const at = (f * bones.length + b) * STRIDE;
        cursor = between(keys, group.from + Math.min(f / RATE, seconds) * fps, cursor, turns ? rotation : position);
        if (turns) rotation.toArray(data, at);
        else position.toArray(data, at + 4);
      }
    }
    clips.set(group.name, { name: group.name, seconds, frames, data });
  }
  for (const group of [...groups]) group.dispose();
  return { bones, clips };
}

/** Pose d'un corps : un mélange de gestes, chacun à son instant et avec son poids. Ne jette rien en mémoire. */
export class Pose {
  private readonly sum: Float32Array;
  private weight = 0;

  constructor(private readonly bones: readonly Bone[]) {
    this.sum = new Float32Array(bones.length * STRIDE);
  }

  clear(): void {
    this.sum.fill(0);
    this.weight = 0;
  }

  add({ data, frames, seconds }: Clip, at: number, weight: number): void {
    if (weight <= 0) return;
    const { sum } = this;
    const count = this.bones.length;
    const time = Math.min(Math.max(0, at), seconds) * RATE;
    const first = Math.min(frames - 1, Math.floor(time));
    const next = Math.min(frames - 1, first + 1);
    const f = time - first;
    for (let b = 0; b < count; b++) {
      const i = (first * count + b) * STRIDE, j = (next * count + b) * STRIDE, o = b * STRIDE;
      // Deux quaternions opposés disent la même rotation : on garde celui qui est du bon côté.
      const near = data[i]! * data[j]! + data[i + 1]! * data[j + 1]! + data[i + 2]! * data[j + 2]! + data[i + 3]! * data[j + 3]! < 0 ? -f : f;
      const x = data[i]! * (1 - f) + data[j]! * near;
      const y = data[i + 1]! * (1 - f) + data[j + 1]! * near;
      const z = data[i + 2]! * (1 - f) + data[j + 2]! * near;
      const w = data[i + 3]! * (1 - f) + data[j + 3]! * near;
      const side = sum[o]! * x + sum[o + 1]! * y + sum[o + 2]! * z + sum[o + 3]! * w < 0 ? -weight : weight;
      sum[o]! += x * side;
      sum[o + 1]! += y * side;
      sum[o + 2]! += z * side;
      sum[o + 3]! += w * side;
      for (let k = 4; k < STRIDE; k++) sum[o + k]! += (data[i + k]! * (1 - f) + data[j + k]! * f) * weight;
    }
    this.weight += weight;
  }

  apply(): void {
    const { sum, bones, weight } = this;
    if (weight <= 0) return;
    for (let b = 0; b < bones.length; b++) {
      const { node, moves } = bones[b]!;
      const o = b * STRIDE;
      const length = Math.hypot(sum[o]!, sum[o + 1]!, sum[o + 2]!, sum[o + 3]!) || 1;
      node.rotationQuaternion!.copyFromFloats(sum[o]! / length, sum[o + 1]! / length, sum[o + 2]! / length, sum[o + 3]! / length);
      if (moves) node.position.copyFromFloats(sum[o + 4]! / weight, sum[o + 5]! / weight, sum[o + 6]! / weight);
    }
  }
}

export interface Playback {
  seconds: number;
  speed: number;
  loop: boolean;
  /** Vrai si la mise en scène fixe elle-même l'instant du geste. */
  manual: boolean;
}

interface Layer extends Playback {
  clip: Clip;
  weight: number;
}

/** Enchaîne les gestes en fondu. Le même geste peut se succéder à lui-même : l'ancien s'efface pendant que le nouveau démarre. */
export class ClipPlayer {
  private readonly layers: Layer[] = [];
  private fadeMs = 1;
  private renewed = false;

  constructor(private readonly clips: ReadonlyMap<string, Clip>, private readonly pose: Pose) {}

  get top(): Readonly<Layer> | undefined {
    return this.layers.at(-1);
  }

  push(name: string, playback: Playback, fadeMs: number): void {
    const clip = this.clips.get(name);
    if (!clip) throw new Error(`animation « ${name} » absente`);
    this.layers.push({ ...playback, clip, weight: this.layers.length === 0 || fadeMs <= 0 ? 1 : 0 });
    this.fadeMs = Math.max(1, fadeMs);
  }

  /** Montre ce geste à cet instant précis. Il n'arrive en fondu que s'il est nouveau, ou annoncé par `renew`. */
  hold(name: string, seconds: number, fadeMs: number): void {
    const top = this.layers.at(-1);
    if (this.renewed || top?.clip.name !== name || !top.manual) this.push(name, { seconds, speed: 1, loop: false, manual: true }, fadeMs);
    else top.seconds = seconds;
    this.renewed = false;
  }

  /** Le prochain geste est un nouveau départ, même s'il porte le même nom : il arrivera en fondu. */
  renew(): void {
    this.renewed = true;
  }

  update(dtMs: number): void {
    const { layers, pose } = this;
    const top = layers.at(-1);
    if (!top) return;
    top.weight = Math.min(1, top.weight + dtMs / this.fadeMs);
    let rest = 1 - top.weight;
    for (let i = layers.length - 2; i >= 0; i--) {
      const layer = layers[i]!;
      layer.weight = Math.min(layer.weight, rest);
      rest = Math.max(0, rest - layer.weight);
      if (layer.weight <= 0.001) layers.splice(i, 1);
    }
    pose.clear();
    for (const layer of layers) {
      const { seconds: length } = layer.clip;
      if (!layer.manual) layer.seconds += (dtMs / 1000) * layer.speed;
      pose.add(layer.clip, layer.loop && length > 0 ? layer.seconds % length : layer.seconds, layer.weight);
    }
    pose.apply();
  }
}

const extra = new Quaternion();

/** Tourne et cambre un os par-dessus son geste, dans le repère de ce qui le porte. */
export function twistBone({ rotationQuaternion }: TransformNode, yaw: number, pitch: number): void {
  if (!rotationQuaternion || (yaw === 0 && pitch === 0)) return;
  Quaternion.RotationYawPitchRollToRef(yaw, pitch, 0, extra);
  extra.multiplyToRef(rotationQuaternion, rotationQuaternion);
}

/** Tourne un os dans son propre repère : la tête, vers ce qu'elle regarde. */
export function lookWith({ rotationQuaternion }: TransformNode, yaw: number, pitch: number): void {
  if (!rotationQuaternion || (yaw === 0 && pitch === 0)) return;
  Quaternion.RotationYawPitchRollToRef(yaw, pitch, 0, extra);
  rotationQuaternion.multiplyToRef(extra, rotationQuaternion);
}
