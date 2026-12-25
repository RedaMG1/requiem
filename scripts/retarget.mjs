// Prête à un nouveau corps les gestes d'un ancien : même squelette, autres proportions.
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';

const RATE = 30;
/** Épaisseur du corps autour de chaque os, en mètres : c'est ce qui touche le sol. */
const FLESH = {
  'foot.l': 0.15, 'foot.r': 0.15, 'toes.l': 0.05, 'toes.r': 0.05, 'lowerleg.l': 0.09, 'lowerleg.r': 0.09,
  hips: 0.17, chest: 0.19, head: 0.16, 'lowerarm.l': 0.07, 'lowerarm.r': 0.07, 'hand.l': 0.05, 'hand.r': 0.05,
};
/** Couché, seul le tronc porte le corps : les jambes se déplient et se posent. */
const TRUNK = new Set(['hips', 'chest', 'head']);
/** Écart entre la hanche et la cheville d'une jambe étendue au sol. */
const LAID = 1.14;
const HELPER = /IK|control|handslot|^root$/;

const named = (root, name) => root.listNodes().find(n => n.getName() === name);

const UP = Vector3.Up();
const between = (from, to) => {
  const [a, b] = [from.normalizeToNew(), to.normalizeToNew()];
  const axis = Vector3.Cross(a, b);
  const angle = Math.atan2(axis.length(), Vector3.Dot(a, b));
  return angle < 1e-6 ? Quaternion.Identity() : Quaternion.RotationAxis(axis.normalize(), angle);
};
const turned = (v, q) => v.applyRotationQuaternionToRef(q, new Vector3());

/** Place et orientation d'un os, le bassin étant à `hips`. */
function where(node, pose, hips) {
  const position = new Vector3();
  let rotation = Quaternion.Identity();
  for (let n = node; n; n = n.getParentNode()) {
    const q = pose.get(n) ?? Quaternion.FromArray(n.getRotation());
    position.multiplyInPlace(Vector3.FromArray(n.getScale()));
    position.applyRotationQuaternionInPlace(q);
    position.addInPlace(n.getName() === 'hips' ? hips : Vector3.FromArray(n.getTranslation()));
    rotation = q.multiply(rotation);
  }
  return { position, rotation };
}

/** Plie la jambe pour amener la cheville à `goal`, le genou vers le haut. */
function reachWith([thigh, shin, foot], goal, pose, hips) {
  const hip = where(thigh, pose, hips), knee = where(shin, pose, hips), ankle = where(foot, pose, hips);
  const a = Vector3.Distance(hip.position, knee.position), b = Vector3.Distance(knee.position, ankle.position);
  const line = goal.subtract(hip.position);
  const span = Math.min(line.length(), (a + b) * 0.995);
  const along = line.normalizeToNew();
  const lift = UP.subtract(along.scale(Vector3.Dot(UP, along))).normalize();
  const near = (a * a - b * b + span * span) / (2 * span);
  const bend = hip.position.add(along.scale(near)).add(lift.scale(Math.sqrt(Math.max(0, a * a - near * near))));
  const end = hip.position.add(along.scale(span));
  const parent = where(thigh.getParentNode(), pose, hips).rotation;
  const thighTurn = between(knee.position.subtract(hip.position), bend.subtract(hip.position)).multiply(hip.rotation);
  pose.set(thigh, Quaternion.Inverse(parent).multiply(thighTurn));
  const shinTurn = where(shin, pose, hips).rotation;
  const shinAim = where(foot, pose, hips).position.subtract(where(shin, pose, hips).position);
  pose.set(shin, Quaternion.Inverse(thighTurn).multiply(between(shinAim, end.subtract(bend)).multiply(shinTurn)));
}

/** Ramène vers le corps un membre que la figurine d'origine, trop large, tenait écarté. `aim` : la nouvelle part de côté, selon l'ancienne et la hauteur visée. */
function narrow(bone, next, pose, side, aim) {
  const frame = where(bone.getParentNode(), pose, Vector3.Zero()).rotation;
  const way = turned(UP, Quaternion.Inverse(frame).multiply(where(bone, pose, Vector3.Zero()).rotation));
  const wide = way.clone();
  wide.x = side * aim(way.x * side, way.y);
  const turn = between(way, wide);
  if (next) {
    // La suite du membre garde son orientation : elle a son propre réglage.
    const kept = where(next, pose, Vector3.Zero()).rotation;
    pose.set(bone, turn.multiply(pose.get(bone)));
    pose.set(next, Quaternion.Inverse(where(bone, pose, Vector3.Zero()).rotation).multiply(kept));
  } else pose.set(bone, turn.multiply(pose.get(bone)));
}

/** Un corps aux proportions naturelles : bras le long du buste, jambes sous le bassin. Réglages : part de l'écart gardée, et écart minimal des bras. */
function settle(body, pose, { arm, leg, clear }) {
  const down = y => Math.min(1, Math.max(0, (0.15 - y) / 0.6));
  for (const [s, side] of [['l', 1], ['r', -1]]) {
    const [upper, lower, thigh, shin, foot] = ['upperarm', 'lowerarm', 'upperleg', 'lowerleg', 'foot'].map(part => named(body, `${part}.${s}`));
    narrow(upper, lower, pose, side, (x, y) => (x > 0 ? x + (x * arm + clear - x) * down(y) : x));
    // L'avant-bras se dit dans le repère du bras : on le ramène dans celui du buste.
    const chest = where(upper.getParentNode(), pose, Vector3.Zero()).rotation;
    const old = where(lower, pose, Vector3.Zero()).rotation;
    const way = turned(UP, Quaternion.Inverse(chest).multiply(old));
    const goal = way.clone();
    const x = way.x * side;
    goal.x = side * (x + ((x > 0 ? x * arm : x * 0.6) + clear * 0.6 - x) * down(way.y));
    const turn = chest.multiply(between(way, goal)).multiply(Quaternion.Inverse(chest)).multiply(old);
    pose.set(lower, Quaternion.Inverse(where(upper, pose, Vector3.Zero()).rotation).multiply(turn));
    // Au repos, les pouces regardent devant : la figurine, elle, montrait le dos de ses mains.
    const [wrist, hand] = ['wrist', 'hand'].map(part => named(body, `${part}.${s}`));
    const held = where(hand, pose, Vector3.Zero()).rotation;
    const [thumb, axis] = [turned(Vector3.Right().scale(side), held), turned(UP, held)];
    const ahead = turned(new Vector3(-side * 0.45, 0, 1), chest);
    ahead.subtractInPlace(axis.scale(Vector3.Dot(ahead, axis)));
    const roll = Math.atan2(Vector3.Dot(Vector3.Cross(thumb, ahead), axis), Vector3.Dot(thumb, ahead)) * down(goal.y) * 0.85;
    for (const bone of [lower, wrist]) pose.set(bone, pose.get(bone).multiply(Quaternion.RotationAxis(UP, roll / 2)));
    const flat = where(foot, pose, Vector3.Zero()).rotation;
    narrow(thigh, null, pose, side, x => (x > 0 ? x * leg : x));
    pose.set(foot, Quaternion.Inverse(where(shin, pose, Vector3.Zero()).rotation).multiply(flat));
  }
}

function sampler(clip) {
  const tracks = new Map(clip.listChannels().map(c => [`${c.getTargetNode().getName()}.${c.getTargetPath()}`, c.getSampler()]));
  const seconds = Math.max(...[...tracks.values()].map(s => s.getInput().getArray().at(-1)));
  const at = (key, t, rest) => {
    const track = tracks.get(key);
    if (!track) return rest;
    const times = track.getInput().getArray();
    let i = 0;
    while (i < times.length - 2 && times[i + 1] <= t) i++;
    const a = track.getOutput().getElement(i, []);
    if (times.length < 2) return a;
    const b = track.getOutput().getElement(i + 1, []);
    const f = Math.min(1, Math.max(0, (t - times[i]) / (times[i + 1] - times[i])));
    if (rest.length === 4) return Quaternion.Slerp(Quaternion.FromArray(a), Quaternion.FromArray(b), f).asArray();
    return a.map((v, k) => v + (b[k] - v) * f);
  };
  return { seconds, at };
}

/** `flesh` et `laid` se règlent pour un corps d'une autre taille, `slim` pour un corps moins large que la figurine, `calm` pour des pas moins outrés : la part du geste gardée, `stand` pour des genoux moins fléchis, `sole` pour des pieds dont l'os n'a pas la même pente. Recopie les gestes `names` de `from` dans `to` : les rotations telles quelles, et le bassin à la hauteur qui pose le corps au sol. */
export function retarget(from, to, names, { flesh = FLESH, laid = LAID, slim = null, calm = {}, stand = {}, sole = null } = {}) {
  const [old, body] = [from.getRoot(), to.getRoot()];
  const buffer = body.listBuffers()[0];
  const bones = body.listSkins()[0].listJoints().filter(n => !HELPER.test(n.getName()) && named(old, n.getName()));
  const contacts = Object.keys(flesh).map(name => ({ node: named(body, name), thick: flesh[name], trunk: TRUNK.has(name) }));
  const limbs = ['l', 'r'].map(side => ['upperleg', 'lowerleg', 'foot'].map(part => named(body, `${part}.${side}`)));
  const legs = named(body, 'hips').getTranslation()[1] / named(old, 'hips').getTranslation()[1];
  for (const name of names) {
    const { seconds, at } = sampler(old.listAnimations().find(a => a.getName() === name));
    const still = calm[name] && sampler(old.listAnimations().find(a => a.getName() === 'Idle')).at;
    const frames = Math.round(seconds * RATE) + 1;
    const times = Float32Array.from({ length: frames }, (_, f) => Math.min(f / RATE, seconds));
    const turns = new Map(bones.map(n => [n, new Float32Array(frames * 4)]));
    const hips = new Float32Array(frames * 3);
    times.forEach((t, f) => {
      const pose = new Map(bones.map(n => [n, Quaternion.FromArray(at(`${n.getName()}.rotation`, t, named(old, n.getName()).getRotation()))]));
      if (still) for (const [n, q] of pose) pose.set(n, Quaternion.Slerp(Quaternion.FromArray(still(`${n.getName()}.rotation`, 0, named(old, n.getName()).getRotation())), q, calm[name]));
      for (const leg of name in stand ? limbs : []) for (const n of leg) pose.set(n, Quaternion.Slerp(pose.get(n), Quaternion.FromArray(n.getRotation()), stand[name]));
      for (const s of sole ? ['l', 'r'] : []) {
        const [foot, toes] = [named(body, `foot.${s}`), named(body, `toes.${s}`)];
        pose.set(foot, pose.get(foot).multiply(sole[s]));
        pose.set(toes, Quaternion.Inverse(sole[s]).multiply(pose.get(toes)));
      }
      if (slim) settle(body, pose, slim);
      const [x, , z] = at('hips.translation', t, named(old, 'hips').getTranslation());
      const root = new Vector3(x * legs, 0, z * legs);
      const lowest = only => Math.min(...contacts.filter(only).map(({ node, thick }) => where(node, pose, root).position.y - thick));
      const upright = where(named(body, 'chest'), pose, root).position.subtract(where(named(body, 'hips'), pose, root).position).normalize().y;
      const lying = Math.min(1, Math.max(0, (0.75 - upright) / 0.35));
      root.y = -(lowest(() => true) * (1 - lying) + lowest(({ trunk }) => trunk) * lying);
      for (const leg of lying > 0 ? limbs : []) {
        const [hip, ankle] = [where(leg[0], pose, root).position, where(leg[2], pose, root).position];
        const out = ankle.subtract(hip);
        out.y = 0;
        const span = out.length() * (1 - lying) + laid * lying;
        const goal = hip.add(out.normalize().scale(span));
        goal.y = Math.max(ankle.y, flesh['foot.l']);
        reachWith(leg, goal, pose, root);
      }
      for (const [n, q] of pose) turns.get(n).set(q.asArray(), f * 4);
      hips.set(root.asArray(), f * 3);
    });
    const clip = to.createAnimation(name);
    const input = to.createAccessor().setType('SCALAR').setArray(times).setBuffer(buffer);
    const add = (node, path, type, values) => {
      const track = to.createAnimationSampler().setInput(input).setOutput(to.createAccessor().setType(type).setArray(values).setBuffer(buffer));
      clip.addSampler(track).addChannel(to.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(track));
    };
    for (const [node, values] of turns) add(node, 'rotation', 'VEC4', values);
    add(named(body, 'hips'), 'translation', 'VEC3', hips);
  }
}
