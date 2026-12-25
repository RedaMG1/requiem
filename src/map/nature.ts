// @ts-nocheck
import { Constants } from '@babylonjs/core/Engines/constants';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';

const VERT = `precision highp float; attribute vec3 position; uniform mat4 world; uniform mat4 viewProjection; varying vec3 vWorld;
void main() { vec4 p = world * vec4(position, 1.0); vWorld = p.xyz; gl_Position = viewProjection * p; }`;

/** Nappes de brume basse, sur tout le lieu. */
export function createHaze(scene, noise) {
  const layers = [0.25, 0.7, 1.25].map(y => { const g = CreateGround('haze', { width: 150, height: 190 }, scene); g.position.set(0, y, -30); return g; });
  const mesh = Mesh.MergeMeshes(layers, true);
  const m = new ShaderMaterial('haze', scene, { vertexSource: VERT, fragmentSource: `precision highp float; varying vec3 vWorld; uniform sampler2D noise; uniform float time; uniform vec3 eye;
void main() {
  vec2 p = vWorld.xz * 0.035; float a = texture2D(noise, p + vec2(time * 0.008, time * 0.005)).r; float b = texture2D(noise, p * 2.6 - vec2(time * 0.011, -time * 0.004) + vWorld.y).g;
  float density = smoothstep(0.42, 0.95, a * 0.62 + b * 0.5); float reach = distance(vWorld, eye);
  float fade = smoothstep(2.0, 9.0, reach) * (1.0 - smoothstep(38.0, 75.0, reach));
  float grave = smoothstep(18.0, 26.0, vWorld.x) * smoothstep(-27.0, -32.0, vWorld.z) * smoothstep(-62.0, -56.0, vWorld.z);
  float sea = smoothstep(8.0, 18.0, vWorld.z);
  gl_FragColor = vec4(vec3(0.085, 0.115, 0.16) * density * fade * (0.36 + 0.9 * grave - 0.2 * sea), 1.0); }` }, { attributes: ['position'], uniforms: ['world', 'viewProjection', 'time', 'eye'], samplers: ['noise'], needAlphaBlending: true });
  m.alphaMode = Constants.ALPHA_ADD; m.backFaceCulling = false; m.disableDepthWrite = true; m.setTexture('noise', noise);
  mesh.material = m; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; mesh.freezeWorldMatrix();
  return { mesh, setEnabled: on => mesh.setEnabled(on), update(eye, t) { m.setFloat('time', t); m.setVector3('eye', eye); } };
}
