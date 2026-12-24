import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import type { Material } from '@babylonjs/core/Materials/material';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { ActorId } from '../core/types';
import { createClothGrid, type ClothGrid, type Pose, type RobeShape, type SleeveShape } from './cloth';
import { clothUv, type ClothPart } from './clothPaint';

export interface Clothes {
  robe: RobeShape;
  mantle: RobeShape;
  sleeve: SleeveShape;
}

export interface ArmBones {
  shoulder: TransformNode;
  elbow: TransformNode;
  wrist: TransformNode;
}

export interface BodyBones {
  root: TransformNode;
  chest: TransformNode;
  arms: readonly [ArmBones, ArmBones];
}

const FRONT = new Vector3(0, 0, 1);

/** Robe, pèlerine et manches d'un personnage, en un seul maillage recalculé à chaque image. */
export class Garment {
  readonly mesh: Mesh;
  private readonly cloth: ClothGrid;
  private readonly pose: Pose;
  private readonly up = new Vector3();
  private readonly right = new Vector3();
  private readonly front = new Vector3();
  private readonly chestRight = new Vector3();
  private readonly chestFront = new Vector3();

  constructor(scene: Scene, id: ActorId, clothes: Clothes, private readonly bones: BodyBones, material: Material, phase: number) {
    this.cloth = createClothGrid([clothes.robe, clothes.mantle], [clothes.sleeve, clothes.sleeve], phase);
    this.pose = {
      scale: bones.root.scaling.x,
      top: bones.chest.getAbsolutePosition(),
      up: this.up,
      ground: bones.root.position,
      right: this.right,
      front: this.front,
      chestRight: this.chestRight,
      chestFront: this.chestFront,
      arms: [0, 1].map(i => {
        const arm = bones.arms[i]!;
        return { shoulder: arm.shoulder.getAbsolutePosition(), elbow: arm.elbow.getAbsolutePosition(), wrist: arm.wrist.getAbsolutePosition() };
      }) as unknown as Pose['arms'],
    };
    const parts: ClothPart[] = ['robe', 'mantle', 'sleeve', 'sleeve'];
    const uvs: number[] = [];
    this.cloth.pieces.forEach(({ rows, columns }, i) => {
      for (let r = 0; r < rows; r++) for (let s = 0; s < columns; s++) uvs.push(...clothUv(id, parts[i]!, s / (columns - 1), r / (rows - 1)));
    });
    this.mesh = new Mesh(`${id}-garment`, scene);
    const data = new VertexData();
    data.positions = this.cloth.positions;
    data.normals = this.cloth.normals;
    data.uvs = uvs;
    data.indices = this.cloth.indices;
    data.applyToMesh(this.mesh, true);
    this.mesh.material = material;
    this.mesh.alwaysSelectAsActiveMesh = true;
    this.mesh.isPickable = false;
  }

  update(dtMs: number, nowMs: number): void {
    const { root, chest, arms } = this.bones;
    // Recalcule la chaîne d'os jusqu'aux poignets, sinon le tissu aurait une image de retard.
    for (const { wrist } of arms) wrist.computeWorldMatrix(true);
    this.pose.scale = root.scaling.x;
    this.pose.top = chest.getAbsolutePosition();
    chest.getDirectionToRef(Vector3.UpReadOnly, this.up);
    chest.getDirectionToRef(Vector3.RightReadOnly, this.chestRight);
    chest.getDirectionToRef(FRONT, this.chestFront);
    this.chestRight.normalize();
    this.chestFront.normalize();
    root.getDirectionToRef(Vector3.RightReadOnly, this.right);
    root.getDirectionToRef(FRONT, this.front);
    arms.forEach(({ shoulder, elbow, wrist }, i) => {
      const arm = this.pose.arms[i]!;
      arm.shoulder = shoulder.getAbsolutePosition();
      arm.elbow = elbow.getAbsolutePosition();
      arm.wrist = wrist.getAbsolutePosition();
    });
    this.cloth.update(this.pose, dtMs, nowMs);
    // Écrit droit dans les tampons : passer par le maillage referait ses clés de matériau à chaque image.
    this.mesh.getVertexBuffer(VertexBuffer.PositionKind)!.update(this.cloth.positions);
    this.mesh.getVertexBuffer(VertexBuffer.NormalKind)!.update(this.cloth.normals);
  }
}
