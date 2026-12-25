import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { Shape } from '../prologue/house/shape';
import { createSky } from '../prologue/house/sky';
import type { Stage } from '../scene/engine';
import { noiseTexture } from '../scene/environment';
import { createRoseWindow } from '../scene/arena';
import { createHorizon } from '../world/horizon';
import { pack } from '../world/kit';
import { createLake } from '../world/lake';
import { landAt, STRAND } from '../world/land';
import { createMatters } from '../world/matter';
import { lend, solidify } from '../world/solid';
import { MINSTER } from '../world/town';
import { MATTERS, ZONE_IDS, type ZoneId } from '../world/types';
import type { World } from '../world/world';

const tone = (v: readonly number[]) => new Color3(v[0]!, v[1]!, v[2]!);
/** Lumière du dehors, la nuit : la même qu'en se promenant, un peu réchauffée par les bougies du combat. */
const HAZE = [0.034, 0.047, 0.07] as const;
const NIGHT = { ambient: 1.75, sky: new Color3(0.34, 0.42, 0.58), ground: new Color3(0.12, 0.09, 0.08), back: 0.62, key: 0.5, lamps: 0.8, fog: tone(HAZE), density: 0.0072, clear: tone(HAZE), exposure: 1.8 };
/** Au bord du lac, le ciel éclaire encore. */
const BLUE = { ...NIGHT, ambient: 2, sky: new Color3(0.36, 0.45, 0.62), ground: new Color3(0.14, 0.13, 0.14), fog: new Color3(0.07, 0.095, 0.145), clear: new Color3(0.07, 0.095, 0.145), density: 0.0066, exposure: 1.75 };

interface Place {
  readonly x: number;
  readonly z: number;
  readonly mood: typeof NIGHT;
  readonly zones: readonly ZoneId[];
  /** Zone dans le dos de la caméra : on ne la montre que quand on regarde vers elle. */
  readonly behind?: ZoneId;
}
/** Où l'on se bat pour chaque veilleur : le centre du combat, et ce qu'on y voit. Le nord est toujours derrière l'adversaire. */
const GROUNDS: readonly Place[] = [
  // Un peu à côté de l'arbre, pour que l'adversaire ait la place de tomber.
  { x: 4, z: -37.2, mood: NIGHT, zones: ['square', 'forecourt', 'minster', 'town', 'alley'], behind: 'alley' },
  { x: -34, z: -44.6, mood: NIGHT, zones: ['cloister', 'square', 'minster', 'town'] },
  { x: 34, z: -43.5, mood: NIGHT, zones: ['graveyard', 'square', 'minster', 'town'] },
  { x: STRAND.x, z: STRAND.z, mood: BLUE, zones: ['shore', 'jetty', 'alley', 'minster', 'town'] },
];

/** Vers où regarde une caméra, dans ce repère droitier. */
const AHEAD = new Vector3(0, 0, -1);

/** Les décors du dehors, dans la scène du combat. Rien n'y est recopié : ils empruntent les zones déjà là, le temps du combat. */
export async function createStages(scene: Scene, world: World): Promise<{ stages: Stage[]; rehearsed: () => void }> {
  const noise = noiseTexture(scene), matters = await createMatters(scene, noise), horizon = createHorizon(scene), sky = createSky(scene, noise), lake = createLake(scene, noise, true), place = new TransformNode('place', scene);
  const rose = createRoseWindow(scene);
  rose.position.set(0, MINSTER.y + 25, MINSTER.z - 0.72);
  rose.scaling.setAll(14.4 / 15);
  const always = [horizon.mesh, sky.mesh, lake.mesh, rose];
  horizon.mesh.parent = lake.mesh.parent = rose.parent = place;
  for (const m of always) m.setEnabled(false);
  // Une pièce minuscule de chaque matière : tous les programmes sont prêts avant le premier combat.
  const samples = MATTERS.flatMap(matter => [false, true].map(apart => {
    const shape = new Shape(1);
    shape.box([0, -40, 0], [0.1, 0.1, 0.1]);
    const mesh = solidify(scene, pack(shape, `sample-${matter}`, matter), matters.of[matter], apart);
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.setEnabled(true);
    return mesh;
  }));
  let borrowed: { id: ZoneId; mesh: Mesh }[] = [];
  const forward = new Vector3(), eyeThere = new Vector3(), right = new Vector3();
  const settle = (mesh: Mesh) => {
    mesh.unfreezeWorldMatrix();
    mesh.doNotSyncBoundingInfo = false;
    mesh.computeWorldMatrix(true);
    mesh.freezeWorldMatrix();
  };

  const stages = GROUNDS.map(({ x, z, mood, zones, behind }): Stage => ({
    mood,
    show(on) {
      for (const m of always) m.setEnabled(on);
      for (const { mesh } of borrowed) mesh.dispose();
      borrowed = [];
      if (!on) return;
      place.position.set(-x, z > 47 ? -landAt(x, z) : 0, -z);
      place.computeWorldMatrix(true);
      borrowed = world.lend(scene, matters, zones, part => part.matter !== 'mist');
      if (zones.includes('forecourt')) for (const leaf of world.leaves) for (const child of leaf.getChildMeshes()) {
        const mesh = lend(scene, child as Mesh, matters.of.props);
        mesh.position.copyFrom(leaf.position);
        mesh.rotation.copyFrom(leaf.rotation);
        borrowed.push({ id: 'forecourt', mesh });
      }
      for (const { mesh } of borrowed) {
        mesh.parent = place;
        settle(mesh);
      }
      for (const m of [horizon.mesh, lake.mesh, rose]) settle(m);
      for (const id of ZONE_IDS) horizon.show(id, !borrowed.some(b => b.id === id));
      const { now } = world.weather;
      for (const part of [horizon, lake, matters]) part.weather(now);
      for (const name of ['top', 'low', 'halo', 'lit', 'dark'] as const) sky.material.setArray3(name, [...now[name]]);
      sky.material.setArray3('aim', [...now.glow]);
      sky.material.setArray4('disc', [...now.disc]);
      sky.material.setArray4('cloud', [...now.cloud]);
    },
    update(eye, nowMs) {
      const time = nowMs / 1000, camera = scene.activeCamera!;
      camera.getDirectionToRef(Vector3.RightReadOnly, right);
      sky.material.setVector3('eye', eye);
      sky.material.setFloat('time', time);
      // Le lointain compte en mètres du monde : son œil est décalé d'autant que le décor.
      horizon.update(eye.subtractToRef(place.position, eyeThere));
      lake.update(eye, time);
      matters.update(eye, right, time, 0.4);
      if (!behind) return;
      camera.getDirectionToRef(AHEAD, forward);
      const seen = forward.z > 0.1 && eye.z < 5.4;
      for (const { id, mesh } of borrowed) if (id === behind && mesh.isEnabled() !== seen) mesh.setEnabled(seen);
    },
  }));
  return { stages, rehearsed: () => { for (const m of samples) m.dispose(); } };
}
