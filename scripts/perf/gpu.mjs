// Compte ce que la page garde sur la carte graphique, en écoutant chaque ordre WebGL. À injecter avant le chargement.
// Une estimation : images et tampons à leur taille exacte, sans ce que le pilote ajoute.
export function watchGpu() {
  const G = WebGL2RenderingContext.prototype, textures = new Map(), buffers = new Map(), targets = new Map(), units = new Map();
  let unit = 0, target = null;
  const bound = new Map(), sum = map => { let s = 0; for (const v of map.values()) s += v.bytes; return s; };
  const wrap = (name, before) => { const real = G[name]; G[name] = function (...a) { before.call(this, ...a); return real.apply(this, a); }; };
  const BYTES = f => ({ 0x8814: 16, 0x881a: 8, 0x8d88: 16, 0x8d76: 16, 0x822d: 2, 0x822e: 4, 0x822b: 2, 0x822f: 4, 0x8230: 8, 0x8229: 1, 0x81a5: 2, 0x81a6: 4, 0x8cac: 4, 0x88f0: 4, 0x8cad: 8, 0x8c3a: 4, 0x1909: 1, 0x1903: 1 })[f] ?? 4;
  // Compressés : octets par bloc de 4 × 4.
  const BLOCK = f => (f === 0x83f0 || f === 0x83f1 || f === 0x8c4c || f === 0x8c4d || f === 0x9274 || f === 0x9275 || f === 0x8dbb ? 8 : 16);
  const slot = t => (t >= 0x8515 && t <= 0x851a ? 0x8513 : t), here = t => units.get(`${unit}:${slot(t)}`);
  const put = (t, key, bytes) => { const tex = here(t); if (!tex) return; const e = textures.get(tex) ?? { bytes: 0, levels: new Map(), w: 0, h: 0 }; e.bytes += bytes - (e.levels.get(key) ?? 0); e.levels.set(key, bytes); textures.set(tex, e); return e; };
  wrap('activeTexture', u => { unit = u; });
  wrap('bindTexture', (t, tex) => { units.set(`${unit}:${t}`, tex); });
  const packed = f => (f >= 0x83f0 && f <= 0x83f3) || (f >= 0x8c4c && f <= 0x8c4f) || (f >= 0x8e8c && f <= 0x8e8f) || (f >= 0x9270 && f <= 0x9279) || (f >= 0x93b0 && f <= 0x93dd);
  wrap('texStorage2D', (t, levels, f, w, h) => { let s = 0; for (let i = 0; i < levels; i++) { const a = Math.max(1, w >> i), b = Math.max(1, h >> i); s += packed(f) ? Math.ceil(a / 4) * Math.ceil(b / 4) * BLOCK(f) : a * b * BYTES(f); } const e = put(t, 'all', s * (t === 0x8513 ? 6 : 1)); if (e) Object.assign(e, { w, h, f, fixed: true }); });
  wrap('texImage2D', (t, level, f, w, h, ...rest) => { if (typeof h !== 'number' || rest.length < 3) { const s = rest.at(-1) ?? h; if (typeof w === 'number' && s?.width) { h = s.height; w = s.width; } else return; } const e = put(t, `${t}:${level}`, w * h * BYTES(f)); if (e && level === 0) Object.assign(e, { w, h, f }); });
  wrap('compressedTexImage2D', (t, level, f, w, h) => { const e = put(t, `${t}:${level}`, Math.ceil(w / 4) * Math.ceil(h / 4) * BLOCK(f)); if (e && level === 0) Object.assign(e, { w, h, f }); });
  wrap('generateMipmap', t => { const e = textures.get(here(t)); if (e && !e.fixed && !e.mipped) { e.mipped = true; e.bytes *= 4 / 3; } });
  wrap('deleteTexture', t => { textures.delete(t); });
  wrap('bindBuffer', (t, b) => { bound.set(t, b); });
  wrap('bufferData', (t, data) => { const b = bound.get(t); if (b) buffers.set(b, { bytes: typeof data === 'number' ? data : data?.byteLength ?? 0 }); });
  wrap('deleteBuffer', b => { buffers.delete(b); });
  wrap('bindRenderbuffer', (_, r) => { target = r; });
  wrap('renderbufferStorage', (_, f, w, h) => { targets.set(target, { bytes: w * h * BYTES(f) }); });
  wrap('renderbufferStorageMultisample', (_, n, f, w, h) => { targets.set(target, { bytes: w * h * BYTES(f) * Math.max(1, n) }); });
  wrap('deleteRenderbuffer', r => { targets.delete(r); });
  const MB = 1048576;
  window.gpu = {
    now: () => ({ textures: +(sum(textures) / MB).toFixed(1), buffers: +(sum(buffers) / MB).toFixed(2), targets: +(sum(targets) / MB).toFixed(1), total: +((sum(textures) + sum(buffers) + sum(targets)) / MB).toFixed(1), images: textures.size, tampons: buffers.size }),
    list: () => [...textures.values()].sort((a, b) => b.bytes - a.bytes).map(e => `${(e.bytes / MB).toFixed(1)} Mo ${e.w}×${e.h} ${(e.f ?? 0).toString(16)}`),
  };
}
export const CHROME = { executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--expose-gc', '--enable-precise-memory-info'] };
