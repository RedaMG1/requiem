// Lisse la peau des paupières : pliée quand l'œil est ouvert, elle s'étire d'un coup quand il se ferme, et la moindre rougeur, le moindre pore devient une bande.
// Usage : node scripts/humains/lids.mjs [brother sister mother]   (après pack.mjs, sur public/assets)
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.WARN)).registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const who = process.argv.slice(2);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Flou en boîte, trois passes : assez près d'une cloche. `n` voies. */
function blur(data, W, H, n, r) {
  let from = Float32Array.from(data), to = new Float32Array(data.length);
  const pass = (count, length, step, jump) => {
    for (let line = 0; line < count; line++) for (let c = 0; c < n; c++) {
      const at = i => from[(line * jump + Math.min(length - 1, Math.max(0, i)) * step) * n + c];
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += at(i);
      for (let i = 0; i < length; i++) { to[(line * jump + i * step) * n + c] = sum / (2 * r + 1); sum += at(i + r + 1) - at(i - r); }
    }
    [from, to] = [to, from];
  };
  for (let k = 0; k < 3; k++) { pass(H, W, 1, W); pass(W, H, W, 1); }
  return from;
}

for (const name of who.length ? who : ['brother', 'sister', 'mother']) {
  const file = `public/assets/${name}.glb`, doc = await io.read(file);
  const mesh = doc.getRoot().listMeshes().find(m => (m.getExtras().targetNames ?? []).some(t => /blink/.test(t)));
  const index = mesh.getExtras().targetNames.findIndex(t => /blink/.test(t));
  const prim = mesh.listPrimitives()[0], target = prim.listTargets()[index].getAttribute('POSITION'), uv = prim.getAttribute('TEXCOORD_0'), indices = prim.getIndices().getArray();
  const moved = Array.from({ length: target.getCount() }, (_, i) => Math.hypot(...target.getElement(i, [])));
  const most = Math.max(...moved), weight = moved.map(m => smooth(0.1, 0.4, m / most));
  const material = prim.getMaterial();
  const paint = async (texture, quality, edit) => {
    const { data, info: { width: W, height: H } } = await sharp(texture.getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    // Où est la paupière dans l'image, et où est le reste de la peau.
    const lid = new Float32Array(W * H), skin = new Float32Array(W * H);
    for (let t = 0; t < indices.length; t += 3) {
      const v = [0, 1, 2].map(k => indices[t + k]), [a, b, c] = v.map(i => { const [x, y] = uv.getElement(i, []); return [x * W, y * H]; });
      const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
      if (Math.abs(area) < 1e-6) continue;
      for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]) - 1)); y <= Math.min(H - 1, Math.max(a[1], b[1], c[1]) + 1); y++) for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]) - 1)); x <= Math.min(W - 1, Math.max(a[0], b[0], c[0]) + 1); x++) {
        const px = x + 0.5, py = y + 0.5;
        const p = ((b[0] - px) * (c[1] - py) - (c[0] - px) * (b[1] - py)) / area, q = ((c[0] - px) * (a[1] - py) - (a[0] - px) * (c[1] - py)) / area, r = 1 - p - q;
        if (Math.min(p, q, r) < -0.35) continue;
        const w = Math.min(1, Math.max(0, p * weight[v[0]] + q * weight[v[1]] + r * weight[v[2]]));
        lid[y * W + x] = Math.max(lid[y * W + x], w);
        skin[y * W + x] = 1;
      }
    }
    edit(data, W, H, lid, skin);
    texture.setImage(await sharp(data, { raw: { width: W, height: H, channels: 3 } }).webp({ quality, effort: 6 }).toBuffer()).setMimeType('image/webp');
    return lid.reduce((n, w) => n + (w > 0.5), 0);
  };
  const count = await paint(material.getBaseColorTexture(), 93, (data, W, H, lid, skin) => {
    // La couleur vient de la peau tout autour, un rien plus chaude.
    const known = new Float32Array(W * H * 4);
    for (let i = 0; i < W * H; i++) {
      const k = skin[i] * (lid[i] < 0.04 ? 1 : 0);
      for (let c = 0; c < 3; c++) known[i * 4 + c] = data[i * 3 + c] * k;
      known[i * 4 + 3] = k;
    }
    const around = blur(known, W, H, 4, Math.round(W / 34));
    const tint = [0.965, 0.925, 0.92];
    for (let i = 0; i < W * H; i++) if (lid[i] > 0 && around[i * 4 + 3] > 1e-3) for (let c = 0; c < 3; c++) data[i * 3 + c] += (around[i * 4 + c] / around[i * 4 + 3] * tint[c] - data[i * 3 + c]) * lid[i] * 0.88;
  });
  await paint(material.getNormalTexture(), 94, (data, W, H, lid) => {
    for (let i = 0; i < W * H; i++) for (let c = 0; c < 3; c++) data[i * 3 + c] += ([128, 128, 255][c] - data[i * 3 + c]) * lid[i] * 0.95;
  });
  // L'ombre peinte au fond du pli n'a plus lieu d'être quand la paupière est à plat.
  await paint(material.getOcclusionTexture() ?? material.getMetallicRoughnessTexture(), 86, (data, W, H, lid) => {
    for (let i = 0; i < W * H; i++) data[i * 3] += (242 - data[i * 3]) * lid[i];
  });
  const shade = prim.getAttribute('COLOR_0');
  if (shade) {
    const one = shade.getElement(0, []);
    for (let i = 0; i < weight.length; i++) if (weight[i] > 0) shade.setElement(i, shade.getElement(i, one).map((c, k) => (k < 3 ? c + (Math.max(c, 0.92) - c) * weight[i] : c)));
  }
  await io.write(file, doc);
  console.log(name, count, 'points de paupière');
}
