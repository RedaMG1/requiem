import { readFileSync } from 'node:fs';
import { NodeIO, type Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { beforeAll, describe, expect, test } from 'vitest';
import { METER, type HumanId } from '../src/prologue/types';
import { rigPath } from './blade';

const SWORD = ['Garde', 'Taille', 'Estocade', 'Danse', 'Contre', 'Parade', 'Esquive'];
/** Taille en mètres, semelles comprises, sans les cheveux. Limites de triangles et de poids. */
const PEOPLE: Record<HumanId, { meters: number; triangles: number; bytes: number; props: string[]; clips: string[] }> = {
  brother: {
    meters: 1.8, triangles: 14_000, bytes: 2.2, props: ['Bâton', 'Épée', 'Épée brisée'],
    clips: [...SWORD, 'Assaut', 'Idle', 'Walking_A', 'Running_A', 'Sit_Chair_Idle', 'Sit_Chair_Down', 'Sit_Chair_StandUp', 'Interact', 'PickUp', 'Use_Item', 'Hit_A', 'Hit_B', 'Death_A',
      'Lie_Idle', 'Lie_StandUp', 'Jump_Full_Short', 'Dodge_Backward', 'Block', 'Blocking'],
  },
  sister: {
    meters: 1.33, triangles: 10_000, bytes: 1.5, props: ['Bâton'],
    clips: ['Idle', 'Walking_A', 'Running_A', 'Sit_Chair_Idle', 'Lie_Idle', 'Cheer', 'Interact', 'Hit_A', 'Jump_Idle', 'Dodge_Backward',
      'Attente', 'CoupHaut', 'CoupTravers', 'CoupPointe', 'CoupBas'],
  },
  mother: { meters: 1.66, triangles: 10_000, bytes: 1.5, props: [], clips: ['Idle', 'Walking_A', 'Sit_Chair_Idle', 'Sit_Chair_StandUp', 'Interact', 'Use_Item', 'Hit_A', 'Block'] },
};
const BONES = ['root', 'hips', 'spine', 'chest', 'head', ...['l', 'r'].flatMap(s => ['upperarm', 'lowerarm', 'wrist', 'hand', 'handslot', 'upperleg', 'lowerleg', 'foot', 'toes', 'eye'].map(b => `${b}.${s}`))];
const DRAWN = ['Cheveux', 'Corps', 'Tête'];
const IDS = Object.keys(PEOPLE) as HumanId[];

const bytes = (id: string) => readFileSync(`public/assets/${id}.glb`);
const docs = {} as Record<HumanId | 'duelist', Document>;
beforeAll(async () => {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  for (const id of [...IDS, 'duelist'] as const) docs[id] = await io.readBinary(new Uint8Array(bytes(id)));
});

describe.each(IDS)('%s', id => {
  const { meters, triangles, bytes: limit, props, clips } = PEOPLE[id];
  const mesh = (name: string) => docs[id].getRoot().listNodes().find(n => n.getName() === name)!.getMesh()!;
  const primitive = (name: string) => mesh(name).listPrimitives()[0]!;

  test('trois dessins, un squelette, et ses objets à part', () => {
    const drawn = docs[id].getRoot().listNodes().filter(n => n.getMesh());
    expect(drawn.map(n => n.getName()).sort()).toEqual([...DRAWN, ...props].sort());
    expect(drawn.every(n => n.getMesh()!.listPrimitives().length === 1)).toBe(true);
    expect(new Set(drawn.map(n => n.getMesh()!.listPrimitives()[0]!.getMaterial()!)).size).toBe(3);
    expect(new Set(drawn.flatMap(n => n.getSkin() ?? [])).size).toBe(1);
    for (const name of props) {
      const holder = drawn.find(n => n.getName() === name)!;
      let hand = holder.getParentNode();
      while (hand && hand.getName() !== 'handslot.r') hand = hand.getParentNode();
      expect(hand).toBeTruthy();
      expect(holder.getSkin()).toBeNull();
    }
  });
  test('les os attendus par le jeu', () => {
    const names = docs[id].getRoot().listNodes().map(n => n.getName());
    for (const bone of BONES) expect(names).toContain(bone);
  });
  test('la tête ne tient qu’à la tête et au buste : un bout de doigt y restait collé, et flottait près de la main', () => {
    if (id !== 'brother') return; // Sa mère et sa sœur seront refaites avec le prologue.
    const node = docs[id].getRoot().listNodes().find(n => n.getName() === 'Tête')!, joints = node.getSkin()!.listJoints().map(j => j.getName());
    const [which, weights] = [primitive('Tête').getAttribute('JOINTS_0')!, primitive('Tête').getAttribute('WEIGHTS_0')!];
    const held = new Set<string>();
    for (let i = 0; i < which.getCount(); i++) which.getElement(i, []).forEach((j, k) => weights.getElement(i, [])[k]! > 0 && held.add(joints[j]!));
    expect([...held].filter(name => /lowerarm|wrist|hand|finger/.test(name))).toEqual([]);
  });
  test('tous ses gestes, et rien d’autre', () => expect(docs[id].getRoot().listAnimations().map(a => a.getName()).sort()).toEqual([...clips].sort()));
  test('légère : triangles, images, fichier', () => {
    const count = docs[id].getRoot().listMeshes().reduce((sum, m) => sum + m.listPrimitives()[0]!.getIndices()!.getCount() / 3, 0);
    expect(count).toBeLessThanOrEqual(triangles);
    expect(bytes(id).length).toBeLessThan(limit * 1024 * 1024);
    for (const texture of docs[id].getRoot().listTextures()) {
      expect(texture.getMimeType()).toBe('image/webp');
      expect(Math.max(...texture.getSize()!)).toBeLessThanOrEqual(1024);
    }
  });
  test('six expressions, sur la tête seulement', () => {
    expect(mesh('Tête').getExtras().targetNames).toEqual(['blink', 'talk', 'smile', 'fear', 'grief', 'anger']);
    expect(primitive('Tête').listTargets()).toHaveLength(6);
    for (const target of primitive('Tête').listTargets()) {
      const moves = target.getAttribute('POSITION')!, most = Array.from({ length: moves.getCount() }, (_, i) => Math.hypot(...moves.getElement(i, []))).reduce((a, b) => Math.max(a, b), 0);
      expect(most).toBeGreaterThan(0.003);
      expect(most).toBeLessThan(0.12);
    }
    for (const name of ['Corps', 'Cheveux']) expect(primitive(name).listTargets()).toHaveLength(0);
  });
  test('sa taille', async () => {
    const at = await rigPath(id);
    // Les yeux sont à peu près aux quatorze quinzièmes d'un adulte ; un enfant a la tête plus grande.
    const eye = at('Idle', 'eye.l')[0]!.y / METER;
    expect(eye / meters).toBeGreaterThan(id === 'sister' ? 0.88 : 0.9);
    expect(eye / meters).toBeLessThan(0.955);
  });
  test('debout, ses pieds sont à plat sur le sol', async () => {
    const at = await rigPath(id);
    for (const side of ['l', 'r']) {
      const [ankle, front] = [at('Idle', `foot.${side}`), at('Idle', `toes.${side}`)];
      for (const [i, { y }] of front.entries()) {
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(0.075);
        expect(ankle[i]!.y - y).toBeGreaterThan(0.03);
      }
    }
  });
  test('aucun geste n’enfonce un pied dans le sol', async () => {
    const at = await rigPath(id);
    for (const clip of clips) for (const bone of ['toes.l', 'toes.r', 'foot.l', 'foot.r']) expect(Math.min(...at(clip, bone).map(p => p.y)), `${clip} ${bone}`).toBeGreaterThan(-0.035);
  });
  test('le rouge des points dit où le tissu se balance', () => {
    const color = primitive('Corps').getAttribute('COLOR_0')!;
    const red = Array.from({ length: color.getCount() }, (_, i) => color.getElement(i, [])[0]!);
    expect(Math.min(...red)).toBe(0);
    expect(Math.max(...red)).toBeGreaterThan(0.95);
  });
});

test('les trois ensemble pèsent moins de cinq mégaoctets', () => expect(IDS.reduce((sum, id) => sum + bytes(id).length, 0)).toBeLessThan(5 * 1024 * 1024));
test('le frère sait tout ce que sait la Duelliste', () => {
  const own = docs.brother.getRoot().listAnimations().map(a => a.getName());
  for (const clip of docs.duelist.getRoot().listAnimations()) expect(own).toContain(clip.getName());
});
test('le frère tient son épée devant lui en garde', async () => {
  const at = await rigPath('brother');
  const [hand, tip] = [at('Garde', 'handslot.r'), at('Garde', 'handslot.r', 1.4)];
  expect(tip[0]!.z).toBeGreaterThan(hand[0]!.z + 0.5);
});
