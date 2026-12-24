import { Animation } from '@babylonjs/core/Animations/animation';
import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';

interface Track {
  target: { [property: string]: { clone(): unknown } };
  property: string;
  type: number;
  rest: { clone(): unknown };
}

/**
 * Donne à chaque geste une piste pour tous les os qu'un autre geste fait bouger, tenue à la pose de repos.
 * Les fichiers ne gardent que ce qui bouge : sans cela, une torsion du dos resterait après le coup qui l'a faite.
 * À appeler avant de jouer quoi que ce soit : la pose présente est prise pour celle du repos.
 */
export function completeClips(groups: readonly AnimationGroup[]): void {
  const tracks = new Map<string, Track>();
  const keyOf = (target: { uniqueId: number }, property: string) => `${target.uniqueId}.${property}`;
  for (const { targetedAnimations } of groups) {
    for (const { target, animation } of targetedAnimations) {
      const property = animation.targetProperty;
      const key = keyOf(target, property);
      if (!tracks.has(key)) tracks.set(key, { target, property, type: animation.dataType, rest: target[property].clone() });
    }
  }
  for (const group of groups) {
    const own = new Set(group.targetedAnimations.map(({ target, animation }) => keyOf(target, animation.targetProperty)));
    const { from, to } = group;
    const fps = group.targetedAnimations[0]?.animation.framePerSecond ?? 60;
    for (const [key, { target, property, type, rest }] of tracks) {
      if (own.has(key)) continue;
      const still = new Animation(`${group.name}-rest`, property, fps, type);
      still.setKeys([{ frame: from, value: rest.clone() }, { frame: to, value: rest.clone() }]);
      group.addTargetedAnimation(still, target);
    }
  }
}
