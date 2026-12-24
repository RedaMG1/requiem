import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { rigPath } from './blade';

interface Gltf {
  nodes: { name?: string; mesh?: number }[];
  meshes: { primitives: unknown[] }[];
  skins: unknown[];
  animations: { name: string }[];
}

/** L'en-tête JSON d'un fichier .glb : 12 octets de fichier, 8 de bloc, puis le texte. */
function header(name: string): Gltf {
  const file = readFileSync(`public/assets/${name}.glb`);
  return JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString()) as Gltf;
}

// La compression donne à chaque maillage son propre squelette : des bras séparés se dessinent deux fois.
test.each(['colossus', 'mage', 'boss'])('%s : les deux bras ne font qu’un seul dessin', name => {
  const { nodes, meshes, skins } = header(name);
  expect(nodes.filter(n => n.mesh !== undefined).map(n => n.name)).toEqual(['arms']);
  expect(meshes).toHaveLength(1);
  expect(meshes[0]!.primitives).toHaveLength(1);
  expect(skins).toHaveLength(1);
});

describe('la Duelliste d’Astra', () => {
  const OWN = ['Garde', 'Taille', 'Estocade', 'Danse', 'Contre', 'Parade', 'Esquive'];
  const BORROWED = ['Hit_A', 'Death_A', 'Lie_StandUp', 'Use_Item', 'Jump_Full_Short'];
  test('un corps, une rapière, et tous ses gestes', () => {
    const { nodes, meshes, skins, animations } = header('duelist');
    expect(nodes.filter(n => n.mesh !== undefined).map(n => n.name).sort()).toEqual(['Duelliste', 'Rapière']);
    expect(meshes.every(m => m.primitives.length === 1)).toBe(true);
    expect(skins).toHaveLength(1);
    // La carte se sert en plus du repos et de la marche.
    expect(animations.map(a => a.name).sort()).toEqual([...OWN, ...BORROWED, 'Idle', 'Walking_A', 'Running_A'].sort());
  });
  test('son fichier reste léger', () => expect(readFileSync('public/assets/duelist.glb').length).toBeLessThan(900 * 1024));

  /** Hauteur de la cheville et de l'orteil quand le pied est à plat. */
  const ANKLE = 0.15;
  test.each(['Hit_A', 'Use_Item', 'Jump_Full_Short'])('geste emprunté %s : elle a toujours un pied par terre, jamais dessous', async name => {
    const at = await rigPath('duelist');
    const [left, right] = [at(name, 'foot.l'), at(name, 'foot.r')];
    for (const [i, { y }] of left.entries()) {
      const low = Math.min(y, right[i]!.y);
      expect(low).toBeGreaterThan(ANKLE - 0.06);
      expect(low).toBeLessThan(ANKLE + 0.15);
    }
  });
  test('tombée, elle est couchée au sol', async () => {
    const at = await rigPath('duelist');
    for (const bone of ['hips', 'chest', 'head', 'foot.l', 'foot.r', 'lowerleg.l']) {
      const { y } = at('Death_A', bone).at(-1)!;
      expect(y).toBeGreaterThan(0.05);
      expect(y).toBeLessThan(0.55);
    }
  });
});
