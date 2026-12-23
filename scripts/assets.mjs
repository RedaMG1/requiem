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

const GITHUB = 'https://github.com/KayKit-Game-Assets';
const PACKS = {
  adv: 'KayKit-Character-Pack-Adventures-1.0',
  skel: 'KayKit-Character-Pack-Skeletons-1.0',
  dun: 'KayKit-Dungeon-Remastered-1.0',
};
const OUT = 'public/assets';

const COMMON = ['Block_Hit', 'Dodge_Backward', 'Jump_Full_Short', 'Hit_A', 'Death_A', 'Lie_StandUp', 'Use_Item', 'Cheer'];
const CHARACTERS = [
  {
    out: 'duelist', pack: 'adv', file: 'Rogue_Hooded', head: 0.8,
    clips: ['Idle', '1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Stab', '1H_Melee_Attack_Chop', ...COMMON],
    // Le vert du pack devient un rouge sombre.
    recolor: [{ from: [80, 175], hue: 354, saturation: 0.85, value: 0.62 }],
  },
  {
    out: 'colossus', pack: 'adv', file: 'Barbarian', head: 0.8, drop: ['Barbarian_Hat'],
    clips: ['2H_Melee_Idle', '2H_Melee_Attack_Slice', '2H_Melee_Attack_Chop', '2H_Melee_Attack_Spin', 'Blocking', ...COMMON],
    recolor: [{ from: [180, 260], hue: 28, saturation: 0.45, value: 0.45 }],
  },
  {
    out: 'mage', pack: 'adv', file: 'Mage', head: 0.8,
    clips: ['Idle', 'Spellcast_Shoot', 'Spellcast_Long', 'Spellcast_Raise', ...COMMON],
    recolor: [{ from: [220, 300], hue: 218, saturation: 0.35, value: 0.55 }],
  },
  {
    out: 'boss', pack: 'skel', file: 'Skeleton_Warrior', head: 0.9,
    drop: ['Skeleton_Warrior_Helmet', 'Skeleton_Warrior_Eyes'],
    clips: ['Idle_Combat', '2H_Melee_Idle', '2H_Melee_Attack_Slice', '1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Slice_Horizontal',
      '2H_Melee_Attack_Chop', '1H_Melee_Attack_Jump_Chop', 'Taunt_Longer', 'Death_C_Skeletons', 'Hit_A', 'Walking_D_Skeletons'],
    recolor: [],
  },
];
const PROPS = [
  ['sword_1handed', 'adv'], ['sword_2handed', 'adv'], ['axe_2handed', 'adv'], ['staff', 'adv'],
  ['floor_tile_large', 'dun'], ['floor_tile_large_rocks', 'dun'],
];

function rgbToHsv(r, g, b) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, max ? d / max : 0, max];
}
function hsvToRgb(h, s, v) {
  const f = n => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return [f(5), f(3), f(1)];
}

/** Change la teinte des couleurs vives d'une plage, sans toucher à la peau ni au cuir. */
async function recolorTexture(image, rules) {
  const { data, info } = await sharp(image).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 3) {
    const [h, s, v] = rgbToHsv(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255);
    const rule = s > 0.12 && rules.find(r => h >= r.from[0] && h <= r.from[1]);
    if (!rule) continue;
    const [r, g, b] = hsvToRgb(rule.hue, Math.min(1, rule.saturation * (0.6 + s * 0.6)), v * rule.value);
    data[i] = r * 255; data[i + 1] = g * 255; data[i + 2] = b * 255;
  }
  return sharp(data, { raw: info }).resize(512, 512, { kernel: 'nearest' }).webp({ quality: 90 }).toBuffer();
}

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

async function save(doc, name, rules = []) {
  doc.setLogger(new Logger(Logger.Verbosity.WARN));
  for (const texture of doc.getRoot().listTextures()) {
    texture.setImage(await recolorTexture(texture.getImage(), rules)).setMimeType('image/webp').setURI('');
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
    const parent = node.getParentNode()?.getName() ?? '';
    if (parent.startsWith('handslot') || c.drop?.includes(node.getName())) node.dispose();
    if (node.getName() === 'head') node.setScale([c.head, c.head, c.head]);
  }
  slimAnimations(root);
  await save(doc, c.out, c.recolor);
}
for (const [name, pack] of PROPS) {
  let file;
  try { file = findFile(join(source, pack), `${name}.gltf.glb`); } catch { file = findFile(join(source, pack), `${name}.gltf`); }
  // La pierre verte du bâton devient une braise.
  await save(await io.read(file), name, [{ from: [38, 200], hue: 22, saturation: 1, value: 1 }]);
}
if (!given) rmSync(source, { recursive: true, force: true });

const files = readdirSync(OUT).map(f => [f, statSync(join(OUT, f)).size]);
for (const [f, size] of files) console.log(`${(size / 1024).toFixed(0).padStart(6)} Ko  ${f}`);
console.log(`Total : ${(files.reduce((t, [, s]) => t + s, 0) / 1048576).toFixed(2)} Mo`);
