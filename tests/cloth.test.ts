import { describe, expect, test } from 'vitest';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { createClothGrid, SEGMENTS, SLEEVE_SEGMENTS, TURNED, type Pose } from '../src/scene/cloth';

const robe = { profile: [0.12, 0.24, 0.27, 0.3, 0.4, 0.55], depth: 0.86, folds: 9, foldDepth: 0.13, length: 1, collar: 0.34 };
const sleeve = { radii: [0.09, 0.12, 0.15, 0.2], droop: 1.2 };
const pose = (patch: Partial<Pose> = {}): Pose => ({
  scale: 1, top: { x: 0, y: 1.6, z: 0 }, ground: { x: 0, y: 0, z: 0 }, right: { x: 1, z: 0 }, front: { x: 0, z: 1 },
  arms: [
    { shoulder: { x: 0.3, y: 1.4, z: 0 }, elbow: { x: 0.6, y: 1.1, z: 0.1 }, wrist: { x: 0.8, y: 1.0, z: 0.5 } },
    { shoulder: { x: -0.3, y: 1.4, z: 0 }, elbow: { x: -0.6, y: 1.1, z: 0.1 }, wrist: { x: -0.8, y: 1.0, z: 0.5 } },
  ],
  ...patch,
});
const make = () => createClothGrid([robe, { ...robe, length: 0.35 }], [sleeve, sleeve], 0.4);

describe('tissu', () => {
  test('la couture se referme : première et dernière colonne au même endroit', () => {
    const cloth = make();
    cloth.update(pose(), 16, 0);
    for (let row = 0; row < robe.profile.length; row++) {
      const a = row * (SEGMENTS + 1) * 3;
      const b = a + SEGMENTS * 3;
      for (let k = 0; k < 3; k++) {
        expect(cloth.positions[b + k]).toBeCloseTo(cloth.positions[a + k]!, 5);
        expect(cloth.normals[b + k]).toBeCloseTo(cloth.normals[a + k]!, 5);
      }
    }
  });
  test('les normales rapides vont dans le même sens que celles de Babylon', () => {
    const cloth = make();
    cloth.update(pose(), 16, 300);
    const reference = new Float32Array(cloth.positions.length);
    VertexData.ComputeNormals(cloth.positions, cloth.indices, reference);
    let worst = 1;
    let sum = 0;
    const count = cloth.positions.length / 3;
    for (let i = 0; i < count; i++) {
      const dot = [0, 1, 2].reduce((s, k) => s + reference[i * 3 + k]! * cloth.normals[i * 3 + k]!, 0);
      worst = Math.min(worst, dot);
      sum += dot;
    }
    expect(sum / count).toBeGreaterThan(0.93);
    expect(worst).toBeGreaterThan(0);
  });
  test('le bas suit le haut avec du retard, puis le rattrape sans exploser', () => {
    const cloth = make();
    cloth.update(pose(), 16, 0);
    const hem = () => cloth.positions[(robe.profile.length - 1) * (SEGMENTS + 1) * 3 + (SEGMENTS / 4) * 3]!;
    const before = hem();
    const moved = pose({ top: { x: 0.8, y: 1.6, z: 0 }, ground: { x: 0.8, y: 0, z: 0 } });
    cloth.update(moved, 16, 16);
    expect(hem() - before).toBeLessThan(0.2);
    for (let i = 0; i < 40; i++) cloth.update(moved, 100, 100 * i);
    expect(hem() - before).toBeCloseTo(0.8, 1);
  });
  test('une image figée ne produit aucune valeur invalide', () => {
    const cloth = make();
    cloth.update(pose(), 0, 0);
    cloth.update(pose({ arms: pose().arms.map(a => ({ shoulder: a.shoulder, elbow: a.shoulder, wrist: a.shoulder })) as Pose['arms'] }), 0, 0);
    expect([...cloth.positions, ...cloth.normals].every(Number.isFinite)).toBe(true);
  });
  test('un torse penché incline le col avec lui, l’ourlet reste à plat', () => {
    const cloth = make();
    const s = Math.SQRT1_2;
    cloth.update(pose({ up: { x: 0, y: s, z: s }, chestRight: { x: 1, y: 0, z: 0 }, chestFront: { x: 0, y: -s, z: s } }), 16, 0);
    const spread = (row: number) => {
      const start = row * (SEGMENTS + 1);
      const ys = Array.from({ length: SEGMENTS }, (_, i) => cloth.positions[(start + i) * 3 + 1]!);
      return Math.max(...ys) - Math.min(...ys);
    };
    expect(spread(0)).toBeGreaterThan(0.1);
    expect(spread(robe.profile.length - 1)).toBeLessThan(1e-6);
  });
  test('un choc pousse l’ourlet, pas le col, puis le tissu revient', () => {
    const cloth = make();
    cloth.update(pose(), 16, 0);
    const at = (row: number) => cloth.positions[(row * (SEGMENTS + 1) + SEGMENTS / 4) * 3]!;
    const [collar, hem] = [at(0), at(robe.profile.length - 1)];
    cloth.shove(4, 0);
    for (let i = 0; i < 5; i++) cloth.update(pose(), 16, 0);
    expect(at(robe.profile.length - 1) - hem).toBeGreaterThan(0.08);
    expect(Math.abs(at(0) - collar)).toBeLessThan(0.01);
    for (let i = 0; i < 80; i++) cloth.update(pose(), 16, 0);
    expect(at(robe.profile.length - 1)).toBeCloseTo(hem, 2);
  });
  test('le buste tourne : le haut de la robe avec lui, l’ourlet plus tard et moins', () => {
    const cloth = make();
    cloth.update(pose({ chestRight: { x: 1, y: 0, z: 0 }, chestFront: { x: 0, y: 0, z: 1 } }), 16, 0);
    const twisted = pose({ chestRight: { x: 0, y: 0, z: -1 }, chestFront: { x: 1, y: 0, z: 0 } });
    /** Angle du premier point de cette rangée autour de l'axe du corps. */
    const angle = (row: number) => Math.atan2(cloth.positions[row * (SEGMENTS + 1) * 3]!, cloth.positions[row * (SEGMENTS + 1) * 3 + 2]!);
    cloth.update(twisted, 16, 0);
    expect(angle(1)).toBeGreaterThan(angle(robe.profile.length - 1) + 0.3);
    for (let i = 0; i < 100; i++) cloth.update(twisted, 16, 0);
    expect(angle(0)).toBeCloseTo(Math.PI / 2, 1);
    expect(angle(robe.profile.length - 1)).toBeGreaterThan(0.4);
    expect(angle(robe.profile.length - 1)).toBeLessThan(1.2);
  });
  test('la manche pend sous le poignet', () => {
    const cloth = make();
    cloth.update(pose(), 16, 0);
    const start = 2 * (robe.profile.length + TURNED.robe) * (SEGMENTS + 1) * 3;
    let lowest = Infinity;
    for (let i = start + 1; i < cloth.positions.length; i += 3) lowest = Math.min(lowest, cloth.positions[i]!);
    expect(lowest).toBeLessThan(1 - 0.25);
  });
  test('l’ourlet rentre à l’intérieur : le tissu a une épaisseur', () => {
    const cloth = make();
    cloth.update(pose(), 16, 0);
    const width = (row: number) => Math.max(...Array.from({ length: SEGMENTS }, (_, s) => Math.hypot(cloth.positions[(row * (SEGMENTS + 1) + s) * 3]!, cloth.positions[(row * (SEGMENTS + 1) + s) * 3 + 2]!)));
    const hem = robe.profile.length - 1;
    expect(width(hem + 1)).toBeCloseTo(width(hem), 5);
    expect(width(hem + 2)).toBeLessThan(width(hem) * 0.95);
  });
  test('une manche courte s’arrête avant le poignet', () => {
    const reach = (end: number) => {
      const cloth = createClothGrid([], [{ ...sleeve, droop: 0, end }], 0);
      cloth.update(pose(), 16, 0);
      return cloth.positions[(sleeve.radii.length - 1) * (SLEEVE_SEGMENTS + 1) * 3 + 2]!;
    };
    expect(reach(1)).toBeCloseTo(0.5, 1);
    expect(reach(0.6)).toBeLessThan(0.3);
  });
  test('la lumière entre mal dans les plis, sous la pèlerine et à l’intérieur', () => {
    const cloth = make();
    const row = (r: number) => [...cloth.shades.slice(r * (SEGMENTS + 1), (r + 1) * (SEGMENTS + 1))];
    const mean = (r: number) => row(r).reduce((sum, value) => sum + value, 0) / (SEGMENTS + 1);
    expect(cloth.shades.every(value => value >= 0 && value <= 1)).toBe(true);
    expect(Math.min(...row(3))).toBeLessThan(Math.max(...row(3)) * 0.7);
    expect(mean(1)).toBeLessThan(mean(3) * 0.6);
    expect(mean(robe.profile.length + 1)).toBeLessThan(mean(3) * 0.5);
  });
});
