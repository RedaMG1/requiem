import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';
import { createTrail, type Edge } from '../scene/trails';

export type Armed = 'brother' | 'stranger';

/** La traînée des armes : une lueur froide pour l'épée, plus sale pour la lame de l'inconnu. */
export interface Streaks {
  start(who: Armed, ms: number, share?: number): void;
  update(dtMs: number): void;
  clear(): void;
}

const LOOKS: Record<Armed, { color: Color3; strength: number }> = {
  brother: { color: new Color3(0.72, 0.82, 1), strength: 0.85 },
  stranger: { color: new Color3(0.95, 0.8, 0.62), strength: 0.5 },
};

export function createStreaks(scene: Scene, edges: Record<Armed, Edge>): Streaks {
  const trails = (Object.keys(LOOKS) as Armed[]).map(who => ({ who, trail: createTrail(scene, `${who}-prologue`, edges[who], LOOKS[who].strength) }));
  return {
    start(who, ms, share = 1) {
      trails.find(t => t.who === who)!.trail.start(ms, LOOKS[who].color.scale(share));
    },
    update(dtMs) {
      for (const { trail } of trails) trail.update(dtMs);
    },
    clear() {
      for (const { trail } of trails) trail.clear();
    },
  };
}
