// Forge les gestes d'un corps et les greffe dans son fichier, sans toucher à ses maillages ni à ses images.
// À rejouer après chaque nouvelle version d'un modèle : node scripts/gestes/greffe.mjs [boss brother sister]
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { Accessor, Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { Body, forge } from './forge.mjs';
import { BODIES } from './corps.mjs';

/** Une rotation tient sur quatre entiers courts : un millième de degré près. */
const pack = quaternions => Int16Array.from(quaternions.flatMap(q => [q.x, q.y, q.z, q.w]), x => Math.round(Math.min(1, Math.max(-1, x)) * 32767));
const still = (values, size, limit) => values.every((x, i) => Math.abs(x - values[i % size]) <= limit);

export async function reader() {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  return new NodeIO().setLogger(new Logger(Logger.Verbosity.WARN)).registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
}

function drop(clip) {
  for (const sampler of clip.listSamplers()) {
    for (const accessor of [sampler.getInput(), sampler.getOutput()]) if (accessor.listParents().filter(p => p.propertyType !== 'Root').length <= 1) accessor.dispose();
    sampler.dispose();
  }
  for (const channel of clip.listChannels()) channel.dispose();
  clip.dispose();
}

export function graft(doc, moves, { drops = [], hipsAxis } = {}) {
  void hipsAxis;
  const root = doc.getRoot();
  const buffer = root.listBuffers()[0];
  const names = new Set([...drops, ...moves.map(m => m.name)]);
  for (const clip of root.listAnimations()) if (names.has(clip.getName())) drop(clip);
  const nodes = new Map(root.listNodes().map(n => [n.getName(), n]));
  const once = doc.createAccessor().setType('SCALAR').setArray(new Float32Array([0])).setBuffer(buffer);
  for (const { name, times, tracks, hips } of moves) {
    const clip = doc.createAnimation(name);
    const input = doc.createAccessor().setType('SCALAR').setArray(times).setBuffer(buffer);
    const add = (bone, path, type, values, normalized) => {
      const size = type === 'VEC4' ? 4 : 3;
      const fixed = still(values, size, normalized ? 3 : 1e-4);
      // Un seul instant ne donne pas la durée : le bassin, lui, garde toujours tous les siens.
      const short = fixed && path === 'rotation';
      const out = doc.createAccessor().setType(type).setNormalized(normalized).setArray(short ? values.slice(0, size) : values).setBuffer(buffer);
      const sampler = doc.createAnimationSampler().setInput(short ? once : input).setOutput(out);
      clip.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(nodes.get(bone)).setTargetPath(path).setSampler(sampler));
    };
    add('hips', 'translation', 'VEC3', hips, false);
    for (const [bone, turns] of tracks) add(bone, 'rotation', 'VEC4', pack(turns), true);
  }
  void Accessor;
}

if (process.argv[1]?.endsWith('greffe.mjs')) {
  const io = await reader();
  const asked = process.argv.slice(2);
  for (const [model, { moves, options, drops }] of Object.entries(BODIES)) {
    if (asked.length && !asked.includes(model)) continue;
    const file = `public/assets/${model}.glb`;
    const before = statSync(file).size;
    const doc = await io.readBinary(new Uint8Array(readFileSync(file)));
    doc.setLogger(new Logger(Logger.Verbosity.WARN));
    const body = new Body(doc.getRoot(), { name: model, ...options });
    graft(doc, moves.map(move => forge(body, move)), { drops });
    doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
    writeFileSync(file, await io.writeBinary(doc));
    console.log(`${model} : ${moves.length} gestes, ${(before / 1024).toFixed(0)} → ${(statSync(file).size / 1024).toFixed(0)} Ko`);
  }
}
