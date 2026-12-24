import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { afterAll, describe, expect, test } from 'vitest';
import { createCameraRig } from '../src/scene/camera';

const engine = new NullEngine();
afterAll(() => engine.dispose());
const rig = () => createCameraRig(new Scene(engine), () => new Vector3(0, 0, 4), () => new Vector3(0, 0, -3.4));

describe('secousse : elle se compte en temps réel', () => {
  /** Écart avec une caméra qui n'a rien senti, image par image, quand le jeu tourne à la vitesse `scale`. */
  const sway = (scale: number, realMs: number) => {
    const [shaken, calm] = [rig(), rig()];
    shaken.shake(0.7);
    const offsets: number[] = [];
    for (let real = 0, now = 0; real < realMs; real += 8) {
      now += 8 * scale;
      for (const camera of [shaken, calm]) camera.update(8 * scale, now, 8);
      offsets.push(Vector3.Distance(shaken.camera.position, calm.camera.position));
    }
    return offsets;
  };
  test.each([1, 0.25, 0.03])('à la vitesse %d, elle est finie en moins de 0,4 s', scale => {
    expect(Math.max(...sway(scale, 200))).toBeGreaterThan(0.03);
    expect(sway(scale, 600).slice(50).every(d => d < 1e-6)).toBe(true);
  });
  test('pendant un arrêt sur image, elle vibre au lieu de rester décalée', () => {
    const offsets = sway(0.03, 130);
    expect(Math.min(...offsets)).toBeLessThan(Math.max(...offsets) * 0.5);
  });
});
