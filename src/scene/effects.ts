import { Constants } from '@babylonjs/core/Engines/constants';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem';
import '@babylonjs/core/Particles/particleSystemComponent';
import type { Scene } from '@babylonjs/core/scene';
import type { ActorId, HeroId } from '../core/types';
import { tuning } from '../data/tuning';
import { createFlames } from './candles';
import type { SceneRig } from './engine';

export interface Effects {
  /** Gerbe d'étincelles d'un choc de lames. */
  sparks(on: ActorId): void;
  flash(on: ActorId, size: number): void;
  /** Poussière soulevée par une esquive ou un saut. */
  gust(on: HeroId): void;
  /** Lueurs qui montent : soin et relèvement. */
  motes(on: HeroId): void;
  burst(on: ActorId, kind: 'blood' | 'ember'): void;
  /** Braise lancée vers le boss, qui arrive après `ms`. */
  bolt(from: HeroId, ms: number): void;
  /** Le sol rougeoie sous le boss, jusqu'au coup qui part dans `ms`. */
  charge(ms: number): void;
  /** L'onde part du boss et atteint les héros après `ms`. */
  wave(ms: number): void;
  setMarks(count: number): void;
  update(dtMs: number, nowMs: number): void;
  clear(): void;
}

const GROUND_SIZE = 40;

const GROUND_VERTEX = `
precision highp float;
attribute vec3 position;
uniform mat4 world; uniform mat4 viewProjection;
varying vec2 vPos;
void main() { vPos = position.xz; gl_Position = viewProjection * world * vec4(position, 1.0); }`;

const GROUND_FRAGMENT = `
precision highp float;
varying vec2 vPos;
uniform float charge; uniform float radius; uniform float ring; uniform float time;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  float d = length(vPos);
  float n = noise(vPos * 1.7) * 0.6 + noise(vPos * 4.3 + time * 0.0006) * 0.4;
  float veins = pow(1.0 - abs(n * 2.0 - 1.0), 7.0);
  float reach = 2.0 + charge * 5.5;
  float glow = charge * (1.0 - smoothstep(reach * 0.35, reach, d));
  vec3 color = vec3(1.0, 0.26, 0.05) * glow * (0.22 + veins * 2.4);
  float edge = exp(-pow((d - radius) / 0.34, 2.0));
  float trail = smoothstep(radius - 3.4, radius, d) * step(d, radius);
  color += (vec3(1.0, 0.62, 0.24) * edge * 2.6 + vec3(1.0, 0.25, 0.05) * trail * (0.35 + veins)) * ring;
  gl_FragColor = vec4(color, 1.0);
}`;

function radialTexture(scene: Scene): DynamicTexture {
  const texture = new DynamicTexture('radial', { width: 128, height: 128 }, scene, true);
  const ctx = texture.getContext() as unknown as CanvasRenderingContext2D;
  const glow = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  glow.addColorStop(0, 'rgba(255,255,255,1)');
  glow.addColorStop(0.18, 'rgba(255,240,215,.75)');
  glow.addColorStop(0.45, 'rgba(255,205,150,.2)');
  glow.addColorStop(1, 'rgba(255,180,110,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 128, 128);
  texture.hasAlpha = true;
  texture.update();
  return texture;
}

interface Burst {
  count: number;
  color1: Color4;
  color2: Color4;
  size: [number, number];
  life: [number, number];
  power: [number, number];
  spread: number;
  lift: number;
  gravity: number;
}

const BURSTS = {
  sparks: { count: 70, color1: new Color4(1, 0.82, 0.45, 1), color2: new Color4(1, 0.5, 0.15, 1), size: [0.02, 0.07], life: [0.18, 0.55], power: [3, 9], spread: 1, lift: 0.5, gravity: -9 },
  blood: { count: 36, color1: new Color4(0.7, 0.08, 0.05, 1), color2: new Color4(0.35, 0.03, 0.03, 1), size: [0.03, 0.1], life: [0.25, 0.6], power: [1.5, 4.5], spread: 0.9, lift: 0.6, gravity: -8 },
  ember: { count: 80, color1: new Color4(1, 0.6, 0.2, 1), color2: new Color4(1, 0.25, 0.05, 1), size: [0.03, 0.11], life: [0.3, 1], power: [1.5, 6], spread: 1, lift: 0.7, gravity: -1.5 },
  gust: { count: 26, color1: new Color4(0.5, 0.42, 0.36, 0.35), color2: new Color4(0.35, 0.3, 0.27, 0.25), size: [0.12, 0.4], life: [0.3, 0.75], power: [0.8, 2.4], spread: 1, lift: 0.18, gravity: 0.4 },
  motes: { count: 44, color1: new Color4(1, 0.85, 0.55, 1), color2: new Color4(1, 0.65, 0.3, 1), size: [0.03, 0.08], life: [0.7, 1.5], power: [0.5, 1.5], spread: 0.35, lift: 1.3, gravity: 0.6 },
} satisfies Record<string, Burst>;

export function createEffects(rig: SceneRig): Effects {
  const { scene } = rig;
  const radial = radialTexture(scene);

  const systems = Object.fromEntries(
    (Object.entries(BURSTS) as [keyof typeof BURSTS, Burst][]).map(([name, def]) => {
      const system = new ParticleSystem(name, 220, scene);
      system.particleTexture = radial;
      system.blendMode = name === 'gust' || name === 'blood' ? ParticleSystem.BLENDMODE_STANDARD : ParticleSystem.BLENDMODE_ADD;
      system.color1 = def.color1;
      system.color2 = def.color2;
      system.colorDead = new Color4(def.color2.r, def.color2.g * 0.4, def.color2.b * 0.3, 0);
      [system.minSize, system.maxSize] = def.size;
      [system.minLifeTime, system.maxLifeTime] = def.life;
      [system.minEmitPower, system.maxEmitPower] = def.power;
      system.direction1 = new Vector3(-def.spread, def.lift * 0.2, -def.spread);
      system.direction2 = new Vector3(def.spread, def.lift, def.spread);
      const box = name === 'gust' || name === 'motes' ? 0.45 : 0.08;
      system.minEmitBox = new Vector3(-box, 0, -box);
      system.maxEmitBox = new Vector3(box, name === 'motes' ? 1.6 : 0.1, box);
      system.gravity = new Vector3(0, def.gravity, 0);
      system.emitRate = 0;
      system.manualEmitCount = 0;
      system.emitter = Vector3.Zero();
      system.start();
      return [name, system];
    }),
  ) as Record<keyof typeof BURSTS, ParticleSystem>;

  const emit = (name: keyof typeof BURSTS, at: Vector3, share = 1) => {
    systems[name].emitter = at;
    systems[name].manualEmitCount = Math.round(BURSTS[name].count * share);
  };

  const glowMaterial = new StandardMaterial('flash', scene);
  glowMaterial.disableLighting = true;
  glowMaterial.emissiveTexture = radial;
  glowMaterial.opacityTexture = radial;
  glowMaterial.emissiveColor = Color3.Black();
  glowMaterial.alphaMode = Constants.ALPHA_ADD;
  glowMaterial.disableDepthWrite = true;
  glowMaterial.fogEnabled = false;
  const sprite = (name: string) => {
    const mesh = CreatePlane(name, { size: 1 }, scene);
    mesh.material = glowMaterial;
    mesh.billboardMode = Mesh.BILLBOARDMODE_ALL;
    mesh.isPickable = false;
    mesh.setEnabled(false);
    return mesh;
  };
  const flashes = [0, 1, 2].map(i => ({ mesh: sprite(`flash${i}`), age: Infinity, size: 1 }));
  const bolt = { mesh: sprite('bolt'), age: Infinity, ms: 1, from: Vector3.Zero(), to: Vector3.Zero() };

  const ground = CreateGround('shock', { width: GROUND_SIZE, height: GROUND_SIZE }, scene);
  const shock = new ShaderMaterial('shock', scene, { vertexSource: GROUND_VERTEX, fragmentSource: GROUND_FRAGMENT }, {
    attributes: ['position'],
    uniforms: ['world', 'viewProjection', 'charge', 'radius', 'ring', 'time'],
    needAlphaBlending: true,
  });
  shock.alphaMode = Constants.ALPHA_ADD;
  shock.backFaceCulling = false;
  shock.disableDepthWrite = true;
  ground.material = shock;
  ground.position.y = 0.05;
  ground.isPickable = false;
  ground.setEnabled(false);
  const charge = { age: Infinity, ms: 1 };
  const wave = { age: Infinity, ms: 1, reach: 1 };

  const orbit = createFlames(scene, tuning.marksMax, 1.5);
  const shown = new Float32Array(tuning.marksMax);
  let marks = 0;

  const chest = (id: ActorId) => rig.actors[id].chest.getAbsolutePosition().clone();
  /** Point de contact : devant un héros, ou sur le devant de la robe du boss. */
  const contact = (id: ActorId) => chest(id).add(id === 'boss' ? new Vector3(0, -0.9, 1.35) : new Vector3(0.62, 0.5, -0.45));

  return {
    sparks: on => emit('sparks', contact(on)),
    flash(on, size) {
      const free = flashes.reduce((oldest, f) => (f.age > oldest.age ? f : oldest));
      free.mesh.position.copyFrom(contact(on));
      free.age = 0;
      free.size = size;
    },
    gust: on => emit('gust', rig.actors[on].root.position.add(new Vector3(0, 0.1, 0))),
    motes: on => emit('motes', rig.actors[on].root.position.add(new Vector3(0, 0.2, 0))),
    burst: (on, kind) => emit(kind, contact(on)),
    bolt(from, ms) {
      bolt.age = 0;
      bolt.ms = ms;
      bolt.from = rig.actors[from].hand.getAbsolutePosition().add(new Vector3(0, 1.1, -0.4));
      bolt.to = contact('boss');
    },
    charge(ms) {
      charge.age = 0;
      charge.ms = ms;
    },
    wave(ms) {
      wave.age = 0;
      wave.ms = ms;
      wave.reach = Math.abs(rig.homes.duelist.z - rig.actors.boss.root.position.z);
      charge.age = Infinity;
    },
    setMarks(count) {
      if (count < marks) emit('ember', contact('boss'), 1);
      marks = count;
    },
    update(dtMs, nowMs) {
      // Les particules suivent le temps du jeu, arrêts et ralentis compris.
      const speed = dtMs / 1000 / Math.max(0.0001, scene.getAnimationRatio());
      for (const system of Object.values(systems)) system.updateSpeed = speed;

      for (const flash of flashes) {
        flash.age += dtMs;
        const t = flash.age / 170;
        flash.mesh.setEnabled(t < 1);
        if (t < 1) flash.mesh.scaling.setAll(flash.size * (1.5 + 2.2 * t) * (1 - t * t));
      }

      bolt.age += dtMs;
      const flying = bolt.age < bolt.ms;
      bolt.mesh.setEnabled(flying);
      if (flying) {
        const t = bolt.age / bolt.ms;
        Vector3.LerpToRef(bolt.from, bolt.to, t, bolt.mesh.position);
        bolt.mesh.position.y += Math.sin(t * Math.PI) * 0.8;
        bolt.mesh.scaling.setAll(0.75);
        emit('ember', bolt.mesh.position.clone(), 0.05);
      }

      charge.age += dtMs;
      wave.age += dtMs;
      const charging = charge.age < charge.ms;
      const spread = wave.age / wave.ms;
      const rolling = spread < 1.9;
      ground.setEnabled(charging || rolling);
      if (charging || rolling) {
        ground.position.x = rig.actors.boss.root.position.x;
        ground.position.z = rig.actors.boss.root.position.z;
        shock.setFloat('charge', charging ? (charge.age / charge.ms) ** 1.5 : 0);
        shock.setFloat('radius', rolling ? spread * wave.reach : 0);
        shock.setFloat('ring', rolling ? Math.max(0, 1 - Math.max(0, spread - 1) / 0.9) : 0);
        shock.setFloat('time', nowMs);
      }

      const center = chest('boss');
      for (let i = 0; i < tuning.marksMax; i++) {
        const goal = i < marks ? 1 : 0;
        shown[i]! += Math.sign(goal - shown[i]!) * Math.min(Math.abs(goal - shown[i]!), dtMs / 260);
        const angle = nowMs * 0.0011 + (i / tuning.marksMax) * Math.PI * 2;
        orbit.set(i, center.x + Math.sin(angle) * 1.75, center.y - 0.7 + Math.sin(nowMs * 0.002 + i) * 0.16, center.z + Math.cos(angle) * 1.6, shown[i]!);
      }
      orbit.update(nowMs);
    },
    clear() {
      charge.age = wave.age = bolt.age = Infinity;
      marks = 0;
    },
  };
}
