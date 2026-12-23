import { createCombat, type Combat } from './core/combat';
import type { ActorId } from './core/types';
import { createClock, type Clock } from './input/clock';
import { createInput, type Input } from './input/input';
import { createScene, type SceneRig } from './scene/engine';
import type { Shot } from './scene/camera';

export interface Game {
  readonly rig: SceneRig;
  readonly clock: Clock;
  readonly input: Input;
  readonly combat: Combat;
  dispose(): void;
}

/** Relie l'horloge, les commandes, le moteur de combat et la scène. */
export async function createGame(canvas: HTMLCanvasElement): Promise<Game> {
  const rig = await createScene(canvas);
  const clock = createClock();
  const input = createInput(window);
  const combat = createCombat({ seed: Math.floor(performance.timeOrigin) >>> 0 });

  if (import.meta.env.MODE !== 'production') {
    const query = new URLSearchParams(location.search);
    const shot = query.get('shot') as Shot | null;
    if (shot) rig.camera.cut(shot, (query.get('focus') as ActorId | null) ?? 'duelist');
    Object.assign(window, { requiem: { rig, clock, combat } });
  }

  rig.engine.runRenderLoop(() => {
    const dt = clock.tick(performance.now());
    rig.update(dt, clock.now);
    rig.render();
  });
  return {
    rig, clock, input, combat,
    dispose() {
      input.dispose();
      rig.dispose();
    },
  };
}
