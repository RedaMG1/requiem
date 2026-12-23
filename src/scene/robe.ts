import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Material } from '@babylonjs/core/Materials/material';
import type { Scene } from '@babylonjs/core/scene';

export interface RobeDef {
  /** Rayons le long de la robe, du col à l'ourlet, en unités du personnage. */
  profile: readonly number[];
  /** Aplatit la robe d'avant en arrière. */
  depth: number;
  folds: number;
  foldDepth: number;
  /** Longueur : 1 descend jusqu'au sol, 0,3 fait une pèlerine. */
  length: number;
  /** Hauteur du col au-dessus de l'os du torse. */
  collar: number;
  /** Bandes de broderie, en couleur multipliée par celle du tissu. */
  trim?: {
    color: readonly [number, number, number];
    /** Ourlet : part de la longueur, en bas. */
    hem?: number;
    /** Étole : deux bandes verticales sur le devant, entre ces deux angles. */
    stole?: readonly [number, number];
  };
}

const SEGMENTS = 64;

/**
 * Tissu recalculé à chaque image entre le torse et le sol. Le bas suit le haut avec du retard :
 * c'est ce qui donne du poids aux esquives et aux attaques.
 */
export class Robe {
  readonly mesh: Mesh;
  private readonly positions: Float32Array;
  private readonly normals: Float32Array;
  private readonly indices: number[] = [];
  private readonly rings: number;
  private readonly lag: Vector3[] = [];
  private settled = false;

  constructor(
    scene: Scene,
    private readonly def: RobeDef,
    private readonly chest: TransformNode,
    private readonly root: TransformNode,
    material: Material,
    private readonly phase: number,
  ) {
    this.rings = def.profile.length;
    const count = this.rings * (SEGMENTS + 1);
    this.positions = new Float32Array(count * 3);
    this.normals = new Float32Array(count * 3);
    for (let r = 0; r < this.rings - 1; r++) {
      for (let s = 0; s < SEGMENTS; s++) {
        const a = r * (SEGMENTS + 1) + s;
        const b = a + SEGMENTS + 1;
        this.indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    for (let r = 0; r < this.rings; r++) this.lag.push(new Vector3());
    this.mesh = new Mesh('robe', scene);
    const data = new VertexData();
    data.colors = this.paint();
    data.positions = this.positions;
    data.normals = this.normals;
    data.indices = this.indices;
    data.applyToMesh(this.mesh, true);
    this.mesh.material = material;
    this.mesh.alwaysSelectAsActiveMesh = true;
    this.mesh.isPickable = false;
  }

  /** Peint l'ourlet et l'étole dans les couleurs de sommets : aucun dessin de plus. */
  private paint(): Float32Array {
    const { trim } = this.def;
    const colors = new Float32Array(this.rings * (SEGMENTS + 1) * 4).fill(1);
    if (!trim) return colors;
    for (let r = 0; r < this.rings; r++) {
      const low = r / (this.rings - 1);
      for (let s = 0; s <= SEGMENTS; s++) {
        const angle = Math.abs(((s / SEGMENTS) * Math.PI * 2 + Math.PI) % (Math.PI * 2) - Math.PI);
        const onHem = trim.hem !== undefined && low > 1 - trim.hem;
        const onStole = trim.stole !== undefined && angle >= trim.stole[0] && angle <= trim.stole[1];
        if (onHem || onStole) colors.set(trim.color, (r * (SEGMENTS + 1) + s) * 4);
      }
    }
    return colors;
  }

  update(dtMs: number, nowMs: number): void {
    const { def } = this;
    const scale = this.root.scaling.x;
    const chest = this.chest.getAbsolutePosition();
    const up = this.chest.getDirection(Vector3.UpReadOnly);
    const top = chest.add(up.scale(def.collar * scale));
    const ground = this.root.position;
    const right = this.root.getDirection(Vector3.RightReadOnly);
    const front = this.root.getDirection(new Vector3(0, 0, 1));
    const t = nowMs * 0.001 + this.phase;

    for (let r = 0; r < this.rings; r++) {
      const down = (r / (this.rings - 1)) * def.length;
      // Le tissu tombe droit depuis le torse, puis rejoint peu à peu l'aplomb des pieds.
      const pull = down * down * 0.65;
      const goal = new Vector3(
        top.x + (ground.x - top.x) * pull,
        top.y + (ground.y + 0.015 - top.y) * down,
        top.z + (ground.z - top.z) * pull,
      );
      const center = this.lag[r]!;
      const stiffness = this.settled ? 1 - Math.exp(-dtMs / (12 + 150 * down)) : 1;
      center.x += (goal.x - center.x) * stiffness;
      center.z += (goal.z - center.z) * stiffness;
      center.y = goal.y;

      const radius = def.profile[r]! * scale;
      const fold = def.foldDepth * Math.min(1, down * 1.3);
      for (let s = 0; s <= SEGMENTS; s++) {
        const angle = (s / SEGMENTS) * Math.PI * 2;
        const ripple =
          Math.cos(angle * def.folds + this.phase + Math.sin(angle * 2 + this.phase) * 0.9) * fold +
          Math.sin(angle * 3 + t * 0.9 + down * 2) * 0.022 * down;
        const reach = radius * (1 + ripple);
        const x = Math.sin(angle) * reach;
        const z = Math.cos(angle) * reach * def.depth;
        const at = (r * (SEGMENTS + 1) + s) * 3;
        this.positions[at] = center.x + right.x * x + front.x * z;
        this.positions[at + 1] = center.y;
        this.positions[at + 2] = center.z + right.z * x + front.z * z;
      }
    }
    this.settled = true;
    VertexData.ComputeNormals(this.positions, this.indices, this.normals);
    // Couture : première et dernière colonne partagent la même normale.
    for (let r = 0; r < this.rings; r++) {
      const a = r * (SEGMENTS + 1) * 3;
      const b = a + SEGMENTS * 3;
      for (let k = 0; k < 3; k++) {
        const mean = (this.normals[a + k]! + this.normals[b + k]!) / 2;
        this.normals[a + k] = this.normals[b + k] = mean;
      }
    }
    this.mesh.updateVerticesData(VertexBuffer.PositionKind, this.positions);
    this.mesh.updateVerticesData(VertexBuffer.NormalKind, this.normals);
  }
}
