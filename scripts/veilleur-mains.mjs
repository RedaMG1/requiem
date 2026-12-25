// Les mains du Veilleur, pour `scripts/veilleur.mjs`.
// Astra les livre d'un bloc : la gauche ouverte et tournée d'un quart de tour, la droite fermée une fois pour toutes, le pouce du mauvais côté.
// On redresse la gauche pour que sa paume regarde le manche, on en fait la droite dans un miroir, et chaque phalange reçoit son os : le jeu ferme les doigts (`src/scene/hands.ts`).
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';

/** Points d'un anneau de doigt, dans l'ordre où Astra les écrit. */
const RING = 7;
/** Anneaux où commence chaque phalange. */
const JOINTS = { finger: [0, 2, 3], thumb: [0, 1, 2] };
/** Place de la main redressée sur son os : le manche, épais, touche la paume et passe sous les doigts. */
const SEAT = new Vector3(-0.045, 0, 0.055);

const mean = list => list.reduce((sum, p) => sum.add(p), Vector3.Zero()).scale(1 / list.length);
const key = p => p.asArray().map(x => x.toFixed(4)).join();

/** Une phalange : y le long de l'os, x pour charnière. Positif, elle se ferme vers la paume (-z). */
function phalanx(from, to) {
  const y = to.subtract(from).normalize(), x = Vector3.Left().subtract(y.scale(-y.x)).normalize();
  return Matrix.Compose(Vector3.One(), Quaternion.RotationQuaternionFromAxis(x, y, Vector3.Cross(x, y)), from);
}

/** Les pièces d'une main, dans le repère de son os : la paume, puis ses doigts. Chaque pièce rend ses numéros de points et les milieux de ses anneaux. */
function pieces({ points, indices }, bone, toHand) {
  const mine = new Set(points.keys().filter(i => points[i].bones.some(([name, w]) => name === bone && w > 0.5)));
  const local = new Map([...mine].map(i => [i, Vector3.TransformCoordinates(points[i].p, toHand)]));
  const parent = new Map([...mine].map(i => [i, i])), seen = new Map();
  const find = i => { while (parent.get(i) !== i) i = parent.get(i); return i; };
  for (const [i, p] of local) { if (seen.has(key(p))) parent.set(i, seen.get(key(p))); else seen.set(key(p), i); }
  for (let t = 0; t < indices.length; t += 3) for (const [a, b] of [[0, 1], [1, 2]]) {
    const [i, j] = [indices[t + a], indices[t + b]];
    if (mine.has(i) && mine.has(j)) parent.set(find(i), find(j));
  }
  const groups = Map.groupBy(mine, find);
  return [...groups.values()].map(list => {
    const unique = [...new Map(list.map(i => [key(local.get(i)), i])).values()];
    const rings = Array.from({ length: Math.floor(unique.length / RING) }, (_, r) => mean(unique.slice(r * RING, (r + 1) * RING).map(i => local.get(i))));
    const ringOf = new Map(unique.map((i, n) => [key(local.get(i)), Math.floor(n / RING)]));
    return { list, count: unique.length, rings, ring: i => ringOf.get(key(local.get(i))) };
  });
}

/** Refait les deux mains du corps. Rend le corps, et les os des doigts : `{ name, parent, local }`, chacun dans le repère de son parent. */
export function hands(body, place) {
  const left = place.get('hand.l'), toHand = Matrix.Invert(left);
  const found = pieces(body, 'hand.l', toHand);
  const fingers = found.filter(({ count }) => count === 6 * RING), [thumb] = found.filter(({ count }) => count === 5 * RING);
  if (found.length !== 6 || fingers.length !== 4 || !thumb) throw new Error(`main gauche inattendue : ${found.map(({ count }) => count)}`);
  // Du côté du pouce au petit doigt.
  fingers.sort((a, b) => Vector3.Distance(a.rings[0], thumb.rings[1]) - Vector3.Distance(b.rings[0], thumb.rings[1]));

  // Redressée : les jointures le long du manche, les doigts vers le haut, la paume vers -z.
  const across = fingers[0].rings[0].subtract(fingers[3].rings[0]).normalize();
  const reach = mean(fingers.map(({ rings }) => rings[1].subtract(rings[0])));
  const along = reach.subtract(across.scale(Vector3.Dot(reach, across))).normalize();
  const upright = Matrix.Transpose(Matrix.FromValues(...across.asArray(), 0, ...along.asArray(), 0, ...Vector3.Cross(across, along).asArray(), 0, 0, 0, 0, 1)).multiply(Matrix.Translation(...SEAT.asArray()));
  const seat = toHand.multiply(upright);

  const bones = [];
  const weights = new Map();
  for (const [f, { list, rings, ring }] of [thumb, ...fingers].entries()) {
    const starts = f ? JOINTS.finger : JOINTS.thumb, line = rings.map(p => Vector3.TransformCoordinates(p, upright));
    const frames = starts.map((s, k) => phalanx(line[s], line[starts[k + 1] ?? line.length - 1]));
    frames.forEach((frame, k) => bones.push({ name: `finger${f + 1}-${k + 1}`, parent: k ? `finger${f + 1}-${k}` : 'hand', local: k ? frame.multiply(Matrix.Invert(frames[k - 1])) : frame }));
    for (const i of list) {
      const r = ring(i), k = starts.findLastIndex(s => s <= r), name = `finger${f + 1}-${k + 1}`;
      // L'anneau d'une jointure suit les deux phalanges : le doigt plie au lieu de casser.
      weights.set(i, k && starts[k] === r ? [[`finger${f + 1}-${k}`, 0.5], [name, 0.5]] : [[name, 1]]);
    }
  }

  const own = new Set(found.flatMap(({ list }) => list));
  const old = new Set(body.points.keys().filter(i => body.points[i].bones.some(([name, w]) => name === 'hand.r' && w > 0.5)));
  const points = [], index = new Map();
  for (const [i, point] of body.points.entries()) {
    if (old.has(i)) continue;
    index.set(i, points.length);
    points.push(own.has(i) ? moved(point, seat.multiply(left), (weights.get(i) ?? [['hand', 1]]).map(([name, w]) => [`${name}.l`, w])) : point);
  }
  const triangles = [], mirrored = [];
  for (let t = 0; t < body.indices.length; t += 3) {
    const tri = body.indices.slice(t, t + 3);
    if (tri.some(i => old.has(i))) continue;
    triangles.push(...tri.map(i => index.get(i)));
    if (tri.every(i => own.has(i))) mirrored.push(...tri);
  }
  const flip = seat.multiply(Matrix.Scaling(-1, 1, 1)).multiply(place.get('hand.r'));
  for (const i of own) {
    index.set(i, points.length);
    points.push(moved(body.points[i], flip, (weights.get(i) ?? [['hand', 1]]).map(([name, w]) => [`${name}.r`, w])));
    points.at(-1).t[3] *= -1;
  }
  for (let t = 0; t < mirrored.length; t += 3) triangles.push(...[0, 2, 1].map(k => index.get(mirrored[t + k])));

  // Le même os de l'autre côté : la charnière garde son sens, sinon les doigts plieraient en arrière.
  const mirror = Matrix.Scaling(-1, 1, 1);
  return { points, indices: triangles, bones: bones.flatMap(({ name, parent, local }) => [
    { name: `${name}.l`, parent: `${parent}.l`, local },
    { name: `${name}.r`, parent: `${parent}.r`, local: mirror.multiply(local).multiply(mirror) },
  ]) };
}

function moved(point, matrix, bones) {
  const [x, y, z, hand] = point.t;
  return {
    ...point, bones, p: Vector3.TransformCoordinates(point.p, matrix),
    n: Vector3.TransformNormal(point.n, matrix).normalize(),
    t: [...Vector3.TransformNormal(new Vector3(x, y, z), matrix).normalize().asArray(), hand],
  };
}
