import { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { afterAll, describe, expect, test } from 'vitest';
import type { ActorId } from '../src/core/types';
import { createCameraRig, type Shot } from '../src/scene/camera';
import { ACTORS } from '../src/scene/engine';
import { createNave } from '../src/scene/nave';

const engine = new NullEngine(), scene = new Scene(engine);
scene.useRightHandedSystem = true;
scene.activeCamera = new TargetCamera('camera', new Vector3(0, 2, 12), scene);
const plain = (name: string) => new PBRMaterial(name, scene);
const nave = createNave(scene, { wall: plain('wall'), paving: plain('paving'), trim: plain('trim') });
afterAll(() => engine.dispose());

/** Tous les points de la maçonnerie, sans le sol. */
const points = nave.stones.filter(m => m !== nave.floor).flatMap(m => {
  const at = m.getVerticesData('position')!;
  return Array.from({ length: at.length / 3 }, (_, i) => [at[i * 3]!, at[i * 3 + 1]!, at[i * 3 + 2]!] as const);
});

describe('la cathédrale', () => {
  test('trois dessins pour tout ce qui est bâti : les murs, la planche, le sol', () => {
    expect(nave.stones.map(m => m.material!.name).sort()).toEqual(['paving', 'trim', 'wall']);
  });
  test('elle reste légère : le reflet du sol la dessine une seconde fois', () => {
    const triangles = nave.stones.filter(m => m !== nave.floor).reduce((sum, m) => sum + m.getTotalIndices() / 3, 0);
    expect(triangles).toBeLessThan(12_000);
    expect(nave.floor.getTotalIndices() / 3).toBeLessThan(1500);
  });
  test('rien ne dépasse du sol là où l’on se bat', () => {
    expect(points.filter(([x, y, z]) => Math.abs(x) < 5.2 && y > 0.05 && y < 9 && z > -13 && z < 13)).toEqual([]);
  });
  test('aucune caméra du combat n’est dans la pierre', () => {
    const rig = createCameraRig(scene, id => ACTORS[id].position, () => ACTORS.boss.position);
    const shots: Shot[] = ['title', 'introFar', 'introNear', 'heroMenu', 'heroAttack', 'finisher', 'draw', 'lunge', 'charge', 'bossTurn', 'bossHigh', 'counter', 'together', 'ultimate', 'impact', 'broken', 'enrage', 'requiem', 'endFar', 'end'];
    for (const shot of shots) for (const who of ['duelist', 'colossus', 'mage', 'boss'] as ActorId[]) {
      rig.cut(shot, who);
      rig.update(0, 0);
      const { x, y, z } = rig.camera.position;
      const near = Math.min(...points.map(p => Math.hypot(p[0] - x, p[1] - y, p[2] - z)));
      expect(near, `${shot} ${who}`).toBeGreaterThan(0.15);
      expect(Math.abs(x), `${shot} ${who}`).toBeLessThan(12);
      expect(z, `${shot} ${who}`).toBeLessThan(15.5);
    }
  });
});
