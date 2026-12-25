import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import type { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';

const VERTEX = `precision highp float;
attribute vec3 position; uniform mat4 viewProjection; uniform vec3 eye; varying vec3 vDir;
void main() { vDir = position; gl_Position = viewProjection * vec4(position * 20.0 + eye, 1.0); gl_Position.z = gl_Position.w * 0.99998; }`;

/** Dégradé, nuages, soleil ou lune, étoiles. Les quatre heures n'en font qu'un seul programme. */
const FRAGMENT = `precision highp float;
varying vec3 vDir;
uniform sampler2D noise; uniform float time;
uniform vec3 top; uniform vec3 low; uniform vec3 aim; uniform vec3 halo; uniform vec3 lit; uniform vec3 dark; uniform vec4 disc; uniform vec4 cloud;
void main() {
  vec3 d = normalize(vDir); float h = max(d.y, 0.0), near = max(dot(d, aim), 0.0);
  vec3 c = mix(low, top, pow(h, 0.55));
  c += halo * (pow(near, 6.0) * 0.32 + pow(near, 42.0) * 0.6);
  vec2 p = d.xz / (h + 0.16) * cloud.w;
  vec2 drift = vec2(time * 0.0016, time * 0.0007);
  float a = texture2D(noise, p * 0.31 + drift).r, b = texture2D(noise, p * 0.83 - drift * 1.4 + 0.37).g, e = texture2D(noise, p * 2.3 + drift * 2.0).b;
  float body = a * 0.55 + b * 0.3 + e * 0.17, cover = smoothstep(cloud.x, cloud.x + cloud.y, body) * smoothstep(0.015, 0.16, h) * cloud.z;
  // Étoiles, puis astre, puis nuages par-dessus.
  vec2 g = floor(d.xz / (d.y + 0.35) * 330.0); float s = fract(sin(dot(g, vec2(12.98, 78.23))) * 43758.5);
  c += vec3(0.55, 0.65, 0.8) * step(0.9975, s) * disc.w * smoothstep(0.08, 0.4, d.y) * (0.4 + 0.6 * fract(s * 977.0));
  float moon = smoothstep(disc.x, disc.x + disc.y, dot(d, aim));
  vec3 across = normalize(cross(aim, vec3(0.0, 1.0, 0.0))), up = cross(across, aim); vec2 q = vec2(dot(d, across), dot(d, up)) / sqrt(max(1.0 - disc.x * disc.x, 0.00001));
  float seas = smoothstep(0.35, 0.75, texture2D(noise, q * 0.16 + 0.3).r);
  c = mix(c, halo * disc.z * (1.0 - 0.42 * seas), moon * (1.0 - cover * 0.75));
  float edge = clamp((texture2D(noise, p * 0.31 + drift + aim.xz * 0.035).r - a) * 3.0 + 0.5, 0.0, 1.0);
  vec3 cloudy = mix(dark, lit, edge * 0.65 + pow(near, 3.0) * 0.5);
  c = mix(c, cloudy + halo * pow(near, 14.0) * 0.35, cover * 0.86);
  gl_FragColor = vec4(c, 1.0);
}`;

export function createSky(scene: Scene, noise: Texture): { mesh: Mesh; material: ShaderMaterial } {
  const mesh = CreateSphere('house-sky', { diameter: 2, segments: 12, sideOrientation: Mesh.BACKSIDE }, scene);
  const material = new ShaderMaterial('house-sky', scene, { vertexSource: VERTEX, fragmentSource: FRAGMENT }, {
    attributes: ['position'], uniforms: ['viewProjection', 'eye', 'time', 'top', 'low', 'aim', 'halo', 'lit', 'dark', 'disc', 'cloud'], samplers: ['noise'],
  });
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.setTexture('noise', noise);
  mesh.material = material;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.freezeWorldMatrix();
  return { mesh, material };
}
