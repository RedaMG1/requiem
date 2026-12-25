import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { smoothstep } from './smooth';

/** De la foulée au coup d'épée : le temps que le corps quitte l'une pour l'autre. */
const SECONDS = 0.13;

/**
 * La marche pose le corps entier, image par image ; un geste, lui, vient du fichier. Sans rien entre les deux, bras et jambes sautaient de l'un à l'autre.
 * `keep` retient la dernière pose de la marche, `ease` y mêle le geste qui commence.
 */
export class Handover {
  private readonly bones: { node: TransformNode; turn: Quaternion; place: Vector3 }[];
  private since = Infinity;

  constructor(root: TransformNode) {
    this.bones = root.getDescendants(false).filter(node => (node as TransformNode).rotationQuaternion && !/^finger/.test(node.name))
      .map(node => ({ node: node as TransformNode, turn: new Quaternion(), place: new Vector3() }));
  }

  keep(): void {
    this.since = 0;
    for (const { node, turn, place } of this.bones) {
      turn.copyFrom(node.rotationQuaternion!);
      place.copyFrom(node.position);
    }
  }

  /** À appeler juste après le geste. */
  ease(dt: number): void {
    if (this.since >= SECONDS) return;
    this.since += dt;
    const near = smoothstep(0, SECONDS, this.since);
    for (const { node, turn, place } of this.bones) {
      Quaternion.SlerpToRef(turn, node.rotationQuaternion!, near, node.rotationQuaternion!);
      Vector3.LerpToRef(place, node.position, near, node.position);
    }
  }
}
