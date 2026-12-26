import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { DefenseKind } from '../../core/types';
import type { Move } from '../../scene/choreography';
import type { Assault, Corner } from '../duel';
import type { Frame } from '../lens';
import type { Stage } from '../stage';
import type { HumanId } from '../types';

/** Les coups de l'inconnu. PROVISOIRE : il emprunte les gestes d'Arthas, avec une lame cassée. Les siens viendront avec son modèle. */
const SLASH: Move = { clip: 'Taille', contact: 0.56, follow: 0.06 };
const LUNGE: Move = { clip: 'Estocade', contact: 0.86, follow: 0.12 };
const CLASH = ['parry'] as const;
type Hit = readonly [move: 'slash' | 'lunge', at: number, accepts: readonly DefenseKind[]];
export const assault = (hits: readonly Hit[], more: Partial<Assault> = {}): Assault => ({
  blows: hits.map(([move, at, accepts]) => ({ move: move === 'slash' ? SLASH : LUNGE, at, accepts })), reach: 1.85, clash: CLASH, whip: 'slash', dust: 'steel', ...more,
});
/** Un seul coup, large. */
export const swing = (at = 1150, accepts: readonly DefenseKind[] = ['parry']) => assault([['slash', at, accepts]]);
/** Il se jette, lame en avant : on s'écarte. */
export const rush = (at = 1250) => assault([['lunge', at, ['dodge']]]);

export interface Bout { his: Corner; other: Corner }
/** Les deux en place, l'un devant l'autre. */
export const square = (stage: Stage, home: Vector3, away: Vector3, foe: HumanId = 'stranger'): Bout => ({ his: stage.corner('brother', home, 'Garde'), other: stage.corner(foe, away, 'Garde') });

/** De trois quarts derrière lui : on voit venir chaque coup. `side` : 1, par-dessus son épaule droite. */
export function duelFrame(stage: Stage, a: Vector3, b: Vector3, side: 1 | -1 = 1): Frame {
  const way = b.subtract(a);
  way.y = 0;
  way.normalize();
  const right = new Vector3(-way.z, 0, way.x).scaleInPlace(side);
  return { eye: a.subtract(way.scale(2.45)).addInPlace(right.scale(1.75)).addInPlaceFromFloats(0, 2.35, 0), at: Vector3.Lerp(a, b, 0.55).addInPlace(right.scale(stage.narrow ? -0.25 : 0.3)).addInPlaceFromFloats(0, 1.4, 0), fov: 0.86 };
}

/** Il est à genoux, sa lame par terre. */
export async function fall(stage: Stage, where: Vector3): Promise<void> {
  const { cast: { stranger }, props, sound } = stage;
  stranger.give(null);
  const { position } = stranger.root, from = position.add(new Vector3(0, 1.5, 0)), blade = props.at('knife');
  sound.play('p-slip', { volume: 0.7 });
  props.show('knife', from);
  void stage.over(520, k => {
    Vector3.LerpToRef(from, where, k, blade.position);
    blade.position.y = from.y + (where.y + 0.03 - from.y) * k * k + 0.9 * k * (1 - k);
    blade.rotation.set(k * (Math.PI * 2.5), 0.7 + 2 * k, 0);
  }).then(() => sound.play('parry', { volume: 0.28, rate: 1.5 }), () => {});
  stranger.play('Hit_A', { fadeMs: 60 });
  await stage.wait(420);
  sound.play('p-fall', { volume: 0.35, rate: 1.3 });
  stage.slump('stranger', 0.42, 900);
  await stage.kneel('stranger', 1, 620);
}
