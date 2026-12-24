import { Constants } from '@babylonjs/core/Engines/constants';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Vector2, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import '@babylonjs/core/Shaders/ShadersInclude/instancesDeclaration';
import '@babylonjs/core/Shaders/ShadersInclude/instancesVertex';
import type { Scene } from '@babylonjs/core/scene';
import type { Device } from '../input/input';
import type { Ring } from './focus';

export interface TimingRing {
  /** Affiche le cercle sur ces points, ou le cache. `armed` : l'appui est déjà fait. */
  show(ring: Ring | null, points: readonly Vector3[], armed: boolean, device: Device): void;
  update(dtMs: number): void;
  clear(): void;
}

/** Lettre au centre du cercle. Une image de 5 × 2 cases : clavier, puis manette. La dernière case porte les deux touches, quand on a le choix. */
const GLYPHS: Record<Exclude<Device, 'touch'>, Record<Ring['tone'], string>> = {
  keyboard: { parry: 'F', dodge: 'D', jump: '␣', strike: 'F' },
  gamepad: { parry: 'RB', dodge: 'B', jump: 'A', strike: 'A' },
};
const TONES: readonly Ring['tone'][] = ['parry', 'dodge', 'jump', 'strike'];
const EITHER = TONES.length;
const CELL = 128;
export const TONE_COLOR: Record<Ring['tone'], Color3> = {
  parry: new Color3(1, 0.66, 0.2),
  dodge: new Color3(0.42, 0.74, 1),
  jump: new Color3(1, 0.32, 0.12),
  strike: new Color3(1, 0.9, 0.7),
};

const VERTEX = `
precision highp float;
attribute vec3 position; attribute vec2 uv;
uniform mat4 viewProjection; uniform vec3 right; uniform vec3 up; uniform float size;
varying vec2 vUV;
#include<instancesDeclaration>
void main() {
  #include<instancesVertex>
  vec3 center = (finalWorld * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vUV = position.xy * 2.0;
  gl_Position = viewProjection * vec4(center + (right * position.x + up * position.y) * size, 1.0);
}`;

const FRAGMENT = `
precision highp float;
varying vec2 vUV;
uniform sampler2D glyphs;
uniform vec3 color; uniform float dim; uniform float ring; uniform float open; uniform float shown; uniform float hit; uniform vec2 cell; uniform float hasGlyph;
const float SPAN = 3.6;
float line(float d, float at, float width) { return 1.0 - smoothstep(width * 0.55, width, abs(d - at)); }
void main() {
  float d = length(vUV) * SPAN;
  float target = line(d, 1.0, 0.055);
  float moving = line(d, ring, 0.05 + 0.07 * open);
  float halo = exp(-pow((d - ring) * 3.2, 2.0)) * 0.35 + exp(-pow((d - 1.0) * 3.0, 2.0)) * open * 0.55;
  float disc = (1.0 - smoothstep(0.93, 1.0, d));
  float burst = line(d, 1.0 + hit * 1.9, 0.10) * (1.0 - hit) * step(0.001, hit);
  vec3 glow = color * (target * (0.8 + open * 1.2) + moving * (1.3 + open * 1.6) + halo + burst * 2.4) + vec3(1.0) * open * (target + moving) * 0.55;
  float dark = max(disc * 0.42, max(line(d, 1.0, 0.12), line(d, ring, 0.14)) * 0.5);
  vec2 letters = vec2(0.0);
  if (hasGlyph > 0.5) {
    vec2 g = vUV * SPAN / 1.35 * 0.5 + 0.5;
    if (g.x > 0.0 && g.x < 1.0 && g.y > 0.0 && g.y < 1.0) letters = texture2D(glyphs, (cell + g) * vec2(0.2, 0.5)).rg;
  }
  // Rouge : la lettre ordinaire. Vert : celle de l'esquive, en bleu.
  float letter = max(letters.r, letters.g);
  glow += (vec3(1.0, 0.95, 0.86) * letters.r + vec3(0.5, 0.8, 1.0) * letters.g) * (0.85 + open);
  glow *= dim;
  float alpha = clamp(max(dark, max(letter, max(target, moving))), 0.0, 1.0) * shown;
  if (hit > 0.0) { glow = color * burst * 3.0; alpha = burst * (1.0 - hit); }
  // Mélange prémultiplié : le halo s'ajoute, le fond sombre couvre.
  gl_FragColor = vec4(glow * shown, alpha);
}`;

/** Le cercle cible fait cette part de la hauteur de l'écran, quelle que soit la distance. */
const SCREEN_SHARE = 0.13;
const SPAN = 3.6;
const HIT_MS = 260;

export function createTimingRing(scene: Scene): TimingRing {
  const glyphs = new DynamicTexture('glyphs', { width: 5 * CELL, height: 2 * CELL }, scene, true);
  const ctx = glyphs.getContext() as unknown as CanvasRenderingContext2D;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 5 * CELL, 2 * CELL);
  ctx.fillStyle = ctx.strokeStyle = '#f00';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  (['keyboard', 'gamepad'] as const).forEach((device, row) => {
    TONES.forEach((tone, column) => {
      const text = GLYPHS[device][tone];
      const x = (column + 0.5) * CELL, y = row * CELL + 66;
      if (text === '␣') {
        ctx.lineWidth = 12;
        ctx.beginPath();
        ctx.moveTo(x - 36, y - 6);
        ctx.lineTo(x - 36, y + 18);
        ctx.lineTo(x + 36, y + 18);
        ctx.lineTo(x + 36, y - 6);
        ctx.stroke();
        return;
      }
      ctx.font = `700 ${text.length > 1 ? 64 : 88}px 'Alegreya Sans', sans-serif`;
      ctx.fillText(text, x, y);
    });
    const { parry, dodge } = GLYPHS[device];
    ctx.font = `700 ${parry.length > 1 ? 46 : 66}px 'Alegreya Sans', sans-serif`;
    const gap = parry.length > 1 ? 32 : 27;
    ctx.fillText(parry, (EITHER + 0.5) * CELL - gap, row * CELL + 66);
    ctx.fillStyle = '#0f0';
    ctx.fillText(dodge, (EITHER + 0.5) * CELL + gap, row * CELL + 66);
    ctx.fillStyle = '#f00';
  });
  glyphs.update(true);

  const mesh = CreatePlane('ring', { size: 1 }, scene);
  const material = new ShaderMaterial('ring', scene, { vertexSource: VERTEX, fragmentSource: FRAGMENT }, {
    attributes: ['position', 'uv'],
    uniforms: ['world', 'viewProjection', 'right', 'up', 'size', 'color', 'dim', 'ring', 'open', 'shown', 'hit', 'cell', 'hasGlyph'],
    samplers: ['glyphs'],
    needAlphaBlending: true,
  });
  material.alphaMode = Constants.ALPHA_PREMULTIPLIED;
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.depthFunction = Constants.ALWAYS;
  material.setTexture('glyphs', glyphs);
  mesh.material = material;
  // Dessiné après tout le reste : ni un voile ni une robe ne doit cacher le bon moment.
  mesh.renderingGroupId = 1;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.isPickable = false;
  const matrices = new Float32Array(3 * 16);
  for (let i = 0; i < 3; i++) Matrix.IdentityReadOnly.copyToArray(matrices, i * 16);
  mesh.thinInstanceSetBuffer('matrix', matrices, 16, false);
  mesh.setEnabled(false);

  let current: Ring | null = null;
  let shown = 0;
  let hitAge = Infinity;
  let wasArmed = false;
  const right = new Vector3();
  const up = new Vector3();
  const cell = new Vector2();

  return {
    show(ring, points, armed, device) {
      if (armed && !wasArmed && current) hitAge = 0;
      wasArmed = armed;
      current = armed ? null : ring;
      if (!ring) return;
      const count = Math.min(3, points.length);
      for (let i = 0; i < count; i++) matrices.set([points[i]!.x, points[i]!.y, points[i]!.z], i * 16 + 12);
      mesh.thinInstanceCount = count;
      mesh.thinInstanceBufferUpdated('matrix');
      material.setColor3('color', TONE_COLOR[ring.tone]);
      material.setFloat('ring', ring.size);
      material.setFloat('open', ring.open ? 1 : 0);
      material.setFloat('dim', ring.blocked ? 0.35 : 1);
      material.setVector2('cell', cell.set(ring.either ? EITHER : TONES.indexOf(ring.tone), device === 'gamepad' ? 0 : 1));
      material.setFloat('hasGlyph', device === 'touch' ? 0 : 1);
    },
    update(dtMs) {
      hitAge += dtMs;
      const bursting = hitAge < HIT_MS;
      shown = current ? Math.min(1, shown + dtMs / 90) : 0;
      mesh.setEnabled(shown > 0 || bursting);
      if (shown <= 0 && !bursting) return;
      const camera = scene.activeCamera!;
      camera.getDirectionToRef(Vector3.RightReadOnly, right);
      camera.getDirectionToRef(Vector3.UpReadOnly, up);
      const distance = Math.hypot(matrices[12]! - camera.position.x, matrices[13]! - camera.position.y, matrices[14]! - camera.position.z);
      material.setVector3('right', right);
      material.setVector3('up', up);
      material.setFloat('size', distance * Math.tan(camera.fov / 2) * 2 * SCREEN_SHARE * SPAN);
      material.setFloat('shown', current ? shown : 1);
      material.setFloat('hit', current ? 0 : hitAge / HIT_MS);
    },
    clear() {
      current = null;
      hitAge = Infinity;
      wasArmed = false;
    },
  };
}
