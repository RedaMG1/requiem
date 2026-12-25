// Donne leurs gestes aux trois humains, puis les compresse dans public/assets.
// Usage : node scripts/humains/pack.mjs <dossier des .glb bruts> <Rogue_Hooded.glb> [brother sister mother]
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, resample } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { Matrix, Quaternion } from '@babylonjs/core/Maths/math.vector.js';
import { retarget } from '../retarget.mjs';
import { slimAnimations } from '../slim.mjs';

const OUT = 'public/assets';
const SWORD = ['Garde', 'Taille', 'Estocade', 'Danse', 'Contre', 'Parade', 'Esquive'];
/** Gestes empruntés au pack de Kay Lousberg. Le frère garde tous ceux de la Duelliste : il peut prendre sa place. */
const CLIPS = {
  brother: ['Idle', 'Walking_A', 'Running_A', 'Sit_Chair_Idle', 'Sit_Chair_Down', 'Sit_Chair_StandUp', 'Interact', 'PickUp', 'Use_Item', 'Hit_A', 'Hit_B', 'Death_A',
    'Lie_Idle', 'Lie_StandUp', 'Jump_Full_Short', 'Dodge_Backward', 'Block', 'Blocking'],
  sister: ['Idle', 'Walking_A', 'Running_A', 'Sit_Chair_Idle', 'Lie_Idle', 'Cheer', 'Interact', 'Hit_A', 'Jump_Idle', '1H_Melee_Attack_Chop', '1H_Melee_Attack_Slice_Diagonal',
    '1H_Melee_Attack_Slice_Horizontal', '1H_Melee_Attack_Stab', '2H_Melee_Attack_Spin', 'Dodge_Backward'],
  mother: ['Idle', 'Walking_A', 'Sit_Chair_Idle', 'Sit_Chair_StandUp', 'Interact', 'Use_Item', 'Hit_A', 'Block'],
};
/** Part de l'écart d'origine gardée par les bras et les jambes. `clear` : la place à laisser aux jupes. */
const SLIM = { brother: { arm: 0.12, leg: 0.45, clear: 0.13 }, sister: { arm: 0.12, leg: 0.5, clear: 0.24 }, mother: { arm: 0.12, leg: 0.4, clear: 0.2 } };
/** Les pas d'une figurine lèvent le genou très haut. */
const CALM = { Walking_A: 0.52, Running_A: 0.8 };
/** La figurine se tient genoux pliés, même au repos : part du redressement. */
const STAND = { Idle: 0.8, Interact: 0.6, Use_Item: 0.7, Cheer: 0.5, Block: 0.4, Blocking: 0.4, Walking_A: 0.25 };
/** Qualité de chaque image : une pente mal compressée se voit tout de suite en lumière rasante. */
const QUALITY = { color: 88, normal: 88, orm: 80 };

const [raw, pack, ...only] = process.argv.slice(2);
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.WARN)).registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

/** Épaisseur de ce corps autour de chaque os : ses chevilles et ses orteils, tels qu'ils sont debout. */
function fleshOf(root) {
  const node = name => root.listNodes().find(n => n.getName() === name);
  const height = name => node(name).getWorldTranslation()[1];
  // Les gestes posent le corps bras en croix : on mesure donc là, talons au sol compris.
  const size = height('head') / 2.4;
  const sides = (name, thick) => ({ [`${name}.l`]: thick, [`${name}.r`]: thick });
  const skin = root.listSkins()[0];
  const bind = name => {
    const m = skin.getInverseBindMatrices().getElement(skin.listJoints().indexOf(node(name)), []);
    // Hauteur de l'os dans la pose modelée : l'inverse d'une rotation est sa transposée.
    return -(m[4] * m[12] + m[5] * m[13] + m[6] * m[14]);
  };
  const long = name => Math.hypot(...node(name).getTranslation());
  return {
    flesh: { ...sides('foot', bind('foot.l')), ...sides('toes', bind('toes.l')), ...sides('lowerleg', 0.10 * size), hips: 0.17 * size, chest: 0.19 * size, head: 0.17 * size, ...sides('lowerarm', 0.07 * size), ...sides('hand', 0.05 * size) },
    // Le pied de la figurine plonge vers ses orteils. À plat chez elle, il doit l'être ici aussi.
    sole: Object.fromEntries(['l', 'r'].map(s => {
      const foot = node(`foot.${s}`);
      const modelled = Quaternion.FromRotationMatrix(Matrix.FromArray(skin.getInverseBindMatrices().getElement(skin.listJoints().indexOf(foot), [])).getRotationMatrix());
      return [s, Quaternion.Inverse(Quaternion.FromArray(foot.getWorldRotation())).multiply(Quaternion.Inverse(modelled)).normalize()];
    })),
    laid: (long('lowerleg.l') + long('foot.l')) * 0.96,
  };
}

for (const name of only.length ? only : Object.keys(CLIPS)) {
  const doc = await io.read(join(raw, `${name}.glb`));
  doc.setLogger(new Logger(Logger.Verbosity.WARN));
  const root = doc.getRoot();
  const fit = fleshOf(root);
  retarget(await io.read(pack), doc, CLIPS[name], { ...fit, slim: SLIM[name], calm: CALM, stand: STAND });
  if (name === 'brother') retarget(await io.read('art/duelist.glb'), doc, SWORD, { ...fit, sole: null });
  slimAnimations(root);
  for (const texture of root.listTextures()) {
    const kind = texture.getName().split('_').at(-1);
    const image = await sharp(texture.getImage()).webp({ quality: QUALITY[kind], alphaQuality: 90, smartSubsample: true, effort: 6 }).toBuffer();
    texture.setImage(image).setMimeType('image/webp').setURI('');
  }
  doc.createExtension(ALL_EXTENSIONS.find(e => e.EXTENSION_NAME === 'EXT_texture_webp')).setRequired(true);
  await doc.transform(dedup(), prune({ keepAttributes: true, keepLeaves: true }), resample(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizationVolume: 'scene' }));
  const out = join(OUT, `${name}.glb`);
  await io.write(out, doc);
  const triangles = Object.fromEntries(root.listMeshes().map(m => [m.getName(), m.listPrimitives().reduce((t, p) => t + p.getIndices().getCount() / 3, 0)]));
  console.log(`${(statSync(out).size / 1024).toFixed(0).padStart(6)} Ko  ${name}`, triangles, `images ${(root.listTextures().reduce((t, x) => t + x.getImage().length, 0) / 1024).toFixed(0)} Ko`, `squelettes ${root.listSkins().length}`);
}
