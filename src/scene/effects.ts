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
import { createTimingRing, type TimingRing } from './timingRing';
import { createTrail, type Trail } from './trails';

export interface Effects {
  /** Gerbe d'étincelles d'un choc de lames. */
  sparks(on: ActorId): void;
  flash(on: ActorId, size: number): void;
  /** Éclat en étoile, au point où deux lames se rencontrent. */
  clash(on: ActorId, size: number): void;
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
  /** Traînée derrière l'arme. */
  trail(of: ActorId, ms: number, color: Color3): void;
  /** La lame du boss rougeoie jusqu'au coup qui part dans `ms`, dans la couleur de la bonne réponse. */
  heat(ms: number, color: Color3): void;
  /** Le sol se soulève autour de ce personnage. */
  quake(at: ActorId): void;
  /** Toutes les bougies envoient une flamme au boss, qui arrivent après `ms`. */
  requiem(ms: number): void;
  /** Braises qui montent du boss en colère. */
  aura(on: boolean): void;
  readonly ring: TimingRing;
  /** Montre chaque effet une fois, pour que rien ne se prépare pendant le combat. */
  rehearse(): void;
  update(dtMs: number, nowMs: number): void;
  clear(): void;
}

const GROUND_SIZE = 40;
const EMBER_TINT = new Color3(1, 0.32, 0.07);
const DUST_TINT = new Color3(0.62, 0.5, 0.4);

const GROUND_VERTEX = `
precision highp float;
attribute vec3 position;
uniform mat4 world; uniform mat4 viewProjection;
varying vec2 vPos;
void main() { vPos = position.xz; gl_Position = viewProjection * world * vec4(position, 1.0); }`;

const GROUND_FRAGMENT = `
precision highp float;
varying vec2 vPos;
uniform float charge; uniform float radius; uniform float ring; uniform float time; uniform vec3 tint;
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
  color += (mix(tint, vec3(1.0, 0.86, 0.6), 0.35) * edge * 2.6 + tint * trail * (0.25 + veins)) * ring;
  gl_FragColor = vec4(color, 1.0);
}`;

export function radialTexture(scene: Scene): DynamicTexture {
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

/** Étoile à branches inégales : l'éclat d'un choc d'acier. */
function starTexture(scene: Scene): DynamicTexture {
  const size = 256, c = size / 2;
  const texture = new DynamicTexture('star', { width: size, height: size }, scene, true);
  const ctx = texture.getContext() as unknown as CanvasRenderingContext2D;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = 'lighter';
  const ray = (angle: number, length: number, width: number, light: number) => {
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(angle);
    const fade = ctx.createLinearGradient(0, 0, length, 0);
    fade.addColorStop(0, `rgba(255,246,226,${light})`);
    fade.addColorStop(0.35, `rgba(255,206,130,${light * 0.55})`);
    fade.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = fade;
    ctx.beginPath();
    ctx.moveTo(0, -width);
    ctx.lineTo(length, 0);
    ctx.lineTo(0, width);
    ctx.fill();
    ctx.restore();
  };
  for (const side of [0, Math.PI]) {
    ray(side, c * 0.98, 5, 1);
    ray(side + Math.PI / 2, c * 0.62, 4, 0.9);
  }
  for (let i = 0; i < 14; i++) ray(0.35 + i * 0.449, c * (0.2 + ((i * 37) % 11) / 32), 3, 0.6);
  const heart = ctx.createRadialGradient(c, c, 0, c, c, c * 0.4);
  heart.addColorStop(0, 'rgba(255,250,238,1)');
  heart.addColorStop(0.3, 'rgba(255,210,140,.35)');
  heart.addColorStop(1, 'rgba(255,150,60,0)');
  ctx.fillStyle = heart;
  ctx.fillRect(0, 0, size, size);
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
  rubble: { count: 90, color1: new Color4(0.5, 0.43, 0.38, 0.9), color2: new Color4(0.28, 0.23, 0.2, 0.8), size: [0.05, 0.22], life: [0.4, 1.1], power: [3, 9], spread: 0.8, lift: 1.5, gravity: -13 },
  aura: { count: 2, color1: new Color4(1, 0.55, 0.18, 1), color2: new Color4(1, 0.28, 0.06, 1), size: [0.025, 0.075], life: [0.9, 2], power: [0.2, 0.8], spread: 0.35, lift: 1.4, gravity: 0.9 },
  motes: { count: 44, color1: new Color4(1, 0.85, 0.55, 1), color2: new Color4(1, 0.65, 0.3, 1), size: [0.03, 0.08], life: [0.7, 1.5], power: [0.5, 1.5], spread: 0.35, lift: 1.3, gravity: 0.6 },
} satisfies Record<string, Burst>;

export function createEffects(rig: SceneRig): Effects {
  const { scene } = rig;
  const radial = radialTexture(scene);

  const systems = Object.fromEntries(
    (Object.entries(BURSTS) as [keyof typeof BURSTS, Burst][]).map(([name, def]) => {
      const system = new ParticleSystem(name, 220, scene);
      system.particleTexture = radial;
      system.blendMode = name === 'gust' || name === 'blood' || name === 'rubble' ? ParticleSystem.BLENDMODE_STANDARD : ParticleSystem.BLENDMODE_ADD;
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
  const starMaterial = glowMaterial.clone('star');
  const star = starTexture(scene);
  starMaterial.emissiveTexture = star;
  starMaterial.opacityTexture = null;
  // Un peu moins que 1 : sinon Babylon la croit opaque et dessine le carré noir.
  starMaterial.alpha = 0.999;
  const sprite = (name: string, material = glowMaterial) => {
    const mesh = CreatePlane(name, { size: 1 }, scene);
    mesh.material = material;
    mesh.billboardMode = Mesh.BILLBOARDMODE_ALL;
    mesh.isPickable = false;
    mesh.setEnabled(false);
    return mesh;
  };
  const flashes = [0, 1, 2].map(i => ({ mesh: sprite(`flash${i}`), age: Infinity, size: 1 }));
  const glint = { mesh: sprite('glint', starMaterial), age: Infinity, size: 1 };
  let turns = 0;
  const bolt = { mesh: sprite('bolt'), age: Infinity, ms: 1, from: Vector3.Zero(), to: Vector3.Zero() };

  const ground = CreateGround('shock', { width: GROUND_SIZE, height: GROUND_SIZE }, scene);
  const shock = new ShaderMaterial('shock', scene, { vertexSource: GROUND_VERTEX, fragmentSource: GROUND_FRAGMENT }, {
    attributes: ['position'],
    uniforms: ['world', 'viewProjection', 'charge', 'radius', 'ring', 'time', 'tint'],
    needAlphaBlending: true,
  });
  shock.alphaMode = Constants.ALPHA_ADD;
  shock.backFaceCulling = false;
  shock.disableDepthWrite = true;
  ground.material = shock;
  ground.position.y = 0.08;
  ground.isPickable = false;
  ground.setEnabled(false);
  const charge = { age: Infinity, ms: 1 };
  const wave = { age: Infinity, ms: 1, reach: 1, origin: 'boss' as ActorId };

  const orbit = createFlames(scene, tuning.marksMax, 1.5);
  const shown = new Float32Array(tuning.marksMax);
  let marks = 0;

  const trails = Object.fromEntries((Object.keys(rig.actors) as ActorId[]).map(id => [id, createTrail(scene, id, rig.actors[id].weapon, id === 'boss' ? 0.42 : 1)])) as Record<ActorId, Trail>;
  const ring = createTimingRing(scene);

  /** Flammes du Requiem : chacune part d'un cierge de l'allée et rejoint le boss par une courbe. */
  const SOULS = 34;
  const souls = createFlames(scene, SOULS, 1.15);
  const soulPaths = Array.from({ length: SOULS }, (_, i) => {
    const side = i % 2 ? 1 : -1;
    const spread = ((i * 7919) % 101) / 101;
    return { x: side * (4.6 + spread * 2.6), z: 7 - (i / SOULS) * 17, high: 3.5 + ((i * 31) % 17) / 6, late: (((i * 53) % 29) / 29) * 0.42, swirl: side * (0.8 + spread) };
  });
  const requiem = { age: Infinity, ms: 1 };
  const AURA_MS = 45;
  const aura = { on: false, wait: 0, step: 0 };
  const heat = { age: Infinity, ms: 1, color: EMBER_TINT };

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
    clash(on, size) {
      glint.mesh.position.copyFrom(contact(on));
      glint.age = 0;
      glint.size = size;
      // Un angle différent à chaque choc, sans hasard : les essais restent rejouables.
      glint.mesh.rotation.z = -0.5 + ((turns++ * 0.77) % 1);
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
      wave.origin = 'boss';
      shock.setColor3('tint', EMBER_TINT);
      charge.age = Infinity;
    },
    trail: (of, ms, color) => trails[of].start(ms, color),
    heat(ms, color) {
      heat.age = 0;
      heat.ms = ms;
      heat.color = color;
    },
    quake(at) {
      wave.age = 0;
      wave.ms = 420;
      wave.reach = 7;
      wave.origin = at;
      shock.setColor3('tint', DUST_TINT);
      emit('rubble', rig.actors[at].root.position.add(new Vector3(0, 0.1, -1.2)));
    },
    requiem(ms) {
      requiem.age = 0;
      requiem.ms = ms;
    },
    aura(on) {
      aura.on = on;
    },
    ring,
    rehearse() {
      const front = rig.actors.duelist.root.position.add(new Vector3(0, 1.4, -0.6));
      for (const name of Object.keys(systems) as (keyof typeof BURSTS)[]) emit(name, front, 0.1);
      for (const flash of flashes) {
        flash.mesh.position.copyFrom(front);
        flash.age = 0;
        flash.size = 0.05;
      }
      glint.mesh.position.copyFrom(front);
      glint.age = 0;
      glint.size = 0.05;
      bolt.age = 0;
      bolt.ms = 200;
      bolt.from = front;
      bolt.to = front;
      charge.age = 0;
      charge.ms = 5000;
      requiem.age = 0;
      requiem.ms = 3000;
      for (const trail of Object.values(trails)) trail.start(200, EMBER_TINT);
      ring.show({ size: 2, open: true, either: true, blocked: false, tone: 'parry' }, [front], false, 'keyboard');
    },
    setMarks(count) {
      if (count < marks) emit('ember', contact('boss'), 1);
      marks = count;
    },
    update(dtMs, nowMs) {
      // Les particules suivent le temps du jeu, arrêts et ralentis compris.
      const speed = dtMs / 1000 / Math.max(0.0001, scene.getAnimationRatio());
      for (const trail of Object.values(trails)) trail.update(dtMs);
      for (const system of Object.values(systems)) system.updateSpeed = speed;

      ring.update(dtMs);
      for (const flash of flashes) {
        flash.age += dtMs;
        const t = flash.age / 170;
        flash.mesh.setEnabled(t < 1);
        if (t < 1) flash.mesh.scaling.setAll(flash.size * (1.5 + 2.2 * t) * (1 - t * t));
      }

      glint.age += dtMs;
      const shine = glint.age / 210;
      glint.mesh.setEnabled(shine < 1);
      if (shine < 1) {
        glint.mesh.scaling.setAll(glint.size * (1.4 + 3.2 * Math.sqrt(shine)));
        star.level = (1 - shine) ** 2 * 1.7;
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
        const { position } = rig.actors[rolling ? wave.origin : 'boss'].root;
        ground.position.x = position.x;
        ground.position.z = position.z;
        shock.setFloat('charge', charging ? (charge.age / charge.ms) ** 1.5 : 0);
        shock.setFloat('radius', rolling ? spread * wave.reach : 0);
        shock.setFloat('ring', rolling ? Math.max(0, 1 - Math.max(0, spread - 1) / 0.9) : 0);
        shock.setFloat('time', nowMs);
      }

      heat.age += dtMs;
      const warm = heat.age < heat.ms ? (heat.age / heat.ms) ** 2 : Math.max(0, 1 - (heat.age - heat.ms) / 170);
      rig.actors.boss.weapon.heat(heat.color, warm * 0.55);

      requiem.age += dtMs;
      const singing = requiem.age < requiem.ms + 80;
      souls.mesh.setEnabled(singing);
      if (singing) {
        const goal = contact('boss');
        const t = requiem.age / requiem.ms;
        soulPaths.forEach(({ x, z, high, late, swirl }, i) => {
          // Elles s'élèvent d'abord, puis se ruent toutes ensemble : elles arrivent au même instant.
          const p = Math.min(1, Math.max(0, (t - late) / (1 - late)));
          const rush = p ** 3;
          const rise = Math.sin(Math.min(1, p * 1.25) * Math.PI * 0.5);
          const twist = Math.sin(p * Math.PI) * swirl;
          souls.set(i, x + (goal.x - x) * rush + twist * (1 - rush), 0.5 + (high - 0.5) * rise * (1 - rush) + goal.y * rush, z + (goal.z - z) * rush + twist * 0.6, p <= 0 || p >= 1 ? 0 : Math.min(1, p * 6));
        });
        souls.update(nowMs);
      }

      aura.wait -= dtMs;
      if (aura.on && aura.wait <= 0) {
        aura.wait = AURA_MS;
        aura.step += 1;
        // Une spirale plutôt que le hasard : les essais restent rejouables.
        const angle = aura.step * 2.4;
        const high = (aura.step * 0.618) % 1;
        const reach = 1.5 - high * 0.9;
        emit('aura', rig.actors.boss.root.position.add(new Vector3(Math.sin(angle) * reach, 0.3 + high * 3.8, Math.cos(angle) * reach)));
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
      charge.age = wave.age = bolt.age = requiem.age = heat.age = Infinity;
      aura.on = false;
      marks = 0;
      ring.clear();
      for (const system of Object.values(systems)) system.reset();
      for (const flash of flashes) flash.age = Infinity;
      glint.age = Infinity;
      for (const trail of Object.values(trails)) trail.clear();
    },
  };
}
