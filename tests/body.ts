import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import type { Node } from '@gltf-transform/core';
import { openModel } from './blade';

/** Le squelette du frère, sans écran. `reset` lui rend sa pose de repos, comme `hero.update` avant chaque image de marche. */
export async function createBody() {
  const scene = new Scene(new NullEngine());
  scene.useRightHandedSystem = true;
  const file = await openModel('brother'), nodes: TransformNode[] = [], root = new TransformNode('root', scene);
  const add = (from: Node, parent: TransformNode) => {
    const node = new TransformNode(from.getName(), scene);
    node.parent = parent;
    node.position = Vector3.FromArray(from.getTranslation());
    node.rotationQuaternion = Quaternion.FromArray(from.getRotation());
    node.scaling = Vector3.FromArray(from.getScale());
    nodes.push(node);
    for (const child of from.listChildren()) add(child, node);
  };
  for (const node of file.listScenes()[0]!.listChildren()) add(node, root);
  const rest = nodes.map(n => [n.position.clone(), n.rotationQuaternion!.clone()] as const);
  const find = (name: string) => nodes.find(n => n.name === name)!;
  return {
    root, find,
    reset: () => nodes.forEach((n, i) => { n.position.copyFrom(rest[i]![0]); n.rotationQuaternion!.copyFrom(rest[i]![1]); }),
    pose: () => { root.computeWorldMatrix(true); for (const n of nodes) n.computeWorldMatrix(true); },
    at: (name: string) => find(name).getAbsolutePosition().clone(),
  };
}
