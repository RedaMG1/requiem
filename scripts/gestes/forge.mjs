// La forge à gestes : des poses clés, et un corps qui les rejoint.
//
// Une pose dit l'essentiel, dans le repère du personnage (x vers sa gauche, y en haut, z devant lui) :
//   hips  [x, y, z]            place du bassin
//   turn  [lacet, tangage, roulis]   son orientation, en degrés. Lacet positif : vers sa gauche. Tangage positif : vers l'avant
//   waist, chest               reins et torse, chacun par rapport à ce qui le porte, en degrés
//   head                       orientation de la tête dans le repère du personnage : elle reste sur sa proie
//   hand  [x, y, z]            le poing qui tient l'arme
//   aim   [x, y, z]            un point par où passe la lame ; ou `blade`, sa direction
//   elbow, elbow2              vers où va le coude, dans le repère du torse, si la réponse naturelle ne convient pas ; [0, 0, 0] la reprend
//   both                       1 : la main gauche est sur la poignée ; 0 : elle est libre, en `off`, ou en `free`
//                              dans le repère du torse, les doigts vers `point`
//   footL, footR               { at: [x, z], yaw, lift, heel, pitch }
//
// Chaque partie a sa propre ligne de temps : on ne donne que ce qui change. Entre deux clés, une courbe sans cassure ni
// dépassement. Le bassin part le premier, puis les reins, puis le torse : la main et la lame suivent.
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';

export const RATE = 30;
const RAD = Math.PI / 180;
/** Avance de chaque partie sur la lame, en secondes. */
const LEAD = { hips: 0.05, turn: 0.055, waist: 0.035, chest: 0.018 };
/** L'avance s'installe au début du geste et s'éteint à la fin : la première et la dernière pose restent exactes. */
const LEAD_IN = 0.16;

const v = ([x, y, z]) => new Vector3(x, y, z);
const list = q => [q.x, q.y, q.z, q.w];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = x => { const t = clamp(x); return t * t * (3 - 2 * t); };
const turned = (p, q) => p.applyRotationQuaternionToRef(q, new Vector3());
const inverse = q => Quaternion.Inverse(q);
export const euler = ([yaw, pitch, roll = 0]) => Quaternion.RotationYawPitchRoll(yaw * RAD, pitch * RAD, roll * RAD);

/** Rotation dont l'axe y est `along`, et dont l'axe z penche du côté de `toward`. */
function frame(along, toward) {
  const y = along.normalizeToNew();
  let z = toward.subtract(y.scale(Vector3.Dot(toward, y)));
  if (z.length() < 1e-4) z = Math.abs(y.y) < 0.9 ? Vector3.Cross(y, Vector3.Up()) : new Vector3(0, 0, 1).subtract(y.scale(y.z));
  z.normalize();
  return Quaternion.RotationQuaternionFromAxis(Vector3.Cross(y, z), y, z);
}

/** La plus petite rotation qui mène de `a` à `b`. */
function between(a, b) {
  const axis = Vector3.Cross(a, b);
  const angle = Math.atan2(axis.length(), Vector3.Dot(a, b));
  return angle < 1e-6 ? Quaternion.Identity() : Quaternion.RotationAxis(axis.normalize(), angle);
}
/** Façons de tenir la lame essayées à chaque image, écart permis d'une image à l'autre, et prix de cet écart. */
const TURNS = 40;
const REACH = 5;
const STEADY = 0.12;
/** Hauteurs de coude essayées, et écart entre deux, en degrés. */
const SWINGS = 9;
const MIDDLE = 4;
const SWING = 18;

// --- Courbes ---

/** Pentes à chaque clé : moyenne des deux côtés, bridée pour ne jamais dépasser. Une valeur tenue reste vraiment immobile. */
function slopes(times, values) {
  const n = times.length;
  const size = values[0].length;
  const out = values.map(() => new Array(size).fill(0));
  for (let i = 1; i < n - 1; i++) {
    const [h0, h1] = [times[i] - times[i - 1], times[i + 1] - times[i]];
    for (let k = 0; k < size; k++) {
      const [d0, d1] = [(values[i][k] - values[i - 1][k]) / h0, (values[i + 1][k] - values[i][k]) / h1];
      if (d0 * d1 <= 0) continue;
      const mean = (d0 * h1 + d1 * h0) / (h0 + h1);
      out[i][k] = Math.sign(mean) * Math.min(Math.abs(mean), 3 * Math.min(Math.abs(d0), Math.abs(d1)));
    }
  }
  return out;
}

class Curve {
  constructor(keys) {
    this.times = keys.map(k => k[0]);
    this.values = keys.map(k => [].concat(k[1]));
    this.slopes = slopes(this.times, this.values);
  }

  at(t) {
    const { times, values } = this;
    if (t <= times[0]) return values[0];
    const last = times.length - 1;
    if (t >= times[last]) return values[last];
    let i = 0;
    while (times[i + 1] <= t) i++;
    const h = times[i + 1] - times[i], s = (t - times[i]) / h;
    const [a, b, ma, mb] = [values[i], values[i + 1], this.slopes[i], this.slopes[i + 1]];
    const h00 = (1 + 2 * s) * (1 - s) ** 2, h10 = s * (1 - s) ** 2, h01 = s * s * (3 - 2 * s), h11 = s * s * (s - 1);
    return a.map((x, k) => h00 * x + h10 * h * ma[k] + h01 * b[k] + h11 * h * mb[k]);
  }
}

// --- Le corps ---

/** `stretch` : part ajoutée par le jeu aux os (longueur, échelle), pour que l'arme tombe juste une fois en scène. `lift` : le corps est rehaussé d'autant. `size` : hauteur du bassin pour laquelle les poses sont écrites. */
export class Body {
  constructor(root, { stretch = {}, scales = {}, lift = 0, elbowOut = 0.5, size = 0, name = '' } = {}) {
    this.name = name;
    this.lift = lift;
    this.elbowOut = elbowOut;
    this.bones = new Map();
    /** Prises déjà choisies, par pose. */
    this.holds = new Map();
    const visit = (node, parent) => {
      const bone = node.getName();
      const t = v(node.getTranslation()).scaleInPlace(stretch[bone] ?? 1);
      this.bones.set(bone, { name: bone, node, parent, t, r: Quaternion.FromArray(node.getRotation()), s: scales[bone] ?? node.getScale()[0] });
      for (const child of node.listChildren()) visit(child, bone);
    };
    visit(root.listNodes().find(n => n.getName() === 'root'), null);
    this.rest = new Map([...this.bones.values()].map(b => [b.name, b.r]));
    const hips = this.bones.get('hips');
    this.stand = hips.t.add(new Vector3(0, lift, 0));
    // Un modèle refait un peu plus grand ou plus petit : ses poses grandissent avec lui.
    this.unit = size ? this.stand.y / size : 1;
    this.bind = this.solve(this.rest, this.stand);
    this.limb = ['l', 'r'].map(s => {
      const [shoulder, elbow, wrist] = ['upperarm', 'lowerarm', 'wrist'].map(p => this.bind.get(`${p}.${s}`));
      const scale = shoulder.s;
      return {
        upper: Vector3.Distance(shoulder.p, elbow.p), lower: Vector3.Distance(elbow.p, wrist.p), scale,
        // Au repos, bras en croix : le coude va vers l'arrière.
        upperRest: inverse(frame(elbow.p.subtract(shoulder.p), new Vector3(0, 0, -1))).multiply(shoulder.q),
        lowerRest: inverse(frame(wrist.p.subtract(elbow.p), new Vector3(0, 0, -1))).multiply(elbow.q),
      };
    });
    this.legs = this.bones.has('foot.l') ? ['l', 'r'].map(s => {
      const [hip, knee, foot, toes] = ['upperleg', 'lowerleg', 'foot', 'toes'].map(p => this.bind.get(`${p}.${s}`));
      const ahead = new Vector3(0, 0, 1);
      return {
        thigh: Vector3.Distance(hip.p, knee.p), shin: Vector3.Distance(knee.p, foot.p), ankle: foot.p.y,
        thighRest: inverse(frame(knee.p.subtract(hip.p), ahead)).multiply(hip.q), shinRest: inverse(frame(foot.p.subtract(knee.p), ahead)).multiply(knee.q),
        footRest: foot.q, toesRest: toes.q, toe: toes.p.subtract(foot.p),
      };
    }) : null;
  }

  /** Place, orientation et échelle de chaque os, pour ces rotations locales. */
  solve(turns, hips) {
    const out = new Map();
    for (const bone of this.bones.values()) {
      const up = bone.parent ? out.get(bone.parent) : { p: Vector3.Zero(), q: Quaternion.Identity(), s: 1 };
      const local = bone.name === 'hips' ? hips : bone.t;
      out.set(bone.name, {
        p: up.p.add(turned(local.scale(up.s), up.q)),
        q: up.q.multiply(turns.get(bone.name) ?? bone.r).normalize(),
        s: up.s * bone.s,
      });
    }
    return out;
  }
}

// --- Un geste ---

const SIDE = [1, -1];
const CHANNELS = ['hips', 'turn', 'waist', 'chest', 'head', 'both', 'elbow', 'elbow2', 'off', 'point', 'palm'];
const FOOT = { at: [0, 0], yaw: 0, lift: 0, heel: 0, pitch: 0 };

/** Coude naturel : vers le bas, dehors et un peu derrière ; vers l'avant et dehors quand la main passe au-dessus de l'épaule. */
function naturalElbow(side, reach, out) {
  const high = smooth((reach.y + 0.15) / 0.55);
  const across = smooth((-reach.x * side) / 0.5);
  return new Vector3(side * (out + 0.1 * high + 0.25 * across), -0.8 + 0.75 * high, -0.35 + 1.05 * high).normalize();
}

/**
 * `poses` : [instant, pose]. `lead` : part de l'avance du corps sur la lame. `grip` : écart des deux mains sur la poignée. `over(t, pose)` retouche la pose à chaque instant, pour une respiration.
 * Rend, à trente images par seconde, les rotations locales et la place du bassin.
 */
export function forge(body, { name, seconds, poses: written, over, lead = 1, grip = 0.42 }) {
  const { unit } = body;
  const grown = p => p.map(x => x * unit);
  const poses = unit === 1 ? written : written.map(([t, pose]) => [t, {
    ...pose, ...Object.fromEntries(['hips', 'hand', 'aim', 'off', 'free'].filter(k => pose[k]).map(k => [k, grown(pose[k])])),
    ...Object.fromEntries(['footL', 'footR'].filter(k => pose[k]).map(k => [k, { ...pose[k], at: grown(pose[k].at), lift: (pose[k].lift ?? 0) * unit }])),
  }]);
  const keys = Object.fromEntries(CHANNELS.map(c => [c, []]));
  const feet = [[], []];
  const arms = [];
  for (const [t, pose] of poses) {
    for (const c of CHANNELS) if (pose[c] !== undefined) keys[c].push([t, pose[c]]);
    ['footL', 'footR'].forEach((f, i) => {
      if (!pose[f]) return;
      const { at, yaw, lift, heel, pitch } = { ...FOOT, ...pose[f] };
      feet[i].push([t, [at[0], at[1], yaw, lift, heel, pitch]]);
    });
    if (pose.hand) arms.push([t, pose]);
  }
  const defaults = { both: 0, waist: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], turn: [0, 0, 0] };
  const curves = {};
  for (const c of CHANNELS) {
    if (!keys[c].length) { if (defaults[c] === undefined) continue; keys[c].push([0, defaults[c]]); }
    curves[c] = new Curve(keys[c]);
  }
  const ahead = (part, t) => t + (LEAD[part] ?? 0) * lead * smooth(t / LEAD_IN) * smooth((seconds - t) / LEAD_IN);
  const trunk = t => {
    let pose = { hips: curves.hips.at(ahead('hips', t)), turn: curves.turn.at(ahead('turn', t)), waist: curves.waist.at(ahead('waist', t)), chest: curves.chest.at(ahead('chest', t)), head: curves.head.at(t) };
    if (over) pose = over(t, { ...pose }) ?? pose;
    const turns = new Map(body.rest);
    turns.set('hips', euler(pose.turn));
    turns.set('spine', euler(pose.waist));
    turns.set('chest', euler(pose.chest));
    const placed = body.solve(turns, v(pose.hips));
    turns.set('head', inverse(placed.get('chest').q).multiply(euler(pose.head)));
    return { turns, placed: body.solve(turns, v(pose.hips)), hips: v(pose.hips), pose };
  };

  const warn = new Map();
  const say = (what, t, amount) => {
    const old = warn.get(what);
    if (!old || amount > old.amount) warn.set(what, { t, amount });
  };

  /** Bras tendu vers le poignet voulu, sans jamais claquer : près de sa longueur, il résiste. */
  const arm = (i, placed, wrist, pole, t) => {
    const s = i === 0 ? 'l' : 'r';
    const { upper, lower, upperRest, lowerRest } = body.limb[i];
    const shoulder = placed.get(`upperarm.${s}`).p;
    const line = wrist.subtract(shoulder);
    const full = upper + lower, soft = 0.9 * full;
    const wanted = line.length();
    let span = wanted <= soft ? wanted : soft + (full * 0.995 - soft) * (1 - Math.exp(-(wanted - soft) / (full - soft)));
    span = Math.max(span, Math.abs(upper - lower) + 0.12 * full);
    if (wanted - span > 0.04 * full) say(`bras ${s} trop court de`, t, (wanted - span));
    const along = line.normalizeToNew();
    const near = (upper * upper - lower * lower + span * span) / (2 * span);
    const bend = pole.subtract(along.scale(Vector3.Dot(pole, along)));
    if (bend.length() < 1e-3) bend.copyFromFloats(0, -1, 0);
    bend.normalize();
    const elbow = shoulder.add(along.scale(near)).add(bend.scale(Math.sqrt(Math.max(0, upper * upper - near * near))));
    const end = shoulder.add(along.scale(span));
    return {
      up: elbow.subtract(shoulder).normalize(), end, forearm: end.subtract(elbow).normalize(), bend,
      upper: frame(elbow.subtract(shoulder), bend).multiply(upperRest), lower: frame(end.subtract(elbow), bend).multiply(lowerRest),
    };
  };
  const chestSpace = placed => placed.get('chest');
  const poleOf = (i, placed, wrist, asked, t) => {
    const { q } = chestSpace(placed);
    
    const s = i === 0 ? 'l' : 'r';
    const reach = turned(wrist.subtract(placed.get(`upperarm.${s}`).p), inverse(q)).scale(1 / (body.limb[i].upper + body.limb[i].lower));
    // À deux mains, les coudes se resserrent.
    const own = naturalElbow(SIDE[i], reach, body.elbowOut * (1 - 0.7 * smooth(curves.both.at(t)[0])));
    // Un coude demandé à moitié se mélange à la réponse naturelle ; à zéro, elle décide seule.
    return turned(asked ? v(asked).add(own.scale(Math.max(0, 1 - Math.hypot(...asked)))) : own, q);
  };

  /** Bras et main qui tiennent une lame dans cette direction, les doigts du côté de `fingers`. Une part de l'écart avec l'avant-bras se prend dans la paume. */
  const hold = (i, placed, point, blade, fingers, swing, asked, t) => {
    const s = i === 0 ? 'l' : 'r';
    const x = blade.scale(SIDE[i]);
    // Main bien à plat : y vers les doigts, et la lame qui sort du côté du pouce.
    const flat = Quaternion.RotationQuaternionFromAxis(x, fingers, Vector3.Cross(x, fingers));
    let forearm = point.subtract(placed.get(`upperarm.${s}`).p).normalize();
    let hand, slot, solved;
    for (let k = 0; k < 3; k++) {
      const alpha = Math.acos(clamp(Vector3.Dot(blade, forearm), -1, 1)) / RAD;
      const lean = Quaternion.RotationAxis(new Vector3(0, 0, 1), -clamp((90 - alpha) * 0.55, -14, 38) * RAD * SIDE[i]);
      hand = flat.multiply(lean);
      slot = inverse(lean).multiply(body.rest.get(`handslot.${s}`));
      const wrist = wristFor(i, hand, point);
      const line = wrist.subtract(placed.get(`upperarm.${s}`).p).normalize();
      solved = arm(i, placed, wrist, turned(poleOf(i, placed, wrist, asked, t), Quaternion.RotationAxis(line, swing * RAD)), t);
      forearm = solved.forearm;
    }
    return { hand, slot, solved, ...strain(i, solved, hand) };
  };
  const twistOf = (i, solved, hand) => {
    const turn = inverse(solved.lower.multiply(body.rest.get(`wrist.${i === 0 ? 'l' : 'r'}`))).multiply(hand);
    const raw = 2 * Math.atan2(turn.y, turn.w);
    return Math.atan2(Math.sin(raw), Math.cos(raw));
  };
  const strain = (i, solved, hand) => ({ twist: twistOf(i, solved, hand), cocked: Math.acos(clamp(Vector3.Dot(turned(Vector3.Up(), hand), solved.forearm), -1, 1)) / RAD });
  /** Si la main demande plus de torsion qu'un avant-bras n'en a, le coude s'écarte pour l'aider. */
  const ease = (i, placed, first, hand, t) => {
    let solved = first;
    const amount = Math.abs(twistOf(i, solved, hand)) / RAD;
    // Près du demi-tour, le côté n'est plus sûr : le coude revient à sa place plutôt que de sauter de l'autre côté.
    const excess = Math.sign(twistOf(i, solved, hand)) * 45 * smooth((amount - 50) / 65) * smooth((180 - amount) / 50);
    if (excess) {
      const along = first.end.subtract(placed.get(`upperarm.${i === 0 ? 'l' : 'r'}`).p).normalize();
      solved = arm(i, placed, first.end, turned(first.bend, Quaternion.RotationAxis(along, excess * RAD)), t);
    }
    return { solved, ...strain(i, solved, hand) };
  };
  const wristFor = (i, hand, point) => {
    const s = i === 0 ? 'l' : 'r';
    const palm = body.bones.get(`hand.${s}`).t.add(body.bones.get(`handslot.${s}`).t).scale(body.limb[i].scale);
    return point.subtract(turned(palm, hand));
  };
  /**
   * Un poing peut tenir la même lame en tournant autour d'elle, et un coude monter ou descendre sans que la main bouge. On cherche, sur
   * tout le geste à la fois, la façon la plus naturelle et la plus régulière : poignet peu cassé, avant-bras peu tordu, et aucun saut.
   */
  const gripAlong = (i, stops) => {
    const refs = [];
    stops.forEach(({ blade }, f) => {
      const ref = f ? turned(refs[f - 1], between(stops[f - 1].blade, blade)) : Vector3.Cross(blade, Math.abs(blade.x) < 0.9 ? new Vector3(1, 0, 0) : Vector3.Up());
      refs.push(ref.subtract(blade.scale(Vector3.Dot(ref, blade))).normalize());
    });
    const fingersAt = (f, k) => turned(refs[f], Quaternion.RotationAxis(stops[f].blade, (k / TURNS) * 2 * Math.PI));
    const costs = stops.map(({ placed, point, blade, asked, t }, f) => {
      const row = new Float64Array(TURNS * SWINGS);
      for (let k = 0; k < TURNS; k++) for (let e = 0; e < SWINGS; e++) {
        const swing = (e - MIDDLE) * SWING;
        const { twist, cocked } = hold(i, placed, point, blade, fingersAt(f, k), swing, asked, t);
        const [w, c] = [Math.abs(twist) / RAD, cocked];
        row[k * SWINGS + e] = (w / 70) ** 2 + (c / 50) ** 2 + (Math.max(0, w - 90) / 12) ** 2 + (Math.max(0, c - 60) / 10) ** 2 + (swing / 55) ** 2;
      }
      return row;
    });
    const least = row => row.reduce((best, c, at) => (c < row[best] ? at : best), 0);
    // La même pose se tient toujours de la même main : la garde au début, à la fin, et d'un geste à l'autre.
    const nameOf = ({ point, blade }) => [i, ...point.asArray(), ...blade.asArray()].map(x => x.toFixed(2)).join();
    const pin = f => {
      const kept = body.holds.get(nameOf(stops[f]));
      if (kept) for (let at = 0; at < costs[f].length; at++) costs[f][at] += 400 * (1 - Vector3.Dot(kept.fingers, fingersAt(f, Math.floor(at / SWINGS)))) + 5 * (at % SWINGS - kept.swing) ** 2;
    };
    const keep = (f, turn, swing) => {
      const name = nameOf(stops[f]);
      if (!body.holds.has(name)) body.holds.set(name, { fingers: fingersAt(f, turn), swing });
    };
    if (!body.holds.has(nameOf(stops[0]))) { const at = least(costs[0]); keep(0, Math.floor(at / SWINGS), at % SWINGS); }
    pin(0);
    if (stops.length > 1) pin(stops.length - 1);
    let total = costs[0];
    const from = [];
    for (let f = 1; f < stops.length; f++) {
      const now = new Float64Array(total.length), back = new Int32Array(total.length * 2);
      for (let k = 0; k < TURNS; k++) for (let e = 0; e < SWINGS; e++) {
        let best = Infinity, dk = 0, de = 0;
        for (let d = -REACH; d <= REACH; d++) for (let g = Math.max(-2, -e); g <= Math.min(2, SWINGS - 1 - e); g++) {
          const c = total[((k + d + TURNS) % TURNS) * SWINGS + e + g] + STEADY * d * d + STEADY * 5 * g * g;
          if (c < best) [best, dk, de] = [c, d, g];
        }
        const at = k * SWINGS + e;
        now[at] = best + costs[f][at];
        back[at * 2] = dk;
        back[at * 2 + 1] = de;
      }
      total = now;
      from.push(back);
    }
    let at = least(total);
    let [turn, swing] = [Math.floor(at / SWINGS), at % SWINGS];
    const way = [[turn, swing]];
    for (let f = stops.length - 1; f > 0; f--) {
      const back = from[f - 1];
      const [dk, de] = [back[at * 2], back[at * 2 + 1]];
      turn += dk;
      swing += de;
      at = (((turn % TURNS) + TURNS) % TURNS) * SWINGS + swing;
      way.unshift([turn, swing]);
    }
    keep(stops.length - 1, ...way.at(-1));
    // Aux deux bouts, la prise retenue au degré près, et non au pas le plus proche.
    for (const f of [0, stops.length - 1]) {
      const { fingers, swing: kept } = body.holds.get(nameOf(stops[f]));
      const exact = (Math.atan2(Vector3.Dot(Vector3.Cross(refs[f], fingers), stops[f].blade), Vector3.Dot(refs[f], fingers)) / (2 * Math.PI)) * TURNS;
      way[f] = [exact + TURNS * Math.round((way[f][0] - exact) / TURNS), kept];
    }
    const soft = way.map((own, f) => {
      if (f === 0 || f === way.length - 1) return own;
      const sum = [0, 0];
      let weight = 0;
      for (let d = -4; d <= 4; d++) if (way[f + d]) { const w = Math.exp(-d * d / 5); sum[0] += way[f + d][0] * w; sum[1] += way[f + d][1] * w; weight += w; }
      return sum.map(x => x / weight);
    });
    return stops.map(({ placed, point, blade, asked, t }, f) => hold(i, placed, point, blade, fingersAt(f, soft[f][0]), (soft[f][1] - MIDDLE) * SWING, asked, t));
  };

  // La main et la lame se suivent dans le repère du torse : c'est lui qui les emporte.
  const [handKeys, bladeKeys] = [[], []];
  for (const [t, pose] of arms) {
    const chest = chestSpace(trunk(t).placed);
    const point = v(pose.hand);
    const blade = (pose.aim ? v(pose.aim).subtract(point) : v(pose.blade)).normalize();
    handKeys.push([t, turned(point.subtract(chest.p), inverse(chest.q)).asArray()]);
    bladeKeys.push([t, turned(blade, inverse(chest.q)).asArray()]);
  }
  const curvesOfFeet = [];
  const handCurve = new Curve(handKeys), bladeCurve = new Curve(bladeKeys);
  const offKeys = poses.filter(([, p]) => p.off || p.free).map(([t, p]) => {
    if (p.free) return [t, p.free];
    const { placed } = trunk(t);
    const chest = chestSpace(placed);
    return [t, turned(v(p.off).subtract(chest.p), inverse(chest.q)).asArray()];
  });
  const offCurve = offKeys.length ? new Curve(offKeys) : null;

  const frames = Math.round(seconds * RATE) + 1;
  const times = Float32Array.from({ length: frames }, (_, f) => (f === frames - 1 ? seconds : f / RATE));
  const tracks = new Map();
  const hipsTrack = [];
  const twists = [0, 0];
  const path = [];
  const track = (bone, q) => {
    if (!tracks.has(bone)) tracks.set(bone, []);
    const all = tracks.get(bone);
    const before = all.at(-1);
    all.push(before && Quaternion.Dot(before, q) < 0 ? q.scale(-1) : q.clone());
  };

  const stops = [...times].map(t => {
    const body = trunk(t);
    const chest = chestSpace(body.placed);
    return { ...body, t, chest, point: chest.p.add(turned(v(handCurve.at(t)), chest.q)), blade: turned(v(bladeCurve.at(t)), chest.q).normalize(), asked: curves.elbow?.at(t), both: clamp(curves.both.at(t)[0]) };
  });
  const main = gripAlong(1, stops);
  // La main gauche ne cherche sa prise que pendant qu'elle tient la poignée.
  const other = [];
  for (let f = 0; f < stops.length; f++) {
    if (stops[f].both <= 0) continue;
    let end = f;
    while (end + 1 < stops.length && stops[end + 1].both > 0) end++;
    const run = stops.slice(f, end + 1).map(stop => ({ ...stop, point: stop.point.subtract(stop.blade.scale(grip * body.limb[0].scale)), asked: curves.elbow2?.at(stop.t) }));
    gripAlong(0, run).forEach((held, k) => { other[f + k] = { ...held, point: run[k].point }; });
    f = end;
  }

  stops.forEach(({ turns, placed, hips, pose, t, chest, both }, f) => {
    const setArm = (i, { solved, hand, twist, cocked }) => {
      const s = i === 0 ? 'l' : 'r';
      turns.set(`upperarm.${s}`, inverse(chest.q).multiply(solved.upper));
      // La moitié de la torsion du poignet se fait dans l'avant-bras.
      const lower = solved.lower.multiply(Quaternion.RotationAxis(Vector3.Up(), twist * 0.5));
      turns.set(`lowerarm.${s}`, inverse(solved.upper).multiply(lower));
      turns.set(`wrist.${s}`, inverse(lower).multiply(hand));
      turns.set(`hand.${s}`, Quaternion.Identity());
      twists[i] = twist;
      if (cocked > 65) say(`poignet ${s} cassé, degrés`, t, cocked);
      if (Math.abs(twist) / RAD > 110) say(`avant-bras ${s} tordu, degrés`, t, Math.abs(twist) / RAD);
    };
    setArm(1, main[f]);
    turns.set('handslot.r', main[f].slot);

    // L'autre main : sur la poignée, ou libre.
    let left = other[f];
    if (both < 1 && offCurve) {
      const free = chest.p.add(turned(v(offCurve.at(t)), chest.q));
      const alone = arm(0, placed, free, poleOf(0, placed, free, curves.elbow2?.at(t), t), t);
      // Main ouverte : elle prolonge l'avant-bras, les doigts penchent vers `point`, la paume au repos, ou vers `palm`.
      const fingers = curves.point ? alone.forearm.scale(0.8).add(v(curves.point.at(t)).scale(0.8)).normalize() : alone.forearm;
      const rest = turned(new Vector3(0, 0, 1), alone.lower.multiply(body.rest.get('wrist.l')));
      const back = rest.add(curves.palm ? v(curves.palm.at(t)).scale(-1) : Vector3.Zero());
      const z = back.subtract(fingers.scale(Vector3.Dot(back, fingers))).normalize();
      const open = Quaternion.RotationQuaternionFromAxis(Vector3.Cross(fingers, z), fingers, z);
      if (!left) left = { hand: open, ...ease(0, placed, alone, open, t) };
      else {
        const mix = smooth(both);
        const at = Vector3.Lerp(free, wristFor(0, left.hand, left.point), mix);
        // Le poing s'ouvre par rapport à son avant-bras : dans le repère du monde, il pourrait faire un demi-tour en chemin.
        const wristOf = solved => solved.lower.multiply(body.rest.get('wrist.l'));
        const bend = Vector3.Lerp(alone.bend, left.solved.bend, mix);
        const solved = arm(0, placed, at, bend, t);
        const hand = wristOf(solved).multiply(Quaternion.Slerp(inverse(wristOf(alone)).multiply(open), inverse(wristOf(left.solved)).multiply(left.hand), mix));
        left = { hand, solved, ...strain(0, solved, hand) };
      }
    }
    if (left) setArm(0, left);

    // Jambes : les pieds sont posés, le bassin bouge, les genoux répondent.
    if (body.legs && feet[0].length) {
      for (const i of [0, 1]) {
        const s = i === 0 ? 'l' : 'r';
        const leg = body.legs[i];
        curvesOfFeet[i] ??= new Curve(feet[i]);
        const [x, z, yaw, lift, heelAsked, pitch] = curvesOfFeet[i].at(t);
        const way = euler([yaw, 0, 0]);
        const hip = placed.get(`upperleg.${s}`).p;
        const full = (leg.thigh + leg.shin) * 0.99;
        // `at` est la place de la cheville pied à plat ; le talon se lève en pivotant sur les orteils.
        const flat = new Vector3(x, leg.ankle + lift, z);
        const ball = flat.add(turned(leg.toe, way));
        const ankleAt = heel => ball.subtract(turned(leg.toe, way.multiply(Quaternion.RotationAxis(new Vector3(1, 0, 0), heel * RAD))));
        let heel = heelAsked;
        // Trop loin du bassin, il se dresse sur la pointe, juste ce qu'il faut.
        if (Vector3.Distance(hip, ankleAt(heel)) > full) {
          let [low, high] = [heel, 70];
          for (let k = 0; k < 14; k++) {
            heel = (low + high) / 2;
            if (Vector3.Distance(hip, ankleAt(heel)) > full) low = heel; else high = heel;
          }
        }
        const foot = way.multiply(Quaternion.RotationAxis(new Vector3(1, 0, 0), (heel + pitch) * RAD));
        const ankle = ankleAt(heel);
        const line = ankle.subtract(hip);
        const wanted = line.length();
        if (wanted > full + 0.02) say(`jambe ${s} trop courte de`, t, wanted - full);
        const span = Math.min(wanted, full);
        const along = line.normalizeToNew();
        const near = (leg.thigh ** 2 - leg.shin ** 2 + span * span) / (2 * span);
        const mid = Quaternion.Slerp(placed.get('hips').q, way, 0.6);
        const pole = turned(new Vector3(SIDE[i] * 0.12, 0, 1), mid);
        const bend = pole.subtract(along.scale(Vector3.Dot(pole, along))).normalize();
        const knee = hip.add(along.scale(near)).add(bend.scale(Math.sqrt(Math.max(0, leg.thigh ** 2 - near * near))));
        const end = hip.add(along.scale(span));
        const thigh = frame(knee.subtract(hip), bend).multiply(leg.thighRest), shin = frame(end.subtract(knee), bend).multiply(leg.shinRest);
        const footTurn = foot.multiply(leg.footRest);
        turns.set(`upperleg.${s}`, inverse(placed.get('hips').q).multiply(thigh));
        turns.set(`lowerleg.${s}`, inverse(thigh).multiply(shin));
        turns.set(`foot.${s}`, inverse(shin).multiply(footTurn));
        turns.set(`toes.${s}`, inverse(footTurn).multiply(way.multiply(Quaternion.RotationAxis(new Vector3(1, 0, 0), pitch * RAD)).multiply(leg.toesRest)));
      }
    }

    for (const [bone, q] of turns) if (!/IK|control|^root$|^eye/.test(bone) && (body.legs && feet[0].length || !/leg|foot|toes/.test(bone))) track(bone, q);
    hipsTrack.push(hips.x, hips.y - body.lift, hips.z);
    const final = body.solve(turns, hips);
    path.push({ t, dbg: { ...main[f], shoulder: placed.get("upperarm.r").p, line: main[f].solved.end.subtract(placed.get("upperarm.r").p) }, dbgL: other[f] && { ...other[f], line: other[f].solved.end.subtract(placed.get("upperarm.l").p) }, dbg2: Vector3.Distance(placed.get("upperarm.l").p, left?.solved.end ?? Vector3.Zero()), grip: final.get('handslot.r').p, dir: turned(Vector3.Up(), final.get('handslot.r').q), chest: final.get('chest').p, hips: hips.clone(), pose });
  });
  for (const [what, { t, amount }] of warn) console.log(`  ${name} : ${what} ${amount.toFixed(2)} à ${t.toFixed(2)} s`);
  return { name, seconds, times, tracks, hips: Float32Array.from(hipsTrack), path };
}
