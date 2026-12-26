import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { BED } from '../house/layout';
import { courtAt } from '../house/yard';
import { frameOf, spot } from '../shots';
import type { Stage } from '../stage';
import { floorAt } from '../stroll';
import type { HumanId, Mark } from '../types';

/** Un point au sol. */
export const at = (x: number, z: number, up = 0) => new Vector3(x, floorAt(x, z) + up, z);
/** Une place au sol, tournée de ce côté. */
export const spotAt = (x: number, z: number, facing: number): Mark => ({ position: at(x, z), facing });
export const NORTH = Math.PI, SOUTH = 0, EAST = Math.PI / 2, WEST = -Math.PI / 2;
/** Dans la rue, au sol. */
export const road = (x: number, z: number) => new Vector3(x, courtAt(x, z), z);

/** Assis à table, vu de derrière son épaule : Lisa en face, leur mère à gauche, la bougie entre eux. */
export const TABLE_VIEW = frameOf([-3.35, 2.2, 0.72], [0.55, 1.42, -0.95], 0.8);
/** Le même repas, d'un peu plus à droite : on voit aussi leur mère, assise à gauche. */
export const SUPPER_VIEW = frameOf([-3.05, 2.25, 1.5], [0.3, 1.36, -0.92], 0.82);
/** Au bord du lit : lui de dos, Lisa qui dort. */
export const BED_VIEW = frameOf([-1.15, 2.3, 3.0], [-3.75, 1.2, 1.35], 0.82);
/** Téléphone debout : de plus loin, et vers l'oreiller. */
export const BED_NARROW = frameOf([0.9, 2.55, 1.35], [-3.6, 1.05, 1.95], 0.8);

const TILT = 0.46;
/** Sa place sous la couverture, la tête sur l'oreiller, au sud. */
export const pillow = (): Mark => ({ position: new Vector3(BED.x, BED.top - 0.2, BED.z + 0.35), facing: NORTH });
/** Lisa dort dans son lit. */
export function layDown(stage: Stage, asleep = true): void {
  stage.place('sister', pillow(), 'Lie_Idle');
  // Inclinée : ses jambes passent sous la couverture, sa tête reste sur l'oreiller.
  stage.cast.sister.root.rotation.x = TILT;
  stage.cast.sister.sleep(asleep);
}

/** Endormi à table, la tête dans les bras. */
export function doze(stage: Stage): void {
  stage.cast.brother.sleep(true);
  stage.slump('brother', 1, 0);
  for (const [side, z] of [['left', -0.78], ['right', -0.48]] as const) stage.reach('brother', side, new Vector3(-0.78, 1.15, z), 0);
}

/** Il met un genou à terre et prend ce qui est là. `taken` : l'instant où il l'a dans la main. */
export async function pick(stage: Stage, where: Vector3, taken: () => void, side: 'left' | 'right' = 'right'): Promise<void> {
  const up = await crouch(stage, where, side);
  taken();
  stage.reach('brother', side, null, 420);
  await up();
}

/** Il met un genou à terre, une main vers ce point, et y reste le temps d'un geste. Rend de quoi se relever. */
export async function crouch(stage: Stage, where: Vector3, side: 'left' | 'right' | null = 'right'): Promise<() => Promise<void>> {
  const { brother } = stage.cast;
  stage.take();
  brother.play('Idle', { loop: true, fadeMs: 200 });
  stage.lens.stay();
  await stage.turn('brother', where, 260);
  brother.look(where);
  if (side) stage.reach('brother', side, where.add(new Vector3(0, 0.08, 0)), 620);
  const { x, y, z } = brother.root.position, up = where.y - y;
  await stage.kneel('brother', Math.min(1, Math.max(0.35, 1.05 - up * 0.75 + Math.max(0, Math.hypot(where.x - x, where.z - z) - 0.9) * 0.2)), 640);
  return async () => {
    if (side) stage.reach('brother', side, null, 420);
    brother.look(null);
    await stage.kneel('brother', 0, 620);
  };
}

/** Chacun regarde l'autre. */
export function face(stage: Stage, one: HumanId, other: HumanId): void {
  const { cast } = stage;
  cast[one].look(spot(cast[other].eyes));
  cast[other].look(spot(cast[one].eyes));
}

/** De quel côté de son dos, en radians : au plus près de l'axe, tant qu'un mur ne l'en empêche pas. */
const SIDES = [0.42, -0.42, 0.75, -0.75, 1.1, -1.1, 1.45, -1.45];
/**
 * Dans le dos d'Arthas, vers quelqu'un ou quelque chose : lui d'un côté de l'image, l'autre en face. Elle choisit seule son côté, et ne traverse aucun mur.
 * `wide` : au moins cet angle, quand l'autre est à genoux et qu'Arthas le cacherait.
 */
export function overShoulder(stage: Stage, target: Vector3, ms = 1200, { far = 3, up = 2.3, lift = 1.5, fov = 0.84, side = 0, wide = 0 }: { far?: number; up?: number; lift?: number; fov?: number; side?: -1 | 0 | 1; wide?: number } = {}): void {
  const he = stage.cast.brother.root.position, dx = target.x - he.x, dz = target.z - he.z, gap = Math.max(0.01, Math.hypot(dx, dz));
  // Tout près l'un de l'autre, il cacherait celui à qui il parle.
  const apart = Math.max(wide, gap < 2.2 && side === 0 ? 0.7 : 0);
  let best = -Infinity, ex = 0, ez = 0;
  for (const turn of SIDES) {
    if ((side !== 0 && Math.sign(turn) !== side) || Math.abs(turn) < apart) continue;
    // Le côté le plus dégagé, vu de lui, en restant derrière lui.
    const c = Math.cos(turn), s = Math.sin(turn), x = (-dx * c - dz * s) / gap, z = (-dz * c + dx * s) / gap, room = stage.stroll.sight(he, x, z, far), score = room / far - Math.abs(turn) * 0.16;
    if (score > best) { best = score; ex = x * room; ez = z * room; }
  }
  const half = Math.min(gap * 0.5, 2), ax = (dx / gap) * half, az = (dz / gap) * half;
  stage.lens.follow(out => {
    const { eye, at: aim } = out;
    out.fov = fov;
    eye.set(he.x + ex, he.y + up, he.z + ez);
    aim.set(he.x + ax, he.y + lift, he.z + az);
  }, ms, he);
}
