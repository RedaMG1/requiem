import { readdirSync, readFileSync, statSync } from 'node:fs';
import sharp from 'sharp';
import { describe, expect, test } from 'vitest';
import { ATLAS, clothRegion, regionUv, sharedRegion } from '../src/scene/atlas';
import { evenGrain } from '../src/scene/materials';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { CreateLathe } from '@babylonjs/core/Meshes/Builders/latheBuilder';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';

const DIR = 'public/textures';
const regions = [
  ...(['colossus', 'mage', 'boss'] as const).flatMap(actor => (['robe', 'mantle', 'sleeve', 'lining'] as const).map(part => clothRegion(actor, part))),
  ...(['mail', 'hood', 'felt'] as const).map(sharedRegion),
];

describe('image des costumes', () => {
  test('aucune zone n’en touche une autre, ni ne sort de l’image', () => {
    for (const [i, a] of regions.entries()) {
      expect(a.x >= 0 && a.y >= 0 && a.x + a.width <= ATLAS && a.y + a.height <= ATLAS).toBe(true);
      for (const b of regions.slice(i + 1)) expect(a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height).toBe(false);
    }
  });
  test('le haut d’une zone est en haut de l’image', () => {
    const region = clothRegion('colossus', 'robe');
    expect(regionUv(region, 0.5, 0)[1]).toBeGreaterThan(regionUv(region, 0.5, 1)[1]);
  });
});

describe('fichiers de matières', () => {
  test('tailles prévues, et moins de 1,5 Mo en tout', async () => {
    const sizes: Record<string, number> = { 'cloth-color': ATLAS, 'cloth-normal': ATLAS / 2, 'cloth-surface': ATLAS / 2, weave: 256 };
    const files = readdirSync(DIR).filter(file => !/^(house|town)-/.test(file));
    expect(files).toHaveLength(10);
    for (const file of files) {
      const { width, height } = await sharp(readFileSync(`${DIR}/${file}`)).metadata();
      expect([file, width, height]).toEqual([file, ...Array(2).fill(sizes[file.replace('.webp', '')] ?? 512)]);
    }
    expect(files.reduce((sum, file) => sum + statSync(`${DIR}/${file}`).size, 0)).toBeLessThan(1.5e6);
  });
  test('toutes les matières du monde pèsent moins de 1,1 Mo : une zone de plus n’en ajoute pas', () => {
    const files = readdirSync(DIR).filter(file => /^(house|town)-/.test(file));
    expect(files).toHaveLength(27);
    expect(files.reduce((sum, file) => sum + statSync(`${DIR}/${file}`).size, 0)).toBeLessThan(1.1e6);
  });
  test('la maison du prologue : sept matières, moins de 1,6 Mo', () => {
    const files = readdirSync(DIR).filter(file => file.startsWith('house-'));
    expect(files).toHaveLength(21);
    expect(files.reduce((sum, file) => sum + statSync(`${DIR}/${file}`).size, 0)).toBeLessThan(1.6e6);
  });
});

test('le grain garde la même taille sur une grande pièce et sur une petite', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const turns = (size: number) => {
    const mesh = CreateLathe('piece', { shape: [new Vector3(size, 0, 0), new Vector3(size, size * 2, 0)], tessellation: 24 }, scene);
    evenGrain(mesh);
    const uv = mesh.getVerticesData('uv')!;
    const spread = (k: number) => Math.max(...uv.filter((_, i) => i % 2 === k)) - Math.min(...uv.filter((_, i) => i % 2 === k));
    return Math.max(spread(0), spread(1));
  };
  expect(turns(2) / turns(1)).toBeGreaterThan(1.7);
  expect(Number.isInteger(Math.round(turns(1) * 1e4) / 1e4)).toBe(true);
  engine.dispose();
});
