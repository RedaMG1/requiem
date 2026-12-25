// Habille le Veilleur avec le modèle d'Astra (`art/veilleur.glb`), dans `public/assets/boss.glb`.
// Le squelette et les gestes du jeu ne bougent pas : seul l'habit change. À rejouer après chaque nouvelle version du modèle :
//   node scripts/veilleur.mjs && npm test
//
// Quatre choses séparent le modèle livré du jeu :
//   1. Il est posé voûté, dans la garde du mannequin. Les gestes, eux, sont écrits pour un buste droit : on le rattache à un squelette droit.
//   2. Sa robe et sa cape suivent le bassin d'un bloc. On leur donne des anneaux, du bassin au sol, que le jeu balance (`src/scene/skirt.ts`).
//   3. Ses mains ne tiennent pas l'épée : la gauche reste ouverte, la droite a le pouce à l'envers. On leur donne des doigts (`scripts/veilleur-mains.mjs`).
//   4. Ses images pèsent 2,3 Mo.
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { EXTMeshoptCompression, EXTTextureWebP } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { reader } from './gestes/greffe.mjs';
import { hands } from './veilleur-mains.mjs';

const SOURCE = 'art/veilleur.glb';
const OUT = 'public/assets/boss.glb';

/** Zones de l'image d'Astra, en points sur 2 048 : elles disent à quelle pièce appartient un point du modèle. */
const PARTS = { robe: [0, 0, 792, 996], cape: [792, 0, 1488, 996], stole: [1488, 0, 1720, 1256], sash: [1198, 996, 1488, 1648], wax: [1270, 1748, 1342, 1848], sleeve: [1720, 0, 2048, 754] };
const IMAGE = 2048;

/** Place des os du tronc sur le modèle, debout et droit. Les écarts sont ceux du squelette : ils ne se choisissent pas, seul l'ensemble se déplace. */
const HIPS = new Vector3(0, 1.57, 0.1);
const TRUNK = { hips: HIPS, spine: HIPS.add(new Vector3(0, 0.192, 0)), chest: HIPS.add(new Vector3(0, 0.567, 0)), head: HIPS.add(new Vector3(0, 0.836, 0)) };
const HEAD_SCALE = 0.8;
/** Hauteur des anneaux, du premier sous l'attache jusqu'à l'ourlet. Le jeu lit ces hauteurs dans le fichier. */
const RINGS = { robe: [1.26, 0.94, 0.62, 0.3, 0], cape: [1.45, 1.08, 0.72, 0.36, 0] };
/** La cape quitte les épaules à cette hauteur. */
const CAPE_TOP = 2.02;

/** Ce qui repose sur les épaules : le modèle le donne aux bras, qui l'emporteraient dans le dos dès qu'ils se lèvent. Le torse en garde la plus grande part. */
const ON_SHOULDERS = ['cape', 'sash', 'wax'];
const SHRUG = 0.42;
const shrug = x => { const t = Math.min(1, Math.max(0, (Math.abs(x) - 0.24) / 0.36)); return SHRUG * t * t * (3 - 2 * t); };

/** Couronne : onze bougies, en arc de cercle derrière la tête. Les mêmes nombres que `crown()`, dans le script d'Astra. */
const WICKS = Array.from({ length: 11 }, (_, i) => {
  const j = i - 5, angle = j * 0.426;
  return new Vector3(0.008 + 0.488 * Math.sin(angle), 2.809 + 0.488 * Math.cos(angle) + 0.122 + 0.014 * Math.cos(j * 4) + 0.012, -0.266);
});
/** Le milieu du masque, entre les yeux. */
const FACE = new Vector3(0.009, 2.7, 0.4);

/** Zones d'étoffe, et leur gain : presque noires, elles se perdaient dans la nef. L'ivoire, la cire et l'acier gardent leur couleur. */
const CLOTHS = [[0, 0, 2048, 993], [1488, 993, 1720, 1256], [0, 996, 666, 2048], [1198, 996, 1488, 1648], [1778, 993, 2048, 1256]];
const BRIGHTER = 1.24;

/** Le bord de la cape touche, sur l'image, l'ivoire du masque : de loin, il en prenait un filet clair. On le lit un peu plus à l'intérieur, en points. */
const CAPE_INSET = [14, 30];
/** Demi-longueur du pli du coude, le long de la manche. */
const ELBOW = 0.2;

const at = (x, y, z) => Matrix.Translation(x, y, z);
/** Avance du centre de la robe, du bassin au sol. */
const ringZ = y => (HIPS.z * y) / HIPS.y;

function worldOf(node) {
  const own = Matrix.Compose(Vector3.FromArray(node.getScale()), Quaternion.FromArray(node.getRotation()), Vector3.FromArray(node.getTranslation()));
  const parent = node.getParentNode();
  return parent ? own.multiply(worldOf(parent)) : own;
}

/** Anneaux voisins d'un point, et leur part. `above` : ce qui porte le tissu au-dessus du premier anneau. */
function hang(chain, top, y, above) {
  const levels = [top, ...RINGS[chain]];
  if (y >= top) return above;
  const i = Math.min(levels.length - 2, levels.findIndex((level, k) => y >= (levels[k + 1] ?? -Infinity)));
  const low = Math.min(1, (levels[i] - y) / (levels[i] - levels[i + 1]));
  const upper = i === 0 ? above.map(([bone, w]) => [bone, w * (1 - low)]) : [[`${chain}.${i}`, 1 - low]];
  return [...upper, [`${chain}.${i + 1}`, low]];
}

/** Part de l'avant-bras dans un point de la manche : la moitié au pli du coude, puis de moins en moins de chaque côté. Sans ça, le coude plié fait un angle de boîte. */
function bend(p, { elbow, along }) {
  const t = Math.min(1, Math.max(0, Vector3.Dot(p.subtract(elbow), along) / (2 * ELBOW) + 0.5));
  return t * t * (3 - 2 * t);
}

/** Lit un maillage du modèle : ses points dans le repère du monde, et les os qui les portent. */
function read(node, joints, arms) {
  const prim = node.getMesh().listPrimitives()[0];
  const attribute = name => prim.getAttribute(name);
  const [P, N, T, UV, J, W, C] = ['POSITION', 'NORMAL', 'TANGENT', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0', 'COLOR_0'].map(attribute);
  // Un maillage lié au squelette est déjà dans le repère du monde ; une pièce rigide est dans celui de son os.
  const rigid = J ? null : node.getParentNode();
  const place = rigid ? worldOf(rigid) : Matrix.Identity();
  const points = Array.from({ length: P.getCount() }, (_, i) => {
    const uv = UV.getElement(i, []);
    const p = Vector3.TransformCoordinates(Vector3.FromArray(P.getElement(i, [])), place);
    const [x, y, z, hand] = T.getElement(i, []);
    let bones = rigid ? [[rigid.getName(), 1]] : J.getElement(i, []).map((j, k) => [joints[j], W.getElement(i, [])[k]]).filter(([, w]) => w > 0);
    const part = Object.keys(PARTS).find(name => {
      const [x0, y0, x1, y1] = PARTS[name];
      return uv[0] * IMAGE >= x0 && uv[0] * IMAGE <= x1 && uv[1] * IMAGE >= y0 && uv[1] * IMAGE <= y1;
    });
    // Le rouge est nul sur ce qui est cousu : les épaulières prennent la même étoffe que la cape, mais suivent les bras.
    const loose = C ? C.getElement(i, [])[0] : 0;
    const arm = bones.find(([bone]) => bone.startsWith('upperarm'));
    if (arm && ON_SHOULDERS.includes(part)) bones = [['chest', 1 - shrug(p.x)], [arm[0], shrug(p.x)]];
    if (part === 'sleeve' && bones.some(([bone]) => /^(upper|lower)arm/.test(bone)) && !bones.some(([bone]) => bone.startsWith('wrist'))) {
      const side = bones[0][0].slice(-2), low = bend(p, arms.get(side));
      bones = [[`upperarm${side}`, 1 - low], [`lowerarm${side}`, low]].filter(([, w]) => w > 0);
    }
    if (part === 'cape' && loose > 0) bones = hang('cape', CAPE_TOP, p.y, p.y < 1.94 ? [['chest', 1]] : bones);
    else if (part === 'robe' || part === 'stole') bones = hang('robe', HIPS.y, p.y, bones);
    if (part === 'cape') for (const k of [0, 1]) uv[k] = Math.min(PARTS.cape[k + 2] - CAPE_INSET[k], Math.max(PARTS.cape[k] + CAPE_INSET[k], uv[k] * IMAGE)) / IMAGE;
    return {
      p, uv, bones,
      n: Vector3.TransformNormal(Vector3.FromArray(N.getElement(i, [])), place).normalize(),
      t: [...Vector3.TransformNormal(new Vector3(x, y, z), place).normalize().asArray(), hand],
    };
  });
  return { points, indices: [...prim.getIndices().getArray()] };
}

const join = (a, b) => ({ points: [...a.points, ...b.points], indices: [...a.indices, ...b.indices.map(i => i + a.points.length)] });

export async function dress(io, doc) {
  const model = await io.readBinary(new Uint8Array(readFileSync(SOURCE)));
  const root = doc.getRoot();
  const named = new Map(root.listNodes().map(n => [n.getName(), n]));
  // Une version précédente de l'habit s'en va d'abord.
  for (const [name, node] of named) if (/^(Veilleur|Ombre|Lame|Mains|arms|(robe|cape)\.\d|finger\d-\d\.[lr])$/.test(name)) {
    node.getSkin()?.dispose();
    node.getMesh()?.dispose();
    node.dispose();
  }
  await doc.transform(prune({ keepAttributes: true, keepLeaves: true }));

  const buffer = root.listBuffers()[0];
  const from = new Map(model.getRoot().listNodes().map(n => [n.getName(), n]));
  const joints = model.getRoot().listSkins()[0].listJoints().map(n => n.getName());
  const arms = new Map(['.l', '.r'].map(side => {
    const [shoulder, elbow, wrist] = ['upperarm', 'lowerarm', 'wrist'].map(bone => worldOf(from.get(bone + side)).getTranslation());
    return [side, { elbow, along: elbow.subtract(shoulder).normalize().add(wrist.subtract(elbow).normalize()).normalize() }];
  }));
  const dressed = join(read(from.get('Veilleur'), joints, arms), read(from.get('Couronne'), joints, arms));
  const shade = read(from.get('Ombre'), joints, arms);

  const bound = new Map(['upperarm', 'lowerarm', 'wrist', 'hand'].flatMap(bone => ['l', 'r'].map(side => `${bone}.${side}`)).map(name => [name, worldOf(from.get(name))]));
  for (const [name, p] of Object.entries(TRUNK)) bound.set(name, Matrix.Scaling(...Array(3).fill(name === 'head' ? HEAD_SCALE : 1)).multiply(at(p.x, p.y, p.z)));
  const rig = named.get('Rig');
  for (const [chain, levels] of Object.entries(RINGS)) for (const [i, y] of levels.entries()) {
    const name = `${chain}.${i + 1}`;
    bound.set(name, at(0, y, ringZ(y)));
    const ring = doc.createNode(name).setTranslation([0, y, ringZ(y)]);
    rig.addChild(ring);
    named.set(name, ring);
  }

  const { bones: phalanges, ...body } = hands(dressed, bound);
  for (const { name, parent, local } of phalanges) {
    const scale = new Vector3(), turn = new Quaternion(), move = new Vector3();
    local.decompose(scale, turn, move);
    const node = doc.createNode(name).setTranslation(move.asArray()).setRotation(turn.asArray());
    named.get(parent).addChild(node);
    named.set(name, node);
    bound.set(name, local.multiply(bound.get(parent)));
  }

  // Les veilleurs errants se battent sous une autre cape : ils ne gardent de lui que les avant-bras et les mains.
  // La manche s'arrête sous le pli du coude : plus haut, elle percerait leur cape.
  const mine = body.points.map(({ bones }) => !bones.some(([bone, w]) => w > 0.04 && !/^(lowerarm|wrist|hand|finger)/.test(bone))), bare = { points: [], indices: [] }, kept = new Map();
  for (let t = 0; t < body.indices.length; t += 3) {
    const tri = body.indices.slice(t, t + 3);
    if (!tri.every(i => mine[i])) continue;
    for (const i of tri) {
      if (!kept.has(i)) { kept.set(i, bare.points.length); bare.points.push(body.points[i]); }
      bare.indices.push(kept.get(i));
    }
  }

  // Ces maillages partagent un squelette et une même échelle d'entiers : ses os ne se calculent qu'une fois.
  const all = [...body.points, ...shade.points].map(({ p }) => p);
  const low = [0, 1, 2].map(k => Math.min(...all.map(p => p.asArray()[k]))), high = [0, 1, 2].map(k => Math.max(...all.map(p => p.asArray()[k])));
  const middle = low.map((x, k) => (x + high[k]) / 2), half = Math.max(...high.map((x, k) => (x - low[k]) / 2));
  const shrink = Matrix.Scaling(half, half, half).multiply(at(...middle));
  const used = [...bound.keys()].filter(name => [body, shade].some(({ points }) => points.some(({ bones }) => bones.some(([bone]) => bone === name))));
  const strangers = new Set([body, shade].flatMap(({ points }) => points.flatMap(({ bones }) => bones.map(([bone]) => bone))).filter(bone => !used.includes(bone)));
  if (strangers.size) throw new Error(`os sans attache : ${[...strangers]}`);

  const accessor = (type, array, normalized = false) => doc.createAccessor().setType(type).setArray(array).setNormalized(normalized).setBuffer(buffer);
  const skin = doc.createSkin('Veilleur').setSkeleton(rig);
  for (const name of used) skin.addJoint(named.get(name));
  skin.setInverseBindMatrices(accessor('MAT4', Float32Array.from(used.flatMap(name => [...shrink.multiply(Matrix.Invert(bound.get(name))).asArray()]))));

  const lift = async bytes => {
    const { data, info } = await sharp(bytes).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    for (const [x0, y0, x1, y1] of CLOTHS) for (let y = y0; y < y1; y++) for (let i = (y * IMAGE + x0) * 3; i < (y * IMAGE + x1) * 3; i++) data[i] = Math.min(255, data[i] * BRIGHTER);
    return sharp(data, { raw: info }).png({ compressionLevel: 1 }).toBuffer();
  };
  const picture = name => Buffer.from(model.getRoot().listTextures().find(t => t.getName() === name).getImage());
  const image = async (name, size, quality, bytes = picture(name)) => doc.createTexture(name).setMimeType('image/webp')
    .setImage(new Uint8Array(await sharp(bytes).removeAlpha().resize(size, size, { kernel: 'lanczos3' }).webp({ quality, smartSubsample: true }).toBuffer()));
  const surface = await image('ORM', 1024, 82);
  const material = doc.createMaterial('Veilleur').setDoubleSided(true)
    .setBaseColorTexture(await image('Couleur', 2048, 84, await lift(picture('Couleur')))).setNormalTexture(await image('Relief', 1024, 88)).setNormalScale(0.88)
    .setMetallicRoughnessTexture(surface).setOcclusionTexture(surface)
    .setEmissiveTexture(await image('Fissures', 512, 80)).setEmissiveFactor([0, 0, 0]);
  doc.createExtension(EXTTextureWebP).setRequired(true);

  const short = x => Math.round(Math.min(1, Math.max(-1, x)) * 32767), byte = x => Math.round(Math.min(1, Math.max(-1, x)) * 127);
  const build = (name, { points, indices }, origin, size, skinned) => {
    const [order, unique] = MeshoptEncoder.reorderMesh(Uint32Array.from(indices), true, true);
    const sorted = [];
    order.forEach((next, old) => { if (next < unique) sorted[next] = points[old]; });
    const prim = doc.createPrimitive().setMaterial(material)
      .setIndices(accessor('SCALAR', Uint16Array.from(indices.map(i => order[i]))))
      .setAttribute('POSITION', accessor('VEC3', Int16Array.from(sorted.flatMap(({ p }) => p.asArray().map((x, k) => short((x - origin[k]) / size)))), true))
      .setAttribute('NORMAL', accessor('VEC3', Int16Array.from(sorted.flatMap(({ n }) => n.asArray().map(short))), true))
      .setAttribute('TANGENT', accessor('VEC4', Int8Array.from(sorted.flatMap(({ t }) => t.map(byte))), true))
      .setAttribute('TEXCOORD_0', accessor('VEC2', Uint16Array.from(sorted.flatMap(({ uv }) => uv.map(x => Math.round(x * 65535)))), true));
    if (skinned) {
      const held = sorted.map(({ bones }) => {
        const four = [...bones].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = four.reduce((s, [, w]) => s + w, 0);
        const parts = four.map(([, w]) => Math.round((w / sum) * 255));
        // Les arrondis reviennent au plus lourd : la somme reste exacte.
        parts[0] += 255 - parts.reduce((s, w) => s + w, 0);
        return [...Array(4).keys()].map(k => [four[k] ? used.indexOf(four[k][0]) : 0, parts[k] ?? 0]);
      });
      prim.setAttribute('JOINTS_0', accessor('VEC4', Uint8Array.from(held.flatMap(h => h.map(([j]) => j)))));
      prim.setAttribute('WEIGHTS_0', accessor('VEC4', Uint8Array.from(held.flatMap(h => h.map(([, w]) => w))), true));
    }
    return doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim));
  };
  for (const [name, shape] of [['Veilleur', body], ['Ombre', shade], ['Mains', bare]]) rig.addChild(build(name, shape, middle, half, true).setSkin(skin));

  // L'épée reste une pièce à part, tenue par la main : le jeu la chauffe, et suit son tranchant.
  const sword = read(from.get('Lame'), joints, arms), toHand = Matrix.Invert(worldOf(from.get('handslot.r')));
  for (const point of sword.points) {
    point.p = Vector3.TransformCoordinates(point.p, toHand);
    point.n = Vector3.TransformNormal(point.n, toHand).normalize();
    point.t = [...Vector3.TransformNormal(new Vector3(...point.t.slice(0, 3)), toHand).normalize().asArray(), point.t[3]];
  }
  const length = Math.max(...sword.points.map(({ p }) => Math.abs(p.y)));
  named.get('handslot.r').addChild(build('Lame', sword, [0, 0, 0], length, false).setScale([length, length, length]));

  const onHead = p => p.subtract(TRUNK.head).scale(1 / HEAD_SCALE).asArray().map(x => Number(x.toFixed(4)));
  named.get('head').setExtras({ flames: WICKS.map(onHead), face: onHead(FACE) });
  await doc.transform(prune({ keepAttributes: true, keepLeaves: true }));
  return { triangles: [body, sword, shade, bare].map(({ indices }) => indices.length / 3), bones: used.length };
}

if (process.argv[1]?.endsWith('veilleur.mjs')) {
  const io = await reader();
  const doc = await io.readBinary(new Uint8Array(readFileSync(OUT)));
  const before = statSync(OUT).size;
  const { triangles, bones } = await dress(io, doc);
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  writeFileSync(OUT, await io.writeBinary(doc));
  console.log(`Veilleur : ${triangles[0]} triangles, sa lame ${triangles[1]}, son ombre ${triangles[2]}, ses mains seules ${triangles[3]}, ${bones} os, ${(before / 1024).toFixed(0)} → ${(statSync(OUT).size / 1024).toFixed(0)} Ko`);
  for (const t of doc.getRoot().listTextures()) console.log(`  ${t.getName()} : ${(t.getImage().length / 1024).toFixed(0)} Ko`);
}
