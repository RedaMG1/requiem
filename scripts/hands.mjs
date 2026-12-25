// Donne aux autres personnages les gants de la Duelliste : de vrais doigts, sur le même squelette.
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import sharp from 'sharp';

/** Points de texture par mètre : le grain du cuir et de l'acier a partout la même taille. */
const DENSITY = 1.35;
/** Demi-largeur de la paume, en mètres. */
const PALM = 0.066;

const matrixOf = node => Matrix.FromArray(node.getWorldMatrix());
const jointsOf = skin => new Map(skin.listJoints().map(node => [node.getName(), node]));

async function pixels(texture) {
  const { data, info } = await sharp(texture.getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return (u, v) => {
    const x = Math.min(info.width - 1, Math.max(0, Math.floor((u - Math.floor(u)) * info.width)));
    const y = Math.min(info.height - 1, Math.max(0, Math.floor((v - Math.floor(v)) * info.height)));
    return data.subarray((y * info.width + x) * 3, (y * info.width + x) * 3 + 3);
  };
}

/** Morceau du modèle d'origine tenu par un os, dans le repère de cet os. */
function pieceOf({ prim, skin, metal }, bone) {
  const joints = skin.listJoints().map(node => node.getName());
  const [position, normal, uv, joint, weight] = ['POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'].map(name => prim.getAttribute(name));
  const inverse = Matrix.FromArray(skin.getInverseBindMatrices().getElement(joints.indexOf(bone), []));
  const holder = i => {
    const weights = weight.getElement(i, []);
    return joints[joint.getElement(i, [])[weights.indexOf(Math.max(...weights))]];
  };
  const kept = new Map();
  const triangles = [];
  const all = prim.getIndices().getArray();
  for (let t = 0; t < all.length; t += 3) {
    const corners = [all[t], all[t + 1], all[t + 2]];
    if (corners.some(i => holder(i) !== bone)) continue;
    for (const i of corners) {
      if (!kept.has(i)) {
        kept.set(i, {
          index: kept.size,
          position: Vector3.TransformCoordinates(Vector3.FromArray(position.getElement(i, [])), inverse),
          normal: Vector3.TransformNormal(Vector3.FromArray(normal.getElement(i, [])), inverse).normalize(),
          trim: metal(...uv.getElement(i, []))[2] > 128,
        });
      }
      triangles.push(kept.get(i).index);
    }
  }
  return { vertices: [...kept.values()], triangles };
}

/** L'ancien bras arrivait dans l'axe du manche : on rentre dans la paume le tube qui y menait. */
function tuckCuff({ vertices, triangles }, wrist) {
  const toward = wrist.normalizeToNew();
  for (const { position } of vertices) {
    const out = Vector3.Dot(position, toward) - PALM;
    if (out > 0) position.subtractInPlace(toward.scale(out * 0.9));
  }
  return { vertices, triangles };
}

/** Boule souple dans le poignet : sans elle, on verrait un vide quand la main se plie. */
function ball(radius, around = 10, rings = 6) {
  const vertices = [], triangles = [];
  for (let r = 0; r <= rings; r++) {
    for (let s = 0; s <= around; s++) {
      const [a, b] = [(r / rings) * Math.PI, (s / around) * Math.PI * 2];
      const normal = new Vector3(Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b));
      vertices.push({ position: normal.scale(radius), normal, trim: false });
      if (r === rings || s === around) continue;
      const i = r * (around + 1) + s, j = i + around + 1;
      triangles.push(i, i + 1, j, i + 1, j + 1, j);
    }
  }
  return { vertices, triangles };
}

/**
 * Remplace le corps de `doc` par des avant-bras et des mains.
 * `grip` : le poing fermé sur l'arme. `open` : la main ouverte. `size` : épaisseur de la main. `length` : longueur de l'avant-bras.
 */
export async function giveHands(doc, donor, { size, length, right, left, plain, trim }) {
  const root = doc.getRoot();
  const buffer = root.listBuffers()[0];
  const mesh = donor.getRoot().listMeshes().find(m => m.getName() === 'Duelliste');
  const prim = mesh.listPrimitives()[0];
  const skin = donor.getRoot().listSkins()[0];
  const from = { prim, skin, metal: await pixels(prim.getMaterial().getMetallicRoughnessTexture()) };
  const old = jointsOf(skin);

  const [armNode, extra] = root.listNodes().filter(node => node.getMesh());
  extra?.dispose();
  const wearer = armNode.getSkin();
  const bones = wearer.listJoints();
  const mine = jointsOf(wearer);
  const slot = (map, side) => matrixOf(map.get(`handslot.${side}`)).multiply(Matrix.Invert(matrixOf(map.get(`hand.${side}`))));

  const out = { position: [], normal: [], uv: [], color: [], joint: [], weight: [], index: [] };
  const put = ({ vertices, triangles }, bone, place, mirrored = false, color = plain) => {
    const world = place.multiply(matrixOf(mine.get(bone)));
    const holder = mirrored ? bone.replace(/r$/, 'l') : bone;
    const first = out.position.length / 3;
    for (const v of vertices) {
      const p = Vector3.TransformCoordinates(v.position, world), n = Vector3.TransformNormal(v.normal, world).normalize();
      if (mirrored) [p.x, n.x] = [-p.x, -n.x];
      out.position.push(p.x, p.y, p.z);
      out.normal.push(n.x, n.y, n.z);
      // Vu de face, de côté ou de dessus, selon où regarde la surface.
      const [a, b] = Math.abs(n.x) > Math.max(Math.abs(n.y), Math.abs(n.z)) ? [p.z, p.y] : Math.abs(n.y) > Math.abs(n.z) ? [p.x, p.z] : [p.x, p.y];
      out.uv.push(a * DENSITY, b * DENSITY);
      out.color.push(...(v.trim ? trim : color), 1);
      out.joint.push(bones.indexOf(mine.get(holder)), 0, 0, 0);
      out.weight.push(1, 0, 0, 0);
    }
    for (let t = 0; t < triangles.length; t += 3) {
      const [a, b, c] = [triangles[t], triangles[t + 1], triangles[t + 2]].map(i => first + i);
      out.index.push(...(mirrored ? [a, c, b] : [a, b, c]));
    }
  };
  const wide = Matrix.Scaling(size, length, size);
  const hand = (side, pose, mirrored) => {
    const piece = pieceOf(from, pose === 'grip' ? 'hand.r' : 'hand.l');
    if (pose !== 'grip') return put(piece, 'hand.l', Matrix.Scaling(size, size, size));
    // Le poing tourne autour du manche jusqu'à ce que son poignet rejoigne l'avant-bras, sans que la prise bouge.
    const held = slot(mine, 'r');
    const center = held.getTranslation(), axis = Vector3.TransformNormal(Vector3.Up(), held).normalize();
    const wrist = map => matrixOf(map.get('wrist.r')).multiply(Matrix.Invert(matrixOf(map.get('hand.r')))).getTranslation().subtract(center);
    const [a, b] = [wrist(old), wrist(mine)].map(v => v.subtract(axis.scale(Vector3.Dot(v, axis))));
    const angle = Math.atan2(Vector3.Dot(Vector3.Cross(a, b), axis), Vector3.Dot(a, b));
    const place = Matrix.Translation(-center.x, -center.y, -center.z).multiply(Matrix.RotationAxis(axis, angle)).multiply(Matrix.Scaling(size, size, size)).multiply(Matrix.Translation(center.x, center.y, center.z));
    put(tuckCuff(piece, wrist(old).add(center)), 'hand.r', place, mirrored);
  };
  put(pieceOf(from, 'lowerarm.r'), 'lowerarm.r', wide);
  put(pieceOf(from, 'lowerarm.l'), 'lowerarm.l', wide);
  for (const side of ['r', 'l']) put(ball(0.062 * size), `wrist.${side}`, Matrix.Scaling(1, 1.35, 1).multiply(Matrix.Translation(0, 0.035, 0)), false, plain.map(value => value * 0.35));
  hand('r', right, false);
  hand('l', left, true);

  const accessor = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const [target] = armNode.getMesh().listPrimitives();
  for (const name of target.listSemantics()) target.setAttribute(name, null);
  target.setAttribute('POSITION', accessor('VEC3', new Float32Array(out.position))).setAttribute('NORMAL', accessor('VEC3', new Float32Array(out.normal)))
    .setAttribute('TEXCOORD_0', accessor('VEC2', new Float32Array(out.uv))).setAttribute('COLOR_0', accessor('VEC4', new Float32Array(out.color)))
    .setAttribute('JOINTS_0', accessor('VEC4', new Uint8Array(out.joint))).setAttribute('WEIGHTS_0', accessor('VEC4', new Float32Array(out.weight)))
    .setIndices(accessor('SCALAR', new Uint16Array(out.index)));
  armNode.setName('arms');
}
