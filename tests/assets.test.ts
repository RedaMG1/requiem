import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

interface Gltf { nodes: { name?: string; mesh?: number }[]; meshes: { primitives: unknown[] }[]; skins: unknown[] }

/** L'en-tête JSON d'un fichier .glb : 12 octets de fichier, 8 de bloc, puis le texte. */
function header(name: string): Gltf {
  const file = readFileSync(`public/assets/${name}.glb`);
  return JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString()) as Gltf;
}

// La compression donne à chaque maillage son propre squelette : des bras séparés se dessinent deux fois.
test.each(['duelist', 'colossus', 'mage', 'boss'])('%s : les deux bras ne font qu’un seul dessin', name => {
  const { nodes, meshes, skins } = header(name);
  expect(nodes.filter(n => n.mesh !== undefined).map(n => n.name)).toEqual(['arms']);
  expect(meshes).toHaveLength(1);
  expect(meshes[0]!.primitives).toHaveLength(1);
  expect(skins).toHaveLength(1);
});
