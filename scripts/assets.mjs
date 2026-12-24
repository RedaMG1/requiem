// Prépare public/assets à partir des packs KayKit (CC0, GitHub).
// Usage : node scripts/assets.mjs [dossier contenant déjà adv/ skel/ dun/]
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, joinPrimitives, meshopt, prune, resample } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { retarget } from './retarget.mjs';

const GITHUB = 'https://github.com/KayKit-Game-Assets';
const PACKS = {
  adv: 'KayKit-Character-Pack-Adventures-1.0',
  skel: 'KayKit-Character-Pack-Skeletons-1.0',
  dun: 'KayKit-Dungeon-Remastered-1.0',
};
const OUT = 'public/assets';

const COMMON = ['Block_Hit', 'Dodge_Backward', 'Jump_Full_Short', 'Hit_A', 'Death_A', 'Lie_StandUp', 'Use_Item'];
/** On garde le squelette, les gestes et les bras : tout le reste du corps est caché par les costumes. */
const CHARACTERS = [
  {
    out: 'duelist', pack: 'adv', file: 'Rogue_Hooded',
    // Corps, habits, rapière et attaques d'Astra. Elle n'emprunte au pack que ces gestes-là.
    body: 'art/duelist.glb',
    clips: ['Hit_A', 'Death_A', 'Lie_StandUp', 'Use_Item', 'Jump_Full_Short', 'Idle', 'Walking_A', 'Running_A'],
  },
  {
    out: 'colossus', pack: 'adv', file: 'Barbarian',
    clips: ['2H_Melee_Idle', '2H_Melee_Attack_Slice', '2H_Melee_Attack_Chop', '2H_Melee_Attack_Spinning', 'Blocking', 'Block_Attack', 'Running_A', 'Running_B', ...COMMON],
  },
  { out: 'mage', pack: 'adv', file: 'Mage', clips: ['Idle', 'Spellcast_Shoot', 'Spellcast_Long', 'Spellcast_Raise', 'Running_A', ...COMMON] },
  {
    out: 'boss', pack: 'skel', file: 'Skeleton_Warrior',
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

/** Réunit les deux bras en un seul maillage. À faire avant la compression, qui donne à chaque maillage son propre squelette. */
function joinArms(root) {
  const [left, right] = root.listNodes().filter(node => node.getMesh());
  const [arm, other] = [left, right].map(node => node.getMesh().listPrimitives()[0]);
  left.getMesh().removePrimitive(arm).addPrimitive(joinPrimitives([arm, other.setMaterial(arm.getMaterial())]));
  left.setName('arms');
  right.dispose();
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
  await doc.transform(dedup(), prune(), resample(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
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
    slimAnimations(body.getRoot());
    await save(body, c.out, 1024, 'lanczos3');
    continue;
  }
  joinArms(root);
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
