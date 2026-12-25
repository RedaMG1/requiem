// Mesure les gestes forgés : où est la lame à chaque coup, et ce qui casserait l'illusion.
// Usage : node scripts/gestes/mesures.mjs boss [Taillade ...]
import { readFileSync } from 'node:fs';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { BODIES } from './corps.mjs';
import { Body, forge, RATE } from './forge.mjs';
import { reader } from './greffe.mjs';

const [model, ...names] = process.argv.slice(2);
const { moves, options, blade, prey } = BODIES[model];
const doc = await (await reader()).readBinary(new Uint8Array(readFileSync(`public/assets/${model}.glb`)));
const body = new Body(doc.getRoot(), options);
const degrees = (a, b) => (2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(a, b)))) * 180) / Math.PI;
for (const move of moves) {
  if (names.length && !names.includes(move.name)) continue;
  const { path, tracks } = forge(body, move);
  // Entre deux images, le jeu mélange : on mesure ce qu'il montre.
  const at = t => {
    const f = Math.min(path.length - 2, Math.floor(t * RATE)), k = Math.min(1, t * RATE - f);
    return { grip: Vector3.Lerp(path[f].grip, path[f + 1].grip, k), dir: Vector3.Lerp(path[f].dir, path[f + 1].dir, k).normalize() };
  };
  const tip = p => p.grip.add(p.dir.scale(blade.tip));
  for (const hit of move.hits ?? []) {
    const p = at(hit);
    const far = move.reach ?? prey.far;
    let best = { d: Infinity };
    for (let s = blade.from; s <= blade.tip; s += 0.02) {
      const q = p.grip.add(p.dir.scale(s));
      const d = Math.hypot(q.x, q.z - far, Math.max(0, q.y - prey.high, prey.low - q.y));
      if (d < best.d) best = { d, share: s / blade.tip, y: q.y };
    }
    const [a, b] = [tip(at(hit - 0.034)), tip(at(hit + 0.034))];
    const speed = b.subtract(a).scale(1 / 0.068);
    console.log(`${move.name} ${hit} s : proie à ${best.d.toFixed(2)} de la lame (${Math.round(best.share * 100)} %, hauteur ${best.y?.toFixed(2)}), pointe ${tip(p).asArray().map(x => x.toFixed(2))}, vitesse ${speed.asArray().map(x => x.toFixed(0))}`);
  }
  let worst = { a: 0 }, jerk = { a: 0 };
  for (const [bone, turns] of tracks) for (let f = 1; f < turns.length; f++) {
    const a = degrees(turns[f - 1], turns[f]);
    if (a > worst.a) worst = { a, bone, t: f / RATE };
    if (f > 1) { const b = Math.abs(a - degrees(turns[f - 2], turns[f - 1])); if (b > jerk.a) jerk = { a: b, bone, t: f / RATE }; }
  }
  const low = path.reduce((a, p) => (tip(p).y < a.y ? { y: tip(p).y, t: p.t } : a), { y: 9 });
  console.log(`${move.name} : au plus vif ${worst.a.toFixed(0)}° par image (${worst.bone}, ${worst.t?.toFixed(2)} s), à-coup ${jerk.a.toFixed(0)}° (${jerk.bone}, ${jerk.t?.toFixed(2)} s), pointe au plus bas ${low.y.toFixed(2)} à ${low.t?.toFixed(2)} s`);
}
