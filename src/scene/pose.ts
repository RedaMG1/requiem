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
  private settled = false;
  /** Pose montrée, et la précédente : c'est de là, et à cette vitesse, que part le geste suivant. */
  private shown: Float32Array;
  private before: Float32Array;
  /** Écart entre cette pose et le nouveau geste, et vitesse de cet écart : trois nombres pour la rotation, trois pour la place. */
  private readonly gap: Float32Array;
  private readonly drift: Float32Array;
  /** Temps écoulé entre les deux dernières poses, en ms. 0 : on ne sait rien de la vitesse. */
  private stepMs = 0;
  private known = false;

  constructor(private readonly bones: readonly Bone[]) {
    this.sum = new Float32Array(bones.length * STRIDE);
    this.shown = new Float32Array(bones.length * STRIDE);
    this.before = new Float32Array(bones.length * STRIDE);
    this.gap = new Float32Array(bones.length * 6);
    this.drift = new Float32Array(bones.length * 6);
  }

  clear(): void {
    this.sum.fill(0);
    this.weight = 0;
    this.settled = false;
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

  /** Ramène la somme à une vraie pose : des rotations de longueur un, des places moyennes. */
  private settle(): void {
    const { sum, weight } = this;
    if (this.settled) return;
    this.settled = true;
    const share = 1 / weight;
    for (let o = 0; o < sum.length; o += STRIDE) {
      const x = sum[o]!, y = sum[o + 1]!, z = sum[o + 2]!, w = sum[o + 3]!;
      const unit = 1 / (Math.sqrt(x * x + y * y + z * z + w * w) || 1);
      sum[o] = x * unit;
      sum[o + 1] = y * unit;
      sum[o + 2] = z * unit;
      sum[o + 3] = w * unit;
      sum[o + 4]! *= share;
      sum[o + 5]! *= share;
      sum[o + 6]! *= share;
    }
    this.weight = 1;
  }

  apply(): void {
    const { sum, bones } = this;
    if (this.weight <= 0) return;
    this.settle();
    for (let b = 0; b < bones.length; b++) {
      const { node, moves } = bones[b]!;
      const o = b * STRIDE;
      node.rotationQuaternion!.copyFromFloats(sum[o]!, sum[o + 1]!, sum[o + 2]!, sum[o + 3]!);
      if (moves) node.position.copyFromFloats(sum[o + 4]!, sum[o + 5]!, sum[o + 6]!);
    }
  }

  /**
   * Retient l'écart entre ce qu'on montrait et le geste qui commence, et la vitesse de cet écart.
   * `next` : le nouveau geste, `at` où il commence, `rate` à quelle vitesse il avance, `ms` le temps que l'écart mettra à s'éteindre.
   */
  depart(next: Clip, at: number, rate: number, ms: number): void {
    const { shown, before, gap, drift, bones, stepMs } = this;
    const perMs = stepMs > 0 ? 1 / stepMs : 0;
    // Le nouveau geste a lui aussi sa vitesse : l'écart part à la différence des deux.
    const ahead = (rate * PROBE_MS) / 1000;
    this.clear();
    this.add(next, at + ahead, 1);
    this.settle();
    for (let b = 0; b < bones.length; b++) {
      const o = b * STRIDE;
      turnBetween(this.before, o, shown, o, spin);
      for (let k = 0; k < 3; k++) drift[b * 6 + k] = spin[k]! * perMs;
      for (let k = 0; k < 3; k++) drift[b * 6 + 3 + k] = (shown[o + 4 + k]! - before[o + 4 + k]!) * perMs;
    }
    // `before` ne sert plus à rien d'autre : on y garde la pose sondée, le temps du calcul.
    before.set(this.sum);
    this.clear();
    this.add(next, at, 1);
    this.settle();
    const { sum } = this;
    for (let b = 0; b < bones.length; b++) {
      const o = b * STRIDE;
      turnBetween(sum, o, before, o, spin);
      for (let k = 0; k < 3; k++) drift[b * 6 + k]! -= spin[k]! / PROBE_MS;
      for (let k = 0; k < 3; k++) drift[b * 6 + 3 + k]! -= (before[o + 4 + k]! - sum[o + 4 + k]!) / PROBE_MS;
      turnBetween(sum, o, shown, o, spin);
      for (let k = 0; k < 3; k++) gap[b * 6 + k] = spin[k]!;
      for (let k = 0; k < 3; k++) gap[b * 6 + 3 + k] = shown[o + 4 + k]! - sum[o + 4 + k]!;
      // Un bras coupé en plein élan dépasse un peu, puis revient. Un peu seulement.
      const fling = Math.hypot(drift[b * 6]!, drift[b * 6 + 1]!, drift[b * 6 + 2]!) * ms;
      if (fling > MOST_FLING) for (let k = 0; k < 3; k++) drift[b * 6 + k]! *= MOST_FLING / fling;
    }
    before.set(shown);
  }

  /** Ajoute ce qui reste de l'écart, `t` ms après le départ d'une transition de `ms`. */
  carry(t: number, ms: number): void {
    this.settle();
    const x = Math.min(1, t / ms);
    const left = (1 - x) ** 3;
    // L'écart et sa vitesse s'éteignent ensemble, sans à-coup ni à un bout ni à l'autre.
    const stay = left * (1 + 3 * x + 6 * x * x);
    const slide = left * x * (1 + 3 * x) * ms;
    const { sum, gap, drift, bones } = this;
    for (let b = 0; b < bones.length; b++) {
      const o = b * STRIDE, g = b * 6;
      let rx = gap[g]! * stay + drift[g]! * slide, ry = gap[g + 1]! * stay + drift[g + 1]! * slide, rz = gap[g + 2]! * stay + drift[g + 2]! * slide;
      const angle = Math.sqrt(rx * rx + ry * ry + rz * rz);
      if (angle > 1e-5) {
        const s = Math.sin(angle / 2) / angle, w = Math.cos(angle / 2);
        rx *= s;
        ry *= s;
        rz *= s;
        const ax = sum[o]!, ay = sum[o + 1]!, az = sum[o + 2]!, aw = sum[o + 3]!;
        sum[o] = w * ax + rx * aw + ry * az - rz * ay;
        sum[o + 1] = w * ay - rx * az + ry * aw + rz * ax;
        sum[o + 2] = w * az + rx * ay - ry * ax + rz * aw;
        sum[o + 3] = w * aw - rx * ax - ry * ay - rz * az;
      }
      if (bones[b]!.moves) for (let k = 3; k < 6; k++) sum[o + 1 + k]! += gap[g + k]! * stay + drift[g + k]! * slide;
    }
  }

  /** Garde la pose montrée, pour en connaître la vitesse. */
  remember(dtMs: number): void {
    // Image figée : la vitesse reste celle d'avant.
    if (dtMs <= 0 && this.stepMs > 0) return;
    const old = this.before;
    this.before = this.shown;
    this.shown = old;
    old.set(this.sum);
    this.stepMs = this.known ? dtMs : 0;
    this.known = true;
  }
}

/** Élan gardé au plus par un os, en radians par durée de transition : il dépasse alors d'une vingtaine de degrés. */
const MOST_FLING = 2.4;
/** Temps sur lequel on mesure la vitesse d'un geste. */
const PROBE_MS = 8;
const spin = new Float32Array(3);

/** Rotation qui mène de `a` à `b`, par le plus court chemin : un axe multiplié par un angle. */
function turnBetween(a: Float32Array, i: number, b: Float32Array, j: number, out: Float32Array): void {
  const ax = -a[i]!, ay = -a[i + 1]!, az = -a[i + 2]!, aw = a[i + 3]!;
  const bx = b[j]!, by = b[j + 1]!, bz = b[j + 2]!, bw = b[j + 3]!;
  let x = bw * ax + bx * aw + by * az - bz * ay;
  let y = bw * ay - bx * az + by * aw + bz * ax;
  let z = bw * az + bx * ay - by * ax + bz * aw;
  let w = bw * aw - bx * ax - by * ay - bz * az;
  if (w < 0) {
    x = -x;
    y = -y;
    z = -z;
    w = -w;
  }
  const s = Math.sqrt(x * x + y * y + z * z);
  const k = s > 1e-6 ? (2 * Math.atan2(s, w)) / s : 2;
  out[0] = x * k;
  out[1] = y * k;
  out[2] = z * k;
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
}

/** Une transition dure ce temps par ms de fondu demandé : elle part et arrive en douceur, là où un fondu va droit. */
const STRETCH = 1.5;

/**
 * Enchaîne les gestes par inertie. Un nouveau geste joue seul, tout de suite : le corps, lui, part de la pose et de la vitesse
 * qu'il avait vraiment, et l'écart s'éteint en douceur. Rien ne glisse entre deux gestes, et une seule pose est calculée par image.
 */
export class ClipPlayer {
  private layer: Layer | undefined;
  private renewed = false;
  /** Transition en cours : temps écoulé et durée. */
  private sinceMs = 0;
  private lastMs = 0;
  private starting = false;

  constructor(private readonly clips: ReadonlyMap<string, Clip>, private readonly pose: Pose) {}

  get top(): Readonly<Layer> | undefined {
    return this.layer;
  }

  push(name: string, playback: Playback, fadeMs: number): void {
    const clip = this.clips.get(name);
    if (!clip) throw new Error(`animation « ${name} » absente`);
    // Le premier geste, et un fondu nul, s'installent d'un coup.
    const from = this.layer !== undefined && fadeMs > 0;
    this.layer = { ...playback, clip };
    this.starting = from;
    this.sinceMs = 0;
    this.lastMs = from ? fadeMs * STRETCH : 0;
  }

  /** Montre ce geste à cet instant précis. Il n'arrive en fondu que s'il est nouveau, ou annoncé par `renew`. */
  hold(name: string, seconds: number, fadeMs: number): void {
    const top = this.layer;
    if (this.renewed || top?.clip.name !== name || !top.manual) this.push(name, { seconds, speed: 1, loop: false, manual: true }, fadeMs);
    else top.seconds = seconds;
    this.renewed = false;
  }

  /** Le prochain geste est un nouveau départ, même s'il porte le même nom : il arrivera en fondu. */
  renew(): void {
    this.renewed = true;
  }

  update(dtMs: number): void {
    const { layer, pose } = this;
    if (!layer) return;
    const { seconds: length } = layer.clip;
    if (this.starting) {
      this.starting = false;
      // Un geste posé à son premier instant y attend souvent : une parade, avant le choc.
      pose.depart(layer.clip, layer.seconds, layer.manual && layer.seconds === 0 ? 0 : layer.speed, this.lastMs);
    }
    if (!layer.manual) layer.seconds += (dtMs / 1000) * layer.speed;
    pose.clear();
    pose.add(layer.clip, layer.loop && length > 0 ? layer.seconds % length : layer.seconds, 1);
    if (this.sinceMs < this.lastMs) {
      this.sinceMs += dtMs;
      pose.carry(this.sinceMs, this.lastMs);
    }
    pose.apply();
    pose.remember(dtMs);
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
