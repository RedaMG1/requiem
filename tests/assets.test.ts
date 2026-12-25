import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { openModel, rigPath } from './blade';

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
test.each(['colossus', 'mage'])('%s : les deux bras ne font qu’un seul dessin', name => {
  const { nodes, meshes, skins } = header(name);
  expect(nodes.filter(n => n.mesh !== undefined).map(n => n.name)).toEqual(['arms']);
  expect(meshes).toHaveLength(1);
  expect(meshes[0]!.primitives).toHaveLength(1);
  expect(skins).toHaveLength(1);
});

describe('le Veilleur d’Astra', async () => {
  const root = await openModel('boss');
  const node = (name: string) => root.listNodes().find(n => n.getName() === name)!;
  const shape = (name: string) => node(name).getMesh()!.listPrimitives()[0]!;
  const triangles = (name: string) => shape(name).getIndices()!.getCount() / 3;

  test('un corps d’un seul dessin, sa lame, son ombre, et les mains des veilleurs errants', () => {
    const { nodes, meshes } = header('boss');
    expect(nodes.filter(n => n.mesh !== undefined).map(n => n.name).sort()).toEqual(['Lame', 'Mains', 'Ombre', 'Veilleur']);
    expect(meshes.every(m => m.primitives.length === 1)).toBe(true);
  });
  test('il reste léger : triangles, os, poids du fichier', () => {
    expect(triangles('Veilleur')).toBeLessThan(11_500);
    expect(triangles('Lame')).toBeLessThan(1000);
    expect(triangles('Ombre')).toBeLessThan(1000);
    // Le corps et son ombre ont les mêmes os : le jeu ne les envoie qu'une fois. Trente sont ses phalanges.
    expect(node('Ombre').getSkin()).toBe(node('Veilleur').getSkin());
    expect(node('Veilleur').getSkin()!.listJoints().length).toBeLessThan(56);
    expect(readFileSync('public/assets/boss.glb').length).toBeLessThan(1000 * 1024);
  });
  test('ses gestes sont toujours là, et rien d’Astra n’en apporte d’autres', () => expect(root.listAnimations()).toHaveLength(16));
  test('onze flammes, et un masque où poser le regard', () => {
    const { flames, face } = node('head').getExtras() as { flames: number[][]; face: number[] };
    expect(flames).toHaveLength(11);
    expect(face).toHaveLength(3);
    // La couronne est droite : autant de bougies à gauche qu'à droite, la plus haute au milieu.
    expect(Math.abs(flames.reduce((sum, [x]) => sum + x!, 0) / 11)).toBeLessThan(0.02);
    expect(Math.max(...flames.map(([, y]) => y!))).toBe(flames[5]![1]);
  });
  test.each(['robe', 'cape'])('%s : cinq anneaux jusqu’au sol, et chacun porte du tissu', chain => {
    const joints = node('Veilleur').getSkin()!.listJoints().map(j => j.getName());
    const held = shape('Veilleur'), bones = held.getAttribute('JOINTS_0')!, weights = held.getAttribute('WEIGHTS_0')!;
    /** Le point que chaque os tient le plus fort. */
    const most = new Map<string, number>();
    for (let i = 0; i < bones.getCount(); i++) {
      const four = weights.getElement(i, []);
      if (Math.abs(four.reduce((a, b) => a + b, 0) - 1) > 0.01) throw new Error(`point ${i} : ${four}`);
      bones.getElement(i, []).forEach((j, k) => most.set(joints[j]!, Math.max(most.get(joints[j]!) ?? 0, four[k]!)));
    }
    const heights = [1, 2, 3, 4, 5].map(i => node(`${chain}.${i}`).getTranslation()[1]!);
    expect(heights).toEqual([...heights].sort((a, b) => b - a));
    expect(heights[4]).toBeCloseTo(0, 3);
    for (const i of [1, 2, 3, 4, 5]) expect(most.get(`${chain}.${i}`)).toBeGreaterThan(0.4);
    // L'ourlet balance seul : rien d'autre ne le retient.
    expect(most.get(`${chain}.5`)).toBeGreaterThan(0.95);
  });
});

test('la lanterne d’Astra : deux dessins, légère, et sa main au milieu de l’anse', async () => {
  const meshes = (await openModel('lantern')).listMeshes();
  expect(meshes.map(m => m.getName())).toEqual(['Fer', 'Flamme']);
  const points = meshes.map(m => m.listPrimitives()[0]!);
  expect(points.reduce((sum, p) => sum + p.getIndices()!.getCount() / 3, 0)).toBeLessThan(700);
  // L'origine est au milieu de l'anse, et le pied descend jusqu'au sol quand elle est posée (`STANDING`, dans `lamp.ts`).
  const [low, high] = [points[0]!.getAttribute('POSITION')!.getMin([]), points[0]!.getAttribute('POSITION')!.getMax([])];
  expect(low[1]).toBeCloseTo(-0.645, 2);
  expect(high[1]).toBeCloseTo(0.087, 2);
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
