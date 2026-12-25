import { Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem';
import '@babylonjs/core/Particles/particleSystemComponent';
import type { Scene } from '@babylonjs/core/scene';
import { radialTexture } from '../scene/effects';

type Kind = 'steel' | 'flash' | 'wood' | 'dust' | 'ash';
interface Look {
  count: number;
  from: Color4;
  to: Color4;
  size: [number, number];
  life: [number, number];
  power: [number, number];
  lift: number;
  gravity: number;
  box: number;
  glow: boolean;
}

const LOOKS: Record<Kind, Look> = {
  steel: { count: 60, from: new Color4(1, 0.84, 0.5, 1), to: new Color4(1, 0.5, 0.15, 1), size: [0.015, 0.055], life: [0.16, 0.5], power: [3, 8.5], lift: 0.7, gravity: -9, box: 0.05, glow: true },
  // L'éclair du choc : une seule tache de lumière, le temps de cligner des yeux.
  flash: { count: 1, from: new Color4(1, 0.82, 0.55, 1), to: new Color4(1, 0.74, 0.42, 1), size: [1.5, 2], life: [0.09, 0.13], power: [0, 0], lift: 0, gravity: 0, box: 0, glow: true },
  // Des éclats d'écorce, à peine : ce sont deux bâtons.
  wood: { count: 12, from: new Color4(0.62, 0.5, 0.34, 0.9), to: new Color4(0.42, 0.32, 0.2, 0.8), size: [0.015, 0.04], life: [0.2, 0.55], power: [0.8, 2.6], lift: 0.9, gravity: -8, box: 0.04, glow: false },
  dust: { count: 26, from: new Color4(0.46, 0.41, 0.35, 0.26), to: new Color4(0.3, 0.27, 0.24, 0.18), size: [0.14, 0.46], life: [0.4, 1], power: [0.6, 2.2], lift: 0.25, gravity: 0.3, box: 0.4, glow: false },
  ash: { count: 60, from: new Color4(0.4, 0.37, 0.34, 0.34), to: new Color4(0.22, 0.21, 0.21, 0.2), size: [0.2, 0.9], life: [0.9, 2.4], power: [1, 4.6], lift: 0.8, gravity: -0.6, box: 1.2, glow: false },
};

export interface Impacts {
  burst(kind: Kind, at: Vector3, share?: number): void;
  /** Montre chaque effet une fois, sous le sol, pour que rien ne se prépare en pleine scène. */
  rehearse(): void;
}

export function createImpacts(scene: Scene): Impacts {
  const spot = radialTexture(scene);
  const systems = Object.fromEntries((Object.entries(LOOKS) as [Kind, Look][]).map(([kind, look]) => {
    const system = new ParticleSystem(kind, 140, scene);
    system.particleTexture = spot;
    system.blendMode = look.glow ? ParticleSystem.BLENDMODE_ADD : ParticleSystem.BLENDMODE_STANDARD;
    system.color1 = look.from;
    system.color2 = look.to;
    system.colorDead = new Color4(look.to.r, look.to.g, look.to.b, 0);
    [system.minSize, system.maxSize] = look.size;
    [system.minLifeTime, system.maxLifeTime] = look.life;
    [system.minEmitPower, system.maxEmitPower] = look.power;
    system.direction1 = new Vector3(-1, 0, -1);
    system.direction2 = new Vector3(1, look.lift, 1);
    system.minEmitBox = new Vector3(-look.box, 0, -look.box);
    system.maxEmitBox = new Vector3(look.box, look.box * 0.25, look.box);
    system.gravity = new Vector3(0, look.gravity, 0);
    system.emitRate = 0;
    system.manualEmitCount = 0;
    system.emitter = new Vector3();
    system.start();
    return [kind, system];
  })) as Record<Kind, ParticleSystem>;
  const burst: Impacts['burst'] = (kind, at, share = 1) => {
    (systems[kind].emitter as Vector3).copyFrom(at);
    systems[kind].manualEmitCount = Math.ceil(LOOKS[kind].count * share);
  };
  return {
    burst,
    rehearse() {
      const below = new Vector3(0, -3, 0);
      for (const kind of Object.keys(systems) as Kind[]) burst(kind, below, 0.1);
    },
  };
}
