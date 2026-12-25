import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { newRing, stepRing, TWIST_LOST, unwind, type Ring } from './cloth';

/**
 * Robe et cape d'un modèle déjà sculpté : ses points sont portés par des anneaux, du bassin au sol, et le jeu ne balance que ces anneaux.
 * Le même tissu que `cloth.ts`, avec les mêmes ressorts, mais c'est la carte graphique qui pose les points.
 * Les anneaux sont fabriqués par `scripts/veilleur.mjs`.
 */
export interface Skirt {
  /** À appeler une fois le geste posé. */
  update(dtMs: number, nowMs: number): void;
  /** Un choc : le tissu part de ce côté, de plus en plus vite vers l'ourlet. En unités par seconde. */
  shove(x: number, z: number): void;
}

export interface SkirtBones {
  /** Posé au sol, sous le personnage. */
  root: TransformNode;
  hips: TransformNode;
  chest: TransformNode;
  /** Du premier anneau, sous l'attache, à l'ourlet. */
  robe: readonly TransformNode[];
  cape: readonly TransformNode[];
}

/** Hauteur du bassin sur le modèle, debout. */
const STANDING = 1.57;
/** Le tissu qu'on tasse s'élargit : à genoux, la robe s'étale. */
const SPREAD = 0.42;
/** Part de l'écart avec les pieds que l'ourlet rattrape. */
const PLUMB = 0.65;
/** La cape est plus lourde : elle réagit comme un ourlet dès le milieu du dos. */
const CAPE_WEIGHT = 0.3;
/** Jusqu'où la cape quitte la robe, en unités du personnage : elle s'ouvre derrière, mais n'entre jamais dedans. */
const CAPE_ROOM = { front: 0.02, back: 0.24, side: 0.09 };
const FRONT = new Vector3(0, 0, 1);

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

interface Hoop extends Ring {
  readonly node: TransformNode;
  /** 0 au bassin, 1 à l'ourlet. */
  readonly down: number;
}

export function createSkirt({ root, hips, chest, robe, cape }: SkirtBones, phase = 0): Skirt {
  const hoops = (nodes: readonly TransformNode[]): Hoop[] => nodes.map(node => {
    node.rotationQuaternion ??= Quaternion.Identity();
    return { ...newRing(), node, down: 1 - node.position.y / STANDING };
  });
  const skirt = hoops(robe), cloak = hoops(cape);
  const holder = robe[0]!.parent as TransformNode;
  const facing = new Vector3(), toFacing = new Vector3(), place = new Vector3(), about = new Quaternion(), back = new Quaternion(), upright = new Quaternion();
  const inverse = holder.getWorldMatrix().clone();
  let hipsTurn = 0, chestTurn = 0, settled = false;

  /** De combien ce corps est tourné par rapport à ses pieds. Allongé, il n'a plus de face : on garde la dernière. */
  const turnOf = (bone: TransformNode, before: number) => {
    bone.getDirectionToRef(FRONT, toFacing);
    if (toFacing.x * toFacing.x + toFacing.z * toFacing.z < 0.04) return before;
    return unwind(before, Math.atan2(toFacing.x * facing.z - toFacing.z * facing.x, toFacing.x * facing.x + toFacing.z * facing.z));
  };

  /** Pose un anneau, calculé dans le monde, dans le repère de ce qui le porte. */
  const settle = (hoop: Hoop, y: number, wide: number, heading: number, leaning: Quaternion, x: number, z: number) => {
    const { node, down } = hoop;
    place.set(hoop.x + x, y, hoop.z + z);
    Vector3.TransformCoordinatesToRef(place, inverse, node.position);
    Quaternion.RotationYawPitchRollToRef(heading + hoop.turn, 0, 0, upright);
    // Le haut s'incline avec le corps, le bas tombe droit.
    const stiff = Math.max(0, 1 - down * 1.9) ** 1.5;
    if (stiff > 0) Quaternion.SlerpToRef(upright, leaning, stiff, about);
    else about.copyFrom(upright);
    back.multiplyToRef(about, node.rotationQuaternion!);
    node.scaling.set(wide, 1, wide);
  };

  return {
    shove(x, z) {
      for (const hoop of [...skirt, ...cloak]) {
        hoop.vx += x * hoop.down;
        hoop.vz += z * hoop.down;
      }
    },
    update(dtMs, nowMs) {
      const dt = dtMs / 1000;
      chest.computeWorldMatrix(true);
      hips.computeWorldMatrix(true);
      const scale = root.scaling.x, ground = root.position, top = hips.getAbsolutePosition(), shoulders = chest.getAbsolutePosition();
      holder.getWorldMatrix().invertToRef(inverse);
      Quaternion.InverseToRef(holder.absoluteRotationQuaternion, back);
      root.getDirectionToRef(FRONT, facing);
      const flat = Math.hypot(facing.x, facing.z) || 1;
      facing.x /= flat;
      facing.z /= flat;
      const heading = Math.atan2(facing.x, facing.z);
      hipsTurn = turnOf(hips, hipsTurn);
      chestTurn = turnOf(chest, chestTurn);
      const height = top.y - ground.y;
      const wide = 1 + SPREAD * clamp(1 - height / (STANDING * scale), 0, 1);
      const leaning = hips.absoluteRotationQuaternion;
      const wind = nowMs * 0.0009 + phase;
      const goalOf = (down: number, from: number, to: number) => from + (to - from) * down * down * PLUMB;

      for (const hoop of skirt) {
        const goalX = goalOf(hoop.down, top.x, ground.x), goalZ = goalOf(hoop.down, top.z, ground.z), goalTurn = hipsTurn * (1 - TWIST_LOST * hoop.down);
        const reach = 0.62 * scale;
        if (settled) stepRing(hoop, goalX, goalZ, goalTurn, hoop.down, dt);
        else Object.assign(hoop, { x: goalX, z: goalZ, turn: goalTurn });
        hoop.x = clamp(hoop.x, goalX - reach, goalX + reach);
        hoop.z = clamp(hoop.z, goalZ - reach, goalZ + reach);
        const sway = 0.012 * scale * hoop.down;
        settle(hoop, top.y - height * hoop.down, wide, heading, leaning, Math.sin(wind + hoop.down * 2) * sway, Math.cos(wind * 0.8 + hoop.down * 2) * sway);
      }

      for (const hoop of cloak) {
        // La robe à la même hauteur : la cape tombe autour d'elle.
        let i = 0;
        while (i < skirt.length - 1 && skirt[i]!.down < hoop.down) i++;
        const under = skirt[i]!, above = i > 0 ? skirt[i - 1]! : null;
        const from = above ? above.down : 0, t = clamp((hoop.down - from) / (under.down - from), 0, 1);
        const mix = (a: number, b: number) => a + (b - a) * t;
        const innerX = mix(above ? above.x : top.x, under.x), innerZ = mix(above ? above.z : top.z, under.z), innerTurn = mix(above ? above.turn : hipsTurn, under.turn);
        // Elle pend des épaules : le haut du dos l'emmène quand le buste se penche ou se tourne.
        const held = (1 - hoop.down) ** 2;
        const goalX = innerX + (shoulders.x - top.x) * 0.5 * held, goalZ = innerZ + (shoulders.z - top.z) * 0.5 * held, goalTurn = innerTurn + (chestTurn - innerTurn) * 0.6 * held;
        if (settled) stepRing(hoop, goalX, goalZ, goalTurn, CAPE_WEIGHT + (1 - CAPE_WEIGHT) * hoop.down, dt);
        else Object.assign(hoop, { x: goalX, z: goalZ, turn: goalTurn });
        const dx = hoop.x - innerX, dz = hoop.z - innerZ;
        const ahead = clamp(dx * facing.x + dz * facing.z, -CAPE_ROOM.back * scale, CAPE_ROOM.front * scale);
        const aside = clamp(dx * facing.z - dz * facing.x, -CAPE_ROOM.side * scale, CAPE_ROOM.side * scale);
        hoop.x = innerX + facing.x * ahead + facing.z * aside;
        hoop.z = innerZ + facing.z * ahead - facing.x * aside;
        const sway = 0.02 * scale * hoop.down;
        settle(hoop, top.y - height * hoop.down, wide, heading, leaning, Math.sin(wind * 1.1 + hoop.down * 2.4) * sway - facing.x * sway, Math.cos(wind * 0.7 + hoop.down * 2.4) * sway - facing.z * sway);
      }
      settled = true;
    },
  };
}
