import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { SpotLight } from '@babylonjs/core/Lights/spotLight';
import type { Material } from '@babylonjs/core/Materials/material';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { Scene } from '@babylonjs/core/scene';
import { FLAME, flicker } from '../map/lamp';
import { captureSurroundings, noiseTexture } from '../scene/environment';
import { createAir } from './house/air';
import { buildCourt } from './house/court';
import { buildFar, createFarMaterial } from './house/far';
import { buildFurniture, buildProps, buildShelves, buildWares } from './house/furniture';
import { BED, BENCH, CANDLE, CHEST, createMarks, HEARTH, SEAT, SPILL, TABLE, WINDOW } from './house/layout';
import { loadMatter, type Matter } from './house/matter';
import { HOURS, type Hour } from './house/moods';
import { buildRafters, buildSlates } from './house/roof';
import { clamp, type P3, type Shape, smooth } from './house/shape';
import { createSky } from './house/sky';
import { Wreckage } from './house/tear';
import { buildFrame } from './house/timber';
import { buildWall, masonry, type WallSide } from './house/walls';
import { buildFloor, buildFoliage, buildGrave, buildGround, buildPaving, buildYardProps, buildYardWood } from './house/yard';
import type { House, Mood, Side } from './types';

const SIDES = ['north', 'south', 'east', 'west'] as const satisfies readonly WallSide[];
export const MOODS = ['day', 'evening', 'night', 'dawn'] as const satisfies readonly Mood[];
/** L'astre est posé loin, dans un cône large : ses rayons arrivent presque parallèles. */
const STAR_DISTANCE = 200, STAR_CONE = 2.86;
const SMOKE_MS = 4500, DUST_MS = 14_000, SHADOW_SIZE = 1024;
const VISIBLE = 0x0fffffff;
const WARM: P3 = [1, 0.55, 0.22], MOON_TINT: P3 = [0.55, 0.7, 1], MOONLIT: P3 = [1.4, 5.2, -0.4];
/** La lune par les fentes des volets, tant que le toit tient. */
const SLITS: P3 = [0.9, 2.35, -1.5];
const DUSK_TINT: P3 = [0.3, 0.47, 1], DUSK: P3 = [WINDOW.x, 2.3, -4.35];
/** Le feu renversé, un peu devant ses flammes : il éclaire par en dessous et de côté. */
const EMBERS: P3 = [SPILL.x - 0.62, 0.95, SPILL.z - 0.45], BLAZE = 37;
/** Ce que le sol renvoie de ce feu. */
const GLOW: P3 = [0.42, 0.21, 0.09];
/** Après la bougie, l'œil s'habitue. */
const FILL_MS = 1600;
/** La lanterne du frère, à l'exposition du prologue. */
const LANTERN = FLAME.power * 1.1;

/** La maison, plus ce que les essais et les mesures regardent. */
export interface Homestead extends House {
  /** Tous les maillages du décor, visibles ou non. */
  readonly meshes: readonly Mesh[];
  readonly shadows: ShadowGenerator;
  readonly wreckage: Wreckage;
  readonly mood: Mood;
  /** Lumières moyennes du lieu, une par moment. */
  readonly surroundings: Map<Mood, BaseTexture>;
}

/** Bâtit le décor avec des matières déjà prêtes. */
export function assemble(scene: Scene, matter: Matter): Homestead {
  const noise = noiseTexture(scene), wreckage = new Wreckage(scene), meshes: Mesh[] = [];
  const put = (shape: Shape, name: string, material: Material, { skinned = true, wind = false } = {}) => {
    const mesh = shape.build(scene, `house-${name}`, { skinned, wind });
    mesh.material = material;
    if (skinned) mesh.skeleton = wreckage.skeleton;
    meshes.push(mesh);
    return mesh;
  };
  const sides = { north: [], south: [], east: [], west: [], roof: [] } as Record<Side, Mesh[]>;
  for (const side of SIDES) {
    const frame = buildFrame(side);
    if (side === 'west' || side === 'south') buildShelves(frame, side);
    const { stone, lime } = masonry(buildWall(side));
    sides[side].push(put(stone, `wall-${side}`, matter.wall), put(lime, `plaster-${side}`, matter.plaster), put(frame, `frame-${side}`, matter.wood));
    if (side === 'west' || side === 'south') sides[side].push(put(buildWares(side), `wares-${side}`, matter.props));
  }
  sides.roof = [put(buildSlates(), 'slates', matter.slate), put(buildRafters(), 'rafters', matter.wood)];
  const furniture = put(buildFurniture(), 'furniture', matter.wood), props = put(buildProps(), 'props', matter.props);
  const floor = put(buildFloor([{ ...TABLE, dark: 0.35 }, { ...BED, dark: 0.55 }, { ...BENCH, dark: 0.5 }, { ...CHEST, dark: 0.6 }, { x: HEARTH.x, z: HEARTH.z, halfX: 0.5, halfZ: 0.9, dark: 0.45 }]), 'floor', matter.floor, { skinned: false });
  const ground = put(buildGround(), 'ground', matter.ground, { skinned: false }), paving = put(buildPaving(), 'paving', matter.paving, { skinned: false });
  const yardWood = put(buildYardWood(), 'yard-wood', matter.wood), yardProps = put(buildYardProps(), 'yard-props', matter.props);
  const foliage = put(buildFoliage(), 'foliage', matter.foliage, { skinned: false, wind: true });
  const tomb = buildGrave(), grave = [put(tomb.shape, 'grave', matter.props), put(tomb.mound, 'grave-mound', matter.ground, { skinned: false })];
  const farMaterial = createFarMaterial(scene), far = put(buildFar(), 'far', farMaterial, { skinned: false });
  far.alwaysSelectAsActiveMesh = true;
  const court = buildCourt(scene, matter), glimmers = [court.lights.wax, court.lights.flame, court.lights.pool];
  meshes.push(...court.town, ...court.facade, ...glimmers);
  const sky = createSky(scene, noise), air = createAir(scene, noise);
  meshes.push(sky.mesh, air.mesh);
  for (const mesh of [floor, ground, paving]) mesh.receiveShadows = true;

  // --- Quatre lumières, toujours les mêmes : changer d'heure ne prépare aucun nouveau programme ---
  const ambient = new HemisphericLight('house-ambient', new Vector3(0, 1, 0), scene);
  ambient.specular = Color3.Black();
  const star = new SpotLight('house-star', new Vector3(0, 50, 0), new Vector3(0, -1, 0.01), STAR_CONE, 1, scene);
  const candle = new PointLight('house-candle', new Vector3(CANDLE.x, CANDLE.y + 0.14, CANDLE.z), scene);
  const hearth = new PointLight('house-hearth', new Vector3(HEARTH.x - 0.3, 0.7, HEARTH.z), scene);
  hearth.diffuse = new Color3(1, 0.36, 0.1);
  for (const lamp of [candle, hearth]) lamp.range = 18;
  const shadows = new ShadowGenerator(SHADOW_SIZE, star);
  shadows.usePercentageCloserFiltering = true;
  const casters = [...SIDES.flatMap(side => sides[side]), ...sides.roof, furniture, props, yardWood, yardProps, foliage, ...grave];
  for (const mesh of casters) shadows.addShadowCaster(mesh, false);

  scene.fogMode = Scene.FOGMODE_EXP2;
  const marks = createMarks();
  const surroundings = new Map<Mood, BaseTexture>();
  const eye = new Vector3(), right = new Vector3(), up = new Vector3(), toStar = new Vector3(), glow = new Vector3();
  const color = (into: Color3, tone: P3) => into.set(tone[0], tone[1], tone[2]);
  const uniform = { sunlit: new Vector3(), fogged: new Vector3(), wick: new Vector3(CANDLE.x, CANDLE.y - 0.02, CANDLE.z) };
  let lantern: Vector3 | null = null;
  /** La mèche prend en moins d'une seconde. */
  let kindled = 0;
  let mood: Mood = 'day', hour: Hour = HOURS.day, flame = 0, smoke = 0, dust = 0, fill = 1;

  /** Le jour qui entre par le toit ouvert. */
  const open = () => smooth(0.3, 0.75, wreckage.progress);
  const setFlame = (value: number) => {
    const next = clamp(value);
    if (flame > 0.05 && next <= 0.02) smoke = SMOKE_MS;
    if (next > 0.05) smoke = 0;
    flame = next;
  };
  const settle = () => {
    // La nuit, la pièce est noire tant que le toit tient.
    const light = mood === 'evening' ? 0.92 + 0.08 * flame : mood === 'night' ? Math.max(0.75 + 0.25 * open(), 0.75 * flame) : 1;
    scene.environmentIntensity = hour.surroundings.force * light;
    ambient.intensity = hour.ambient.force * (mood === 'night' ? 0.95 + 0.05 * open() : 1);
  };
  const setMood = (next: Mood) => {
    mood = next;
    hour = HOURS[next];
    const indoors = next !== 'day', ruined = next === 'dawn';
    wreckage.pose(ruined ? 1 : 0);
    wreckage.shut(next === 'night' ? 1 : 0);
    wreckage.swing(ruined ? 0.35 : 0);
    furniture.setEnabled(indoors);
    props.setEnabled(indoors);
    // Le soir, le séchoir de la cour ne se voit pas depuis la pièce.
    yardProps.setEnabled(next !== 'evening');
    // Le quartier non plus, une fois les volets tirés. La façade, elle, ne se voit que de la cour.
    for (const mesh of [...court.town, ...glimmers]) mesh.setEnabled(next !== 'evening');
    for (const mesh of court.facade) mesh.setEnabled(!indoors);
    for (const mesh of grave) mesh.setEnabled(false);
    for (const side of [...SIDES, 'roof'] as const) for (const mesh of sides[side]) mesh.layerMask = VISIBLE;
    flame = smoke = 0;
    fill = 1;
    dust = ruined ? 0.12 : 0;

    const { aim, color: tone, force, target, reach, darkness } = hour.star;
    color(star.diffuse, tone);
    // Au ras des pavés mouillés, le soleil qui vient ferait une flaque blanche.
    star.specular.copyFrom(star.diffuse).scaleInPlace(next === 'dawn' ? 0.08 : 1);
    toStar.set(...aim).normalize();
    if (reach > 0) {
      star.position.set(target[0] + toStar.x * STAR_DISTANCE, target[1] + toStar.y * STAR_DISTANCE, target[2] + toStar.z * STAR_DISTANCE);
      star.direction.copyFrom(toStar).scaleInPlace(-1);
      star.shadowAngleScale = (2 * Math.atan(reach / STAR_DISTANCE)) / STAR_CONE;
      star.shadowMinZ = STAR_DISTANCE - 26;
      star.shadowMaxZ = STAR_DISTANCE + 26;
      star.intensity = force * STAR_DISTANCE ** 2;
      shadows.bias = 0.0012;
      shadows.normalBias = 0.02;
    } else {
      // Le soir, il n'y a pas d'astre : la même lumière se pose sur la bougie et dessine les ombres au sol.
      star.position.set(CANDLE.x, CANDLE.y + 0.3, CANDLE.z);
      star.direction.set(0.001, -1, 0.001);
      star.shadowAngleScale = 0.97;
      star.shadowMinZ = 0.35;
      star.shadowMaxZ = 9;
      shadows.bias = 0.004;
      shadows.normalBias = 0.01;
    }
    star.forceProjectionMatrixCompute();
    shadows.darkness = darkness;
    color(ambient.diffuse, hour.ambient.sky);
    color(ambient.groundColor, hour.ambient.ground);
    color(scene.fogColor, hour.fog.color);
    scene.fogDensity = hour.fog.density;
    scene.clearColor.set(...hour.sky.low, 1);
    const image = surroundings.get(next);
    if (image) scene.environmentTexture = image;

    const { sky: s, far: f, air: a } = hour, v3 = (material: typeof sky.material, name: string, v: P3) => material.setColor3(name, new Color3(...v));
    for (const name of ['top', 'low', 'halo', 'lit', 'dark'] as const) v3(sky.material, name, s[name]);
    const where = new Vector3(...(s.aim ?? aim)).normalize();
    sky.material.setVector3('aim', where);
    sky.material.setArray4('disc', [...s.disc]);
    sky.material.setArray4('cloud', [...s.cloud]);
    farMaterial.setVector3('sunDir', f.aim ? new Vector3(...f.aim).normalize() : where);
    for (const name of ['sun', 'sky', 'bounce', 'haze', 'hazeSun'] as const) v3(farMaterial, name, f[name]);
    farMaterial.setArray4('veil', [...f.veil]);
    farMaterial.setArray2('glow', [...f.glow]);
    air.material.setArray4('zone', [...a.zone]);
    uniform.sunlit.set(...a.sunlit);
    uniform.fogged.set(...a.fogged);
    air.material.setVector3('sunlit', uniform.sunlit);
    air.material.setVector3('fogged', uniform.fogged);
    matter.wind.force = hour.wind;
    settle();
  };

  const update = (dtMs: number, nowMs: number) => {
    const t = nowMs * 0.001, camera = scene.activeCamera;
    if (camera) {
      eye.copyFrom(camera.globalPosition);
      camera.getDirectionToRef(Vector3.RightReadOnly, right);
      camera.getDirectionToRef(Vector3.UpReadOnly, up);
    }
    const waver = 0.9 + 0.06 * Math.sin(t * 7.3) + 0.03 * Math.sin(t * 17.1 + 1) + 0.03 * Math.sin(t * 2.1 + 2), coals = 0.88 + 0.08 * Math.sin(t * 3.1) + 0.05 * Math.sin(t * 8.7);
    const burning = flame * waver;
    fill = flame < 0.02 ? Math.min(1, fill + dtMs / FILL_MS) : 0;
    if (lantern) {
      // Une seule petite lumière à la fois : la lanterne prend la place de la bougie.
      candle.position.copyFrom(lantern);
      // Portée, elle éclaire d'un peu plus bas que sa flamme : la main est juste au-dessus, elle deviendrait blanche.
      candle.position.y -= 0.3 * Math.min(1, Math.max(0, lantern.y - 0.4));
      color(candle.diffuse, FLAME.color);
      kindled = Math.min(1, kindled + dtMs / 800);
      candle.intensity = LANTERN * kindled * flicker(t);
    } else if (fill > 0) {
      // La bougie éteinte, sa lumière sert d'appoint : la lune renvoyée par les murs à la chaux, sans quoi
      // le masque du Veilleur resterait noir ; ou, le soir, le bleu du dehors tant que les volets sont ouverts.
      const night = mood === 'night', from = night ? SLITS : DUSK, torn = night ? open() : 0;
      candle.position.set(from[0] + (MOONLIT[0] - from[0]) * torn, from[1] + (MOONLIT[1] - from[1]) * torn, from[2] + (MOONLIT[2] - from[2]) * torn);
      color(candle.diffuse, night ? MOON_TINT : DUSK_TINT);
      candle.intensity = fill * (night ? 11 + 9 * torn : mood === 'evening' ? 17 * (1 - wreckage.closed) : 0);
    } else {
      candle.position.set(CANDLE.x + Math.sin(t * 5.1) * 0.012 * flame, CANDLE.y + 0.24, CANDLE.z);
      color(candle.diffuse, WARM);
      candle.intensity = 11.5 * burning;
    }
    // Le toit parti, l'âtre s'est renversé : la chaleur monte du sol pendant que la lune découpe les silhouettes.
    const spilled = mood === 'night' ? smooth(0.48, 0.8, wreckage.progress) : 0;
    const { ground: soil } = hour.ambient;
    ambient.groundColor.set(soil[0] + (GLOW[0] - soil[0]) * spilled, soil[1] + (GLOW[1] - soil[1]) * spilled, soil[2] + (GLOW[2] - soil[2]) * spilled);
    // Des braises qui couvent sont plus rouges que des flammes.
    if (mood === 'night') hearth.diffuse.set(1, 0.24 + 0.16 * spilled, 0.06 + 0.06 * spilled);
    else hearth.diffuse.set(1, 0.36, 0.1);
    // Dehors, cette lumière est celle de la fenêtre : elle tombe sur les pavés.
    if (mood === 'day') { hearth.diffuse.set(1, 0.52, 0.2); hearth.position.set(WINDOW.x, 1.9, -5.1); }
    else hearth.position.set(HEARTH.x - 0.3 + (EMBERS[0] - HEARTH.x + 0.3) * spilled, 0.7 + (EMBERS[1] - 0.7) * spilled, HEARTH.z + (EMBERS[2] - HEARTH.z) * spilled);
    hearth.intensity = (hour.hearth + (BLAZE - hour.hearth) * spilled) * (coals - 0.1 * spilled * Math.sin(t * 6.3) * Math.sin(t * 2.7));
    if (hour.star.reach === 0) star.intensity = hour.star.force * burning;
    settle();
    smoke = Math.max(0, smoke - dtMs);
    const falling = wreckage.progress > 0.04 && wreckage.progress < 0.98;
    if (mood !== 'dawn') dust = falling ? Math.min(1, dust + dtMs / 900) : Math.max(wreckage.progress > 0.5 ? 0.14 : 0, dust - dtMs / DUST_MS);
    matter.wind.time = t;
    if (mood !== 'evening' && camera) court.lights.update(dtMs * 0.001, t);

    sky.material.setVector3('eye', eye);
    sky.material.setFloat('time', t);
    farMaterial.setVector3('eye', eye);
    const { amount, more } = hour.air, m = air.material;
    m.setVector3('eye', eye);
    m.setVector3('right', right);
    m.setVector3('up', up);
    m.setFloat('time', t);
    m.setFloat('tear', wreckage.progress);
    m.setVector3('wick', uniform.wick);
    glow.set(0.9, 0.42, 0.14).scaleInPlace(burning * 0.5);
    m.setVector3('candleGlow', glow);
    airAmount[0] = amount[0]; airAmount[1] = amount[1]; airAmount[2] = dust; airAmount[3] = amount[3];
    airMore[0] = smoke / SMOKE_MS; airMore[1] = wreckage.progress > 0.1 ? 1 : 0; airMore[2] = more[2] * coals * (1 - 0.7 * spilled); airMore[3] = more[3];
    m.setArray4('amount', airAmount);
    m.setArray4('more', airMore);

    airFires[0] = flame; airFires[1] = hour.hearth > 10 ? 1 : 0; airFires[2] = spilled; airFires[3] = mood === 'night' ? 1 - smooth(0.12, 0.4, wreckage.progress) : 0;
    m.setArray4('fires', airFires);
  };
  const airAmount = [0, 0, 0, 0], airMore = [0, 0, 0, 0], airFires = [0, 0, 0, 0];

  setMood('day');
  return {
    marks, seat: SEAT, meshes, shadows, wreckage, surroundings, setMood, update,
    get mood() {
      return mood;
    },
    setShutters: closed => wreckage.shut(closed),
    setCandle: setFlame,
    setLantern(at) {
      if (!at || !lantern) kindled = 0;
      lantern = at;
    },
    tearRoof(progress) {
      wreckage.pose(progress);
      if (progress > 0.12) setFlame(0);
      settle();
    },
    setGrave(on) {
      for (const mesh of grave) mesh.setEnabled(on);
    },
    setCut(hidden) {
      // Un pan caché garde son ombre : sinon le soleil entrerait par là où la caméra regarde.
      for (const side of [...SIDES, 'roof'] as const) for (const mesh of sides[side]) mesh.layerMask = hidden.includes(side) ? 0 : VISIBLE;
    },
    cast(added) {
      const list = shadows.getShadowMap()!.renderList!;
      for (const mesh of added) if (!list.includes(mesh)) list.push(mesh);
    },
  };
}

/** Photographie le lieu à chaque heure : les matières en tirent leurs reflets et leur lumière diffuse. */
async function photograph(scene: Scene, house: Homestead): Promise<void> {
  const seen = house.meshes.filter(m => !/air|grave/.test(m.name));
  for (const mood of MOODS) {
    house.setMood(mood);
    if (mood === 'evening') house.setCandle(1);
    if (mood === 'night') house.tearRoof(1);
    scene.environmentTexture = null;
    house.update(0, 0);
    await captureSurroundings(scene, seen, new Vector3(...HOURS[mood].surroundings.at));
    house.surroundings.set(mood, scene.environmentTexture!);
  }
}

/**
 * La maison du prologue. À appeler après `createPipeline` : la chaîne d'image change les programmes des matières.
 * Quand la promesse se termine, toutes les heures et tout l'arrachement du toit sont prêts à dessiner.
 */
export async function createHouse(scene: Scene): Promise<House> {
  const spare = scene.activeCamera ? null : new TargetCamera('house-spare', new Vector3(0, 2, 6), scene);
  if (spare) scene.activeCamera = spare;
  const house = assemble(scene, await loadMatter(scene));
  // Un plus, pas une nécessité : sans ces reflets, la scène reste jouable.
  await photograph(scene, house).catch((error: unknown) => console.warn('Reflets de la maison indisponibles', error));
  for (const mood of MOODS) {
    house.setMood(mood);
    house.setGrave(true);
    house.update(0, 0);
    await scene.whenReadyAsync();
  }
  house.setMood('day');
  house.update(0, 0);
  if (spare) {
    scene.activeCamera = null;
    spare.dispose();
  }
  return house;
}
