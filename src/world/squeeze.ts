import type { Engine } from '@babylonjs/core/Engines/engine';
import { InternalTextureSource, type InternalTexture } from '@babylonjs/core/Materials/Textures/internalTexture';

/**
 * Tasse les images sur la carte graphique : quatre fois moins de mémoire, à qualité presque égale.
 *
 * Un WebP est léger à télécharger, mais redevient quatre octets par point une fois envoyé. Ici, la carte graphique
 * recompresse elle-même chaque image au chargement : BC7 sur ordinateur, ASTC sur téléphone, un octet par point.
 * Ni fichier en plus, ni décodeur. Si l'appareil ne connaît aucun des deux formats, on garde les images d'origine.
 */

const VERTEX = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

/** Lit un carré de 4 × 4 points et trouve la droite de couleurs qui le résume. */
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D source; uniform int level; uniform bool curved; out uvec4 block;
vec4 px[16]; vec4 low, high; bool opaque;
void put(inout uvec4 b, uint value, int at, int size) {
  int w = at >> 5, s = at & 31; b[w] |= value << s; if (s + size > 32) b[w + 1] |= value >> (32 - s);
}
void fit() {
  ivec2 size = textureSize(source, level), origin = ivec2(gl_FragCoord.xy) * 4; vec4 mean = vec4(0.0); opaque = true;
  for (int i = 0; i < 16; i++) {
    vec4 c = texelFetch(source, min(origin + ivec2(i & 3, i >> 2), size - 1), level);
    // Une image « sRVB » est lue en lumière : on revient aux valeurs du fichier avant de compresser.
    if (curved) c.rgb = mix(c.rgb * 12.92, 1.055 * pow(max(c.rgb, 1e-6), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c.rgb));
    px[i] = clamp(c, 0.0, 1.0); mean += px[i]; if (px[i].a < 0.998) opaque = false;
  }
  mean /= 16.0;
  vec4 axis = vec4(0.0), a = vec4(1e9), b = vec4(-1e9); mat4 spread = mat4(0.0);
  for (int i = 0; i < 16; i++) { vec4 d = px[i] - mean; spread += outerProduct(d, d); a = min(a, px[i]); b = max(b, px[i]); }
  axis = b - a + 1e-5; for (int k = 0; k < 6; k++) { axis = spread * axis; float l = length(axis); axis = l > 1e-9 ? axis / l : vec4(0.5); }
  float from = 1e9, to = -1e9; for (int i = 0; i < 16; i++) { float t = dot(px[i] - mean, axis); from = min(from, t); to = max(to, t); }
  low = clamp(mean + axis * from, 0.0, 1.0); high = clamp(mean + axis * to, 0.0, 1.0); if (opaque) low.a = high.a = 1.0;
}
float place(int i, vec4 a, vec4 b) { vec4 d = b - a; float l = dot(d, d); return l < 1e-9 ? 0.0 : clamp(dot(px[i] - a, d) / l, 0.0, 1.0); }
`;

/** BC7, mode 6 : deux couleurs sur 7 bits et un bit commun, seize dosages. */
const BC7 = `${HEAD}
void end(vec4 c, out uvec4 q, out uint p) {
  vec4 v = c * 255.0; float best = 1e9;
  for (uint k = 0u; k < 2u; k++) { uvec4 t = uvec4(clamp(floor((v - float(k)) * 0.5 + 0.5), 0.0, 127.0)); vec4 e = vec4(t * 2u + k) - v; float w = dot(e, e) + (opaque && k == 0u ? 1e6 : 0.0); if (w < best) { best = w; q = t; p = k; } }
}
void main() {
  fit(); uvec4 q0, q1; uint p0, p1; end(low, q0, p0); end(high, q1, p1);
  vec4 a = vec4(q0 * 2u + p0) / 255.0, b = vec4(q1 * 2u + p1) / 255.0; uint steps[16];
  for (int i = 0; i < 16; i++) steps[i] = uint(place(i, a, b) * 15.0 + 0.5);
  if (steps[0] > 7u) { uvec4 q = q0; q0 = q1; q1 = q; uint p = p0; p0 = p1; p1 = p; for (int i = 0; i < 16; i++) steps[i] = 15u - steps[i]; }
  uvec4 o = uvec4(0u); put(o, 64u, 0, 7); int at = 7;
  for (int k = 0; k < 4; k++) { put(o, q0[k], at, 7); put(o, q1[k], at + 7, 7); at += 14; }
  put(o, p0, 63, 1); put(o, p1, 64, 1); put(o, steps[0], 65, 3); at = 68;
  for (int i = 1; i < 16; i++) { put(o, steps[i], at, 4); at += 4; }
  block = o;
}`;

/** ASTC 4 × 4 : huit dosages pour une case pleine, quatre si elle a de la transparence. */
const ASTC = `${HEAD}
void main() {
  fit(); uvec4 a = uvec4(low * 255.0 + 0.5), b = uvec4(high * 255.0 + 0.5); if (a.r + a.g + a.b > b.r + b.g + b.b) { uvec4 t = a; a = b; b = t; }
  vec4 from = vec4(a) / 255.0, to = vec4(b) / 255.0; uvec4 o = uvec4(0u); int bits = opaque ? 3 : 2, at = 17; float top = opaque ? 7.0 : 3.0;
  put(o, opaque ? 0x53u : 0x42u, 0, 11); put(o, opaque ? 8u : 12u, 13, 4);
  for (int k = 0; k < (opaque ? 3 : 4); k++) { put(o, a[k], at, 8); put(o, b[k], at + 8, 8); at += 16; }
  // Les dosages se lisent à l'envers, depuis la fin.
  for (int i = 0; i < 16; i++) { uint w = uint(place(i, from, to) * top + 0.5); for (int k = 0; k < bits; k++) put(o, (w >> k) & 1u, 127 - (i * bits + k), 1); }
  block = o;
}`;

interface Format {
  readonly name: 'BC7' | 'ASTC';
  readonly plain: number;
  readonly curved: number;
  readonly fragment: string;
}

function formatOf(gl: WebGL2RenderingContext): Format | null {
  const bc7 = gl.getExtension('EXT_texture_compression_bptc');
  if (bc7) return { name: 'BC7', plain: bc7.COMPRESSED_RGBA_BPTC_UNORM_EXT, curved: bc7.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT, fragment: BC7 };
  const astc = gl.getExtension('WEBGL_compressed_texture_astc');
  if (astc) return { name: 'ASTC', plain: astc.COMPRESSED_RGBA_ASTC_4x4_KHR, curved: astc.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR, fragment: ASTC };
  return null;
}

/** En dessous, l'image ne pèse rien. */
const SMALLEST = 256;

/** Images fixes, entières, dont les côtés se découpent en carrés de quatre. */
function fits(t: InternalTexture): boolean {
  if (!t.isReady || t.isCube || t.is3D || t.is2DArray || t.isMultiview || t.type > 0) return false;
  if (t.source !== InternalTextureSource.Url && t.source !== InternalTextureSource.Raw && t.source !== InternalTextureSource.Dynamic) return false;
  // Une image dessinée par le code peut l'être de nouveau : on ne touche qu'aux grandes, peintes une fois.
  if (t.source === InternalTextureSource.Dynamic && t.width < 1024) return false;
  return t.format === 5 && Math.min(t.width, t.height) >= SMALLEST && t.width % 4 === 0 && t.height % 4 === 0;
}

const done = new WeakSet<InternalTexture>();

/** Sans vraie carte graphique, le processeur défait ces images à chaque lecture : c'est soixante fois plus lent. On n'y touche pas. */
const SOFTWARE = /swiftshader|llvmpipe|softpipe|basic render/i;

/** Tasse toutes les images du moteur qui s'y prêtent. Au chargement seulement. Rend les octets gagnés. `anyway` : même sans carte graphique, pour mesurer. */
export function squeeze(engine: Engine, anyway = false): number {
  const gl = engine._gl as WebGL2RenderingContext;
  if (engine.webGLVersion < 2 || (!anyway && SOFTWARE.test(engine.getGlInfo().renderer))) return 0;
  const format = formatOf(gl), list = engine.getLoadedTexturesCache().filter(t => !done.has(t) && fits(t));
  if (!format || !list.length || !gl.getExtension('EXT_color_buffer_float')) return 0;

  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  };
  const program = gl.createProgram(), parts = [compile(gl.VERTEX_SHADER, VERTEX), compile(gl.FRAGMENT_SHADER, format.fragment)];
  for (const part of parts) gl.attachShader(program, part);
  gl.linkProgram(program);
  for (const part of parts) gl.deleteShader(part);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('Images non tassées', gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return 0;
  }
  const where = { source: gl.getUniformLocation(program, 'source'), level: gl.getUniformLocation(program, 'level'), curved: gl.getUniformLocation(program, 'curved') };
  const frame = gl.createFramebuffer(), ferry = gl.createBuffer(), corners = gl.createVertexArray();
  engine.wipeCaches(true);
  gl.useProgram(program);
  gl.bindVertexArray(corners);
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  for (const off of [gl.BLEND, gl.DEPTH_TEST, gl.CULL_FACE, gl.SCISSOR_TEST, gl.STENCIL_TEST]) gl.disable(off);
  gl.colorMask(true, true, true, true);
  gl.activeTexture(gl.TEXTURE0);
  gl.uniform1i(where.source, 0);
  let saved = 0;
  for (const texture of list) {
    const { width, height } = texture, hardware = texture._hardwareTexture!, from = hardware.underlyingResource as WebGLTexture;
    const levels = texture.generateMipMaps ? Math.floor(Math.log2(Math.max(width, height))) + 1 : 1, curved = texture._useSRGBBuffer, kind = curved ? format.curved : format.plain;
    const board = gl.createTexture(), to = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, board);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, width / 4, height / 4);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, board, 0);
    gl.bindTexture(gl.TEXTURE_2D, to);
    gl.texStorage2D(gl.TEXTURE_2D, levels, kind, width, height);
    gl.uniform1i(where.curved, curved ? 1 : 0);
    let bytes = 0;
    for (let level = 0; level < levels; level++) {
      const w = Math.max(1, width >> level), h = Math.max(1, height >> level), across = Math.ceil(w / 4), up = Math.ceil(h / 4), size = across * up * 16;
      gl.bindTexture(gl.TEXTURE_2D, from);
      gl.uniform1i(where.level, level);
      gl.viewport(0, 0, across, up);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      // Les cases passent d'une image à l'autre sans quitter la carte graphique.
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, ferry);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, size, gl.STREAM_COPY);
      gl.readPixels(0, 0, across, up, gl.RGBA_INTEGER, gl.UNSIGNED_INT, 0);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, ferry);
      gl.bindTexture(gl.TEXTURE_2D, to);
      gl.compressedTexSubImage2D(gl.TEXTURE_2D, level, 0, 0, w, h, kind, size, 0);
      gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
      bytes += size;
    }
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.deleteTexture(board);
    hardware.set(to);
    gl.deleteTexture(from);
    done.add(texture);
    // Le moteur doit reposer ses réglages : répétition, lissage, netteté de biais.
    texture._cachedWrapU = texture._cachedWrapV = texture._cachedAnisotropicFilteringLevel = null;
    saved += width * height * 4 * (levels > 1 ? 4 / 3 : 1) - bytes;
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindVertexArray(null);
  gl.deleteFramebuffer(frame);
  gl.deleteBuffer(ferry);
  gl.deleteVertexArray(corners);
  gl.deleteProgram(program);
  engine.wipeCaches(true);
  for (const texture of list) engine.updateTextureSamplingMode(texture.samplingMode, texture);
  return saved;
}
