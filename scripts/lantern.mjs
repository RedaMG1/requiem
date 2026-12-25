// Prépare la lanterne d'Astra (`art/lantern.glb`) pour le jeu : tout le fer en un dessin, la flamme en un autre.
//   node scripts/lantern.mjs
// L'origine du modèle est la main qui tient l'anse.
import { statSync } from 'node:fs';
import { Document } from '@gltf-transform/core';
import { weld } from '@gltf-transform/functions';
import { reader } from './gestes/greffe.mjs';

const SOURCE = 'art/lantern.glb';
const OUT = 'public/assets/lantern.glb';
/** Le fer du jeu (`ironwork`, `lamp-iron`) donne la couleur : les sommets ne disent que l'écart. Le bronze garde celle d'Astra. */
const IRON = [0.09, 0.085, 0.09];

const io = await reader();
const from = (await io.read(SOURCE)).getRoot();
const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene('Lanterne');
const part = (name, chosen) => {
  const points = [], normals = [], colors = [], indices = [];
  for (const prim of from.listMeshes()[0].listPrimitives()) {
    const material = prim.getMaterial();
    if (!chosen(material.getName())) continue;
    const tint = material.getName().startsWith('Bronze') ? material.getBaseColorFactor().slice(0, 3).map((c, i) => c / IRON[i]) : [1, 1, 1];
    const [at, facing] = ['POSITION', 'NORMAL'].map(s => prim.getAttribute(s)), first = points.length / 3;
    for (let i = 0; i < at.getCount(); i++) {
      points.push(...at.getElement(i, []));
      normals.push(...facing.getElement(i, []));
      colors.push(...tint);
    }
    indices.push(...[...prim.getIndices().getArray()].map(i => i + first));
  }
  const accessor = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const prim = doc.createPrimitive().setIndices(accessor('SCALAR', new Uint16Array(indices)))
    .setAttribute('POSITION', accessor('VEC3', new Float32Array(points))).setAttribute('NORMAL', accessor('VEC3', new Float32Array(normals)));
  if (colors.some(c => c !== 1)) prim.setAttribute('COLOR_0', accessor('VEC3', new Float32Array(colors)));
  scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
  return indices.length / 3;
};
const iron = part('Fer', name => name !== 'Lueur'), flame = part('Flamme', name => name === 'Lueur');
await doc.transform(weld());
await io.write(OUT, doc);
console.log(`Lanterne : ${iron} triangles de fer, ${flame} de flamme, ${(statSync(OUT).size / 1024).toFixed(0)} Ko`);
