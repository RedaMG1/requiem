// Prépare public/assets à partir des packs KayKit (CC0, GitHub).
// Usage : node scripts/assets.mjs [dossier contenant déjà adv/ skel/ dun/]
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, resample } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { giveHands } from './hands.mjs';
import { retarget } from './retarget.mjs';

const GITHUB = 'https://github.com/KayKit-Game-Assets';
const PACKS = {
  adv: 'KayKit-Character-Pack-Adventures-1.0',
  skel: 'KayKit-Character-Pack-Skeletons-1.0',
  dun: 'KayKit-Dungeon-Remastered-1.0',
};
const OUT = 'public/assets';

const COMMON = ['Block_Hit', 'Dodge_Backward', 'Jump_Full_Short', 'Hit_A', 'Death_A', 'Lie_StandUp', 'Use_Item'];
/** On garde le squelette et les gestes. Les costumes cachent le corps, sauf les avant-bras et les mains, empruntés à la Duelliste. */
const CHARACTERS = [
  {
    out: 'duelist', pack: 'adv', file: 'Rogue_Hooded',
    // Corps, habits, rapière et attaques d'Astra. Elle n'emprunte au pack que ces gestes-là.
    body: 'art/duelist.glb',
    clips: ['Hit_A', 'Death_A', 'Lie_StandUp', 'Use_Item', 'Jump_Full_Short', 'Idle', 'Walking_A', 'Running_A'],
  },
  {
    out: 'colossus', pack: 'adv', file: 'Barbarian',
    hands: { size: 1.3, length: 1, right: 'grip', left: 'grip', plain: [0.36, 0.33, 0.31], trim: [0.5, 0.36, 0.2] },
    clips: ['2H_Melee_Idle', '2H_Melee_Attack_Slice', '2H_Melee_Attack_Chop', '2H_Melee_Attack_Spinning', 'Blocking', 'Block_Attack', 'Running_A', 'Running_B', ...COMMON],
  },
  {
    out: 'mage', pack: 'adv', file: 'Mage',
    hands: { size: 1.22, length: 1.06, right: 'grip', left: 'open', plain: [0.03, 0.026, 0.036], trim: [0.13, 0.115, 0.15] },
    clips: ['Idle', 'Spellcast_Shoot', 'Spellcast_Long', 'Spellcast_Raise', 'Running_A', ...COMMON],
  },
  {
    out: 'boss', pack: 'skel', file: 'Skeleton_Warrior',
    hands: { size: 1.12, length: 1.2, right: 'grip', left: 'open', plain: [0.42, 0.34, 0.26], trim: [0.3, 0.2, 0.1] },
    clips: ['Idle_Combat', '2H_Melee_Attack_Slice', '1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Slice_Horizontal', '2H_Melee_Attack_Chop',
      '1H_Melee_Attack_Jump_Chop', '2H_Melee_Attack_Spin', '2H_Melee_Attack_Stab', 'Throw', 'Unarmed_Melee_Attack_Punch_A', 'Taunt_Longer',
      'Death_C_Skeletons', 'Hit_A', 'Hit_B', 'Sit_Floor_Down', 'Sit_Floor_StandUp'],
  },
];
const HEAD_SCALE = 0.8;
const PROPS = [['floor_tile_large', 'dun'], ['floor_tile_large_rocks', 'dun']];

function findFile(dir, name) {
  for (const entry of readdirSync(dir, { withFileTypes: true, recursive: true })) {
    if (entry.isFile() && entry.name === name && !entry.parentPath.includes('fbx')) return join(entry.parentPath, name);
  }
  throw new Error(`introuvable : ${name}`);
}

const REST = { translation: 'getTranslation', rotation: 'getRotation', scale: 'getScale' };

/**
 * Retire les canaux inutiles, qui pèsent plus lourd que les mouvements eux-mêmes :
 * contrôleurs IK du logiciel d'animation, valeurs qui ne quittent jamais la pose de repos,
 * et l'échelle de la tête, fixée une fois pour toutes par ce script.
 */
function slimAnimations(root) {
  const joints = new Set(root.listSkins().flatMap(skin => skin.listJoints()));
  for (const clip of root.listAnimations()) {
    for (const channel of clip.listChannels()) {
      const node = channel.getTargetNode();
      const path = channel.getTargetPath();
      const name = node?.getName() ?? '';
      const helper = !node || /IK|control/.test(name) || (!joints.has(node) && !name.startsWith('handslot'));
      const rest = node?.[REST[path]]?.() ?? [];
      const values = channel.getSampler().getOutput().getArray();
      const still = values.every((v, i) => Math.abs(v - rest[i % rest.length]) < 1e-3);
      if (helper || still || (path === 'scale' && name === 'head')) {
        channel.getSampler().dispose();
        channel.dispose();
      }
    }
  }
}

/** Teintes du visage peint de la Duelliste, dans son nuancier : l'ivoire, les yeux, les sourcils et la bouche. */
const PAINTED = ['255,243,219', '12,4,15', '159,91,44', '99,35,49'];

/** Place des pastilles du nuancier dans l'image. */
const SWATCH = { from: [0.8195, 0.8195], step: 0.0352 };

/** Retire ce visage plat : le jeu pose à la place un masque sculpté (`createMask`). */
async function unmask(doc) {
  const prim = doc.getRoot().listMeshes().find(m => m.getName() === 'Duelliste').listPrimitives()[0];
  const head = doc.getRoot().listSkins()[0].listJoints().findIndex(node => node.getName() === 'head');
  const { data, info } = await sharp(prim.getMaterial().getBaseColorTexture().getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const [uv, joints, weights] = ['TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'].map(name => prim.getAttribute(name));
  const painted = i => {
    const weight = weights.getElement(i, []);
    if (joints.getElement(i, [])[weight.indexOf(Math.max(...weight))] !== head) return false;
    const [u, v] = uv.getElement(i, []);
    const at = (Math.floor(v * info.height) * info.width + Math.floor(u * info.width)) * 3;
    return u > 0.82 && v > 0.82 && PAINTED.includes(data.subarray(at, at + 3).join());
  };
  // Chaque teinte du nuancier se lit en son centre : l'or et les gemmes n'ont pas à montrer la trame du velours.
  for (let i = 0; i < uv.getCount(); i++) {
    const [u, v] = uv.getElement(i, []);
    if (u > 0.82 && v > 0.82) uv.setElement(i, [u, v].map((value, k) => (Math.floor((value - SWATCH.from[k]) / SWATCH.step) + 0.5) * SWATCH.step + SWATCH.from[k]));
  }
  const indices = prim.getIndices().getArray();
  prim.getIndices().setArray(indices.filter((_, k) => !painted(indices[k - (k % 3)])));
}

const given = process.argv[2];
const source = given ?? mkdtempSync(join(tmpdir(), 'kaykit-'));
if (!given) {
  for (const [dir, repo] of Object.entries(PACKS)) {
    execFileSync('git', ['clone', '-q', '--depth', '1', `${GITHUB}/${repo}.git`, join(source, dir)], { stdio: 'inherit' });
  }
}

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.WARN)).registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

async function save(doc, name, size = 512, kernel = 'nearest') {
  doc.setLogger(new Logger(Logger.Verbosity.WARN));
  for (const texture of doc.getRoot().listTextures()) {
    const image = await sharp(texture.getImage()).removeAlpha().resize(size, size, { kernel }).webp({ quality: 90 }).toBuffer();
    texture.setImage(image).setMimeType('image/webp').setURI('');
  }
  doc.createExtension(ALL_EXTENSIONS.find(e => e.EXTENSION_NAME === 'EXT_texture_webp')).setRequired(true);
  // Les mains n'ont pas d'image à elles : sans ça, leurs coordonnées de texture seraient jugées inutiles.
  await doc.transform(dedup(), prune({ keepAttributes: true }), resample(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(join(OUT, `${name}.glb`), doc);
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
mkdirSync('public/lib', { recursive: true });
copyFileSync('node_modules/meshoptimizer/meshopt_decoder.cjs', 'public/lib/meshopt_decoder.js');

for (const c of CHARACTERS) {
  const doc = await io.read(findFile(join(source, c.pack), `${c.file}.glb`));
  const root = doc.getRoot();
  for (const clip of root.listAnimations()) {
    if (c.clips.includes(clip.getName())) continue;
    // Les échantillons survivent à leur animation : sans ça, leurs données resteraient dans le fichier.
    for (const sampler of clip.listSamplers()) sampler.dispose();
    clip.dispose();
  }
  const missing = c.clips.filter(name => !root.listAnimations().some(a => a.getName() === name));
  if (missing.length) throw new Error(`${c.out} : animations absentes ${missing}`);
  for (const node of root.listNodes()) {
    if (node.getMesh() && !/_Arm(Left|Right)$/.test(node.getName())) node.dispose();
    if (node.getName() === 'head') node.setScale([HEAD_SCALE, HEAD_SCALE, HEAD_SCALE]);
  }
  if (c.body) {
    const body = await io.read(c.body);
    retarget(doc, body, c.clips);
    await unmask(body);
    slimAnimations(body.getRoot());
    await save(body, c.out, 1024, 'lanczos3');
    continue;
  }
  await giveHands(doc, await io.read('art/duelist.glb'), c.hands);
  for (const texture of root.listTextures()) texture.dispose();
  slimAnimations(root);
  await save(doc, c.out);
}
for (const [name, pack] of PROPS) {
  let file;
  try { file = findFile(join(source, pack), `${name}.gltf.glb`); } catch { file = findFile(join(source, pack), `${name}.gltf`); }
  await save(await io.read(file), name);
}
if (!given) rmSync(source, { recursive: true, force: true });

const files = readdirSync(OUT).map(f => [f, statSync(join(OUT, f)).size]);
for (const [f, size] of files) console.log(`${(size / 1024).toFixed(0).padStart(6)} Ko  ${f}`);
console.log(`Total : ${(files.reduce((t, [, s]) => t + s, 0) / 1048576).toFixed(2)} Mo`);
