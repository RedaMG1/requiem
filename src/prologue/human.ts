import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { MorphTarget } from '@babylonjs/core/Morph/morphTarget';
import type { Scene } from '@babylonjs/core/scene';
import { createRng } from '../core/rng';
import { loadModel } from '../scene/actor';
import { dressHuman } from '../scene/flesh';
import { createHands } from '../scene/hands';
import { bakeClips, ClipPlayer, lookWith, Pose, twistBone } from '../scene/pose';
import type { Expression, Held, Human, HumanId } from './types';
import type { Edge } from '../scene/trails';

const degrees = (value: number) => (value * Math.PI) / 180;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
/** Rapproche `from` de `to` : les deux tiers du chemin en `ms`. */
const ease = (from: number, to: number, dtMs: number, ms: number) => from + (to - from) * (1 - Math.exp(-dtMs / ms));

/** Ce que permettent un cou et des yeux. */
const HEAD = { yaw: degrees(46), down: degrees(26), up: degrees(20) };
const EYES = { yaw: degrees(26), pitch: degrees(15) };
/** Part du regard faite par la tête ; les yeux font le reste. */
const HEAD_SHARE = 0.72;
/** Les yeux partent d'abord, la tête suit. */
const HEAD_MS = 260;
const EYES_MS = 55;

const FACE = ['smile', 'fear', 'grief', 'anger'] as const;
/** Ces expressions ferment déjà un peu les paupières, ou les ouvrent grand : le clignement en tient compte, pour se fermer juste. */
const LIDS = { smile: 0.3, fear: -0.3, grief: 0.45, anger: 0.3 } as const;
/** La bouche s'ouvre moins quand l'expression l'ouvre déjà. */
const MOUTH = { smile: 0, fear: 0.3, grief: 0, anger: 0 } as const;

const BLINK = { close: 70, hold: 35, open: 130 };
const SLEEP_MS = 420;
const TALK = { syllableMs: 175, onMs: 45, offMs: 110 };

/** Du milieu de l'arme à sa pointe. Le modèle la garde droite, pointe en haut. */
const EDGES = { sword: [-0.35, 0.19, -0.08], stick: [-0.5, 0.03, -0.05] } as const;
const PROPS: Record<Exclude<Held, null>, string> = { sword: 'Épée', broken: 'Épée brisée', stick: 'Bâton' };
const BREATH: Record<HumanId, { ms: number; phase: number }> = {
  brother: { ms: 4200, phase: 0 }, sister: { ms: 3300, phase: 2.1 }, mother: { ms: 4700, phase: 4 }, stranger: { ms: 3600, phase: 1.1 },
};

/** L'inconnu n'a pas encore son corps : PROVISOIRE, celui du frère, amaigri et assombri. Le vrai est demandé à Astra : ce sera `stranger.glb`. */
const MODELS: Record<HumanId, string> = { brother: 'brother', sister: 'sister', mother: 'mother', stranger: 'brother' };
const RAGS: Record<string, readonly [number, number, number]> = { Corps: [0.5, 0.4, 0.31], Cheveux: [0.34, 0.31, 0.3], 'Tête': [0.74, 0.68, 0.62] };

export async function createHuman(scene: Scene, id: HumanId): Promise<Human> {
  const body = await loadModel(scene, MODELS[id]);
  const root = new TransformNode(id, scene);
  for (const node of body.rootNodes) node.parent = root;
  const nodes = [...body.transformNodes, ...body.meshes];
  const find = (name: string): TransformNode => {
    const node = nodes.find(n => n.name === name);
    if (!node) throw new Error(`${id} : nœud « ${name} » absent`);
    return node;
  };
  const skull = find('head');
  const chest = find('chest');
  const sockets = [find('eye.l'), find('eye.r')] as const;
  for (const socket of sockets) socket.rotationQuaternion = Quaternion.Identity();
  const eyes = new TransformNode(`${id}-eyes`, scene);
  eyes.parent = skull;
  Vector3.CenterToRef(sockets[0].position, sockets[1].position, eyes.position);

  const drawn = body.meshes.filter(mesh => mesh.getTotalVertices() > 0);
  dressHuman(drawn);
  if (id === 'stranger') {
    for (const { name, material } of drawn) if (material instanceof PBRMaterial && RAGS[name]) material.albedoColor.set(...RAGS[name]);
    root.scaling.set(0.93, 0.97, 0.93);
  }
  const props = new Map<Held, AbstractMesh>();
  for (const [held, name] of Object.entries(PROPS) as [Exclude<Held, null>, string][]) {
    const mesh = drawn.find(m => m.name === name);
    if (!mesh) continue;
    mesh.setEnabled(false);
    props.set(held, mesh);
  }
  const armed = props.get('sword') ?? props.get('stick') ?? null;
  const [low, high, depth] = EDGES[props.has('sword') ? 'sword' : 'stick'];
  const edge: Edge = { node: armed ?? find('handslot.r'), base: new Vector3(-0.01, low, depth), tip: new Vector3(-0.01, high, depth) };

  const morphs = new Map<string, MorphTarget>();
  const manager = drawn.find(mesh => mesh.name === 'Tête')?.morphTargetManager;
  for (let i = 0; i < (manager?.numTargets ?? 0); i++) morphs.set(manager!.getTarget(i).name, manager!.getTarget(i));
  const morph = (name: string): MorphTarget => {
    const target = morphs.get(name);
    if (!target) throw new Error(`${id} : expression « ${name} » absente`);
    return target;
  };
  const [blinkShape, talkShape] = [morph('blink'), morph('talk')];
  const face = FACE.map(name => ({ name, shape: morph(name), value: 0, from: 0 }));

  const { bones, clips } = bakeClips(body.animationGroups);
  const player = new ClipPlayer(clips, new Pose(bones));
  // La sœur et la mère n'ont pas encore d'os aux doigts : leurs mains gardent la forme du modèle.
  const hands = createHands(nodes);
  const rng = createRng(id.length * 977 + id.charCodeAt(0));

  let feeling: Expression = 'calm';
  let feelMs = 1, felt = 1;
  let speaking = false, mouth = 0, syllable = 0, wide = 0;
  /** Commissures : tantôt étirées, tantôt non, pour qu'aucune syllabe n'ait la même forme. */
  let pull = 0, corners = 0;
  let asleep = false, lids = 0, blinkAt = 1200 + rng.next() * 2500, blinkFor = -1;
  let glanceAt = 0, glanceYaw = 0, glancePitch = 0;
  let watched: Vector3 | null = null;
  const gaze = { yaw: 0, pitch: 0, eyeYaw: 0, eyePitch: 0 };
  const breath = BREATH[id];
  const toHead = new Matrix();
  const seen = new Vector3();

  /** Où est le point suivi, vu de la tête telle que le geste l'a posée. */
  function follow(dtMs: number): void {
    let yaw = 0, pitch = 0;
    if (watched && !asleep) {
      skull.computeWorldMatrix(true).invertToRef(toHead);
      Vector3.TransformCoordinatesToRef(watched, toHead, seen);
      seen.subtractInPlace(eyes.position);
      const flat = Math.hypot(seen.x, seen.z);
      // Derrière lui, il renonce peu à peu plutôt que de se tordre le cou d'un coup.
      const angle = Math.atan2(seen.x, seen.z);
      const reach = clamp((Math.PI * 0.95 - Math.abs(angle)) / (Math.PI * 0.35), 0, 1);
      yaw = angle * reach;
      pitch = Math.atan2(-seen.y, Math.max(flat, 1e-3)) * reach;
    }
    const headYaw = clamp(yaw * HEAD_SHARE, -HEAD.yaw, HEAD.yaw);
    const headPitch = clamp(pitch * HEAD_SHARE, -HEAD.up, HEAD.down);
    gaze.yaw = ease(gaze.yaw, headYaw, dtMs, HEAD_MS);
    gaze.pitch = ease(gaze.pitch, headPitch, dtMs, HEAD_MS);
    gaze.eyeYaw = ease(gaze.eyeYaw, clamp(yaw - gaze.yaw + glanceYaw, -EYES.yaw, EYES.yaw), dtMs, EYES_MS);
    gaze.eyePitch = ease(gaze.eyePitch, clamp(pitch - gaze.pitch + glancePitch, -EYES.pitch, EYES.pitch), dtMs, EYES_MS);
    twistBone(chest, gaze.yaw * 0.12, 0);
    lookWith(skull, gaze.yaw * 0.88, gaze.pitch);
    for (const { rotationQuaternion } of sockets) Quaternion.RotationYawPitchRollToRef(gaze.eyeYaw, gaze.eyePitch, 0, rotationQuaternion!);
  }

  /** De petits écarts du regard : un œil parfaitement fixe a l'air mort. */
  function glance(dtMs: number): void {
    glanceAt -= dtMs;
    if (glanceAt > 0) return;
    glanceAt = 500 + rng.next() * 1900;
    glanceYaw = degrees((rng.next() - 0.5) * 3.2);
    glancePitch = degrees((rng.next() - 0.5) * 1.8);
  }

  function express(dtMs: number): void {
    felt = Math.min(1, felt + dtMs / feelMs);
    const t = felt * felt * (3 - 2 * felt);
    let tight = 0, open = 0;
    for (const part of face) {
      part.value = part.from + ((part.name === feeling ? 1 : 0) - part.from) * t;
      tight += part.value * LIDS[part.name];
      open += part.value * MOUTH[part.name];
    }
    // Paupières : le clignement, le sommeil, et un regard baissé qui les fait descendre.
    let blink = 0;
    if (!asleep) {
      blinkAt -= dtMs;
      if (blinkAt <= 0 && blinkFor < 0) blinkFor = 0;
      if (blinkFor >= 0) {
        blinkFor += dtMs;
        const after = blinkFor - BLINK.close - BLINK.hold;
        blink = after < 0 ? Math.min(1, blinkFor / BLINK.close) : Math.max(0, 1 - after / BLINK.open);
        if (after >= BLINK.open) {
          blinkFor = -1;
          // De temps en temps, deux clignements de suite.
          blinkAt = rng.next() < 0.16 ? 140 : 2200 + rng.next() * 3600;
        }
      }
    }
    lids = ease(lids, asleep ? 1 : 0, dtMs, SLEEP_MS);
    const lowered = clamp(gaze.eyePitch / EYES.pitch, -0.25, 1) * 0.34;
    blinkShape.influence = clamp(Math.max(blink, lids, lowered), -0.1, 1) * (1 - tight);
    // Bouche : une ouverture par syllabe, jamais deux pareilles.
    if (speaking) {
      syllable -= dtMs;
      if (syllable <= 0) {
        syllable = TALK.syllableMs * (0.6 + rng.next() * 0.8);
        wide = rng.next() < 0.18 ? 0.03 : 0.16 + rng.next() * 0.46;
        pull = (rng.next() - 0.35) * 0.3;
      }
    }
    const goal = speaking ? wide * Math.sin(Math.PI * clamp(syllable / TALK.syllableMs, 0, 1)) : 0;
    mouth = ease(mouth, goal, dtMs, speaking ? TALK.onMs : TALK.offMs);
    talkShape.influence = mouth * (1 - open);
    corners = ease(corners, speaking ? pull : 0, dtMs, TALK.offMs);
    // Une seule écriture par image : passer par zéro ferait refaire toute la matière du visage à chaque fois.
    for (const part of face) part.shape.influence = part === face[0] ? clamp(part.value + corners, -0.1, 1) : part.value;
  }

  const human: Human = {
    root,
    head: skull,
    eyes,
    chest,
    edge,
    rightHand: find('handslot.r'),
    leftHand: find('handslot.l'),
    meshes: drawn,
    get clip() {
      return player.top?.clip.name ?? '';
    },
    play(clip, { loop = false, fadeMs = 200, speed = 1 } = {}) {
      player.push(clip, { seconds: 0, speed, loop, manual: false }, fadeMs);
    },
    hold: (clip, seconds, fadeMs = 120) => player.hold(clip, seconds, fadeMs),
    duration: clip => clips.get(clip)?.seconds ?? 0,
    feel(expression, ms = 450) {
      if (expression === feeling) return;
      for (const part of face) part.from = part.value;
      feeling = expression;
      feelMs = Math.max(1, ms);
      felt = 0;
    },
    talk(on) {
      speaking = on;
    },
    sleep(on) {
      asleep = on;
      blinkFor = -1;
    },
    look(at) {
      watched = at;
    },
    give(item) {
      if (item && !props.has(item)) throw new Error(`${id} : ne sait pas tenir « ${item} »`);
      for (const [held, mesh] of props) mesh.setEnabled(held === item);
      hands?.right.hold(item ? 'fist' : 'soft');
    },
    carry: on => hands?.left.hold(on ? 'hook' : 'soft'),
    setEnabled: on => root.setEnabled(on),
    update(dtMs, nowMs) {
      player.update(dtMs);
      hands?.left.update(dtMs);
      hands?.right.update(dtMs);
      const air = Math.sin((nowMs / breath.ms) * Math.PI * 2 + breath.phase);
      twistBone(chest, 0, air * -0.009);
      glance(dtMs);
      follow(dtMs);
      express(dtMs);
    },
  };
  human.play('Idle', { loop: true, fadeMs: 0 });
  return human;
}
