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
import { createBlaze } from './house/blaze';
import { buildChurch } from './house/church';
import { buildCourt } from './house/court';
import { buildFar, createFarMaterial } from './house/far';
import { buildFurniture, buildProps, buildShelves, buildWares } from './house/furniture';
import { BED, BENCH, CANDLE, CELL, CHEST, createMarks, HEARTH, LADDER, NAVE, SEAT, SPILL, STAIR, TABLE, WINDOW } from './house/layout';
import { loadMatter, type Matter } from './house/matter';
import { HOURS, type Hour } from './house/moods';
import { buildRafters, buildSlates } from './house/roof';
import { clamp, type P3, type Shape, smooth } from './house/shape';
import { createSky } from './house/sky';
import { Wreckage } from './house/tear';
import { buildFrame } from './house/timber';
import { buildWall, masonry, type WallSide } from './house/walls';
import { buildFloor, buildFoliage, buildGround, buildPaving, buildYardProps, buildYardWood } from './house/yard';
import type { ChurchLights, House, Mood, Side } from './types';

const SIDES = ['north', 'south', 'east', 'west'] as const satisfies readonly WallSide[];
export const MOODS = ['morning', 'dusk', 'evening', 'fire', 'dawn', 'church'] as const satisfies readonly Mood[];
/** L'astre est posé loin, dans un cône large : ses rayons arrivent presque parallèles. */
const STAR_DISTANCE = 200, STAR_CONE = 2.86;
const SMOKE_MS = 4500, DUST_MS = 14_000, SHADOW_SIZE = 1024;
const VISIBLE = 0x0fffffff;
const WARM: P3 = [1, 0.55, 0.22];
const DUSK_TINT: P3 = [0.3, 0.47, 1], DUSK: P3 = [WINDOW.x, 2.3, -4.35];
/** Le matin, ce que le soleil renvoie dans la pièce, par la porte et la fenêtre. */
const DAY_TINT: P3 = [1, 0.8, 0.56], DAY: P3 = [1.2, 2.2, -2.6];
/** Ce qui éclaire la pièce quand la chambre brûle : devant la porte de leur mère. */
const BLAZE: P3 = [1.9, 1.5, 1.9];
/** Quand le toit s'est effondré, l'âtre et les poutres rougeoient encore. */
const COALS: P3 = [SPILL.x - 0.5, 0.75, SPILL.z + 0.3];
/** Après la bougie, l'œil s'habitue. */
const FILL_MS = 1600;
/** La petite flamme qu'on porte, à l'exposition du prologue. */
const LANTERN = FLAME.power;
/** De combien de pas les ombres avancent quand on marche : elles ne tremblent pas à chaque image. */
const STEP = 4;

interface Church {
  readonly meshes: Mesh[];
  readonly gates: Mesh[];
  readonly bolts: Mesh[];
  readonly candles: { readonly wax: Mesh; readonly flame: Mesh; readonly pool: Mesh; readonly spots: readonly { x: number; y: number; z: number }[]; light(i: number): boolean; snuff(i: number): void; move(i: number, foot: { x: number; y: number; z: number }, way: Vector3): void; reset(): void; update(dt: number, t: number): void };
  readonly ids: ChurchLights['ids'];
}
/** La maison, plus ce que les essais et les mesures regardent. */
export interface Homestead extends House {
  /** Tous les maillages du décor, visibles ou non. */
  readonly meshes: readonly Mesh[];
  readonly shadows: ShadowGenerator;
  readonly wreckage: Wreckage;
  readonly mood: Mood;
  readonly gate: number;
  /** Lumières moyennes du lieu, une par moment. */
  readonly surroundings: Map<Mood, BaseTexture>;
}

/** Le bout de la mèche, sur la table. */
const WICK = new Vector3(CANDLE.x, CANDLE.y - 0.02, CANDLE.z);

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
  const farMaterial = createFarMaterial(scene), far = put(buildFar(), 'far', farMaterial, { skinned: false });
  far.alwaysSelectAsActiveMesh = true;
  const court = buildCourt(scene, matter), glimmers = [court.lights.wax, court.lights.flame, court.lights.pool];
  const church = buildChurch(scene, court.stuff as never) as Church, inside = [...church.meshes, ...church.gates, ...church.bolts, church.candles.wax, church.candles.flame, church.candles.pool];
  meshes.push(...court.town, ...court.facade, ...court.doors.open, ...court.doors.shut, ...court.fence, ...glimmers, ...inside);
  const sky = createSky(scene, noise), air = createAir(scene, noise), blaze = createBlaze(scene, noise);
  meshes.push(sky.mesh, air.mesh, blaze.mesh);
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
  const casters = [...SIDES.flatMap(side => sides[side]), ...sides.roof, furniture, props, yardWood, yardProps, foliage];
  /** Tout ce qui n'est pas la vieille cathédrale, et ne se montre pas quand on y est. */
  const outside = [...SIDES.flatMap(side => sides[side]), ...sides.roof, floor, ground, paving, yardWood, foliage, far, sky.mesh];
  for (const mesh of [...casters, ...church.meshes, ...church.gates]) shadows.addShadowCaster(mesh, false);

  scene.fogMode = Scene.FOGMODE_EXP2;
  const marks = createMarks();
  const surroundings = new Map<Mood, BaseTexture>();
  const eye = new Vector3(), right = new Vector3(), up = new Vector3(), toStar = new Vector3(), halo = new Vector3();
  const color = (into: Color3, tone: P3) => into.set(tone[0], tone[1], tone[2]);
  const uniform = { sunlit: new Vector3(), fogged: new Vector3(), wick: WICK.clone() };
  let lantern: Vector3 | null = null;
  /** La mèche prend en moins d'une seconde. */
  let kindled = 0;
  let mood: Mood = 'morning', hour: Hour = HOURS.morning, flame = 0, smoke = 0, dust = 0, fill = 1;
  /** Là où tombent les ombres en ce moment, et la grande lumière du feu, si l'histoire l'a déplacée. */
  const anchor = new Vector3(), glassy = matter.glow, panes = glassy.emissiveColor.clone();
  let glow: { readonly x: number; readonly y: number; readonly z: number; readonly power: number } | null = null, gate = 0;

  const setFlame = (value: number) => {
    const next = clamp(value);
    if (flame > 0.05 && next <= 0.02) smoke = SMOKE_MS;
    if (next > 0.05) smoke = 0;
    flame = next;
  };
  /** Sous la vieille cathédrale, la lune n'entre plus. */
  const sunk = () => (mood === 'church' ? smooth(STAIR.top + 1, STAIR.bottom + 2, eye.z) : 0);
  const settle = () => {
    const deep = sunk();
    scene.environmentIntensity = hour.surroundings.force * (mood === 'evening' ? 0.92 + 0.08 * flame : 1 - 0.55 * deep);
    ambient.intensity = hour.ambient.force * (1 - 0.35 * deep);
  };
  /** Pose l'astre au-dessus de cet endroit : son ombre ne cadre que lui. */
  const aimStar = ({ x, y, z }: { x: number; y: number; z: number }) => {
    anchor.set(x, y, z);
    star.position.set(x + toStar.x * STAR_DISTANCE, y + toStar.y * STAR_DISTANCE, z + toStar.z * STAR_DISTANCE);
    star.forceProjectionMatrixCompute();
  };
  const setMood = (next: Mood) => {
    mood = next;
    hour = HOURS[next];
    const sacred = next === 'church', ruined = next === 'dawn', indoors = !sacred && next !== 'dusk';
    wreckage.pose(ruined ? 1 : 0);
    wreckage.shut(ruined || next === 'fire' ? 1 : 0);
    wreckage.swing(ruined ? 0.35 : 0);
    wreckage.chamber(0);
    wreckage.chest(next !== 'fire' && next !== 'dawn');
    wreckage.table(next === 'morning');
    uniform.wick.copyFrom(WICK);
    for (const mesh of outside) mesh.setEnabled(!sacred);
    for (const mesh of inside) mesh.setEnabled(sacred);
    furniture.setEnabled(indoors);
    props.setEnabled(indoors);
    yardProps.setEnabled(!sacred);
    for (const mesh of [...court.town, ...court.fence]) mesh.setEnabled(!sacred);
    // Au grand jour, personne n'a laissé brûler ses bougies.
    for (const mesh of glimmers) mesh.setEnabled(!sacred && next !== 'morning');
    glassy.emissiveColor.copyFrom(panes).scaleInPlace(hour.panes);
    // La façade ne se voit que de la cour, tant que la maison est debout.
    for (const mesh of court.facade) mesh.setEnabled(!sacred && !ruined && next !== 'evening');
    const night = next === 'fire' || ruined;
    for (const mesh of court.doors.open) mesh.setEnabled(night);
    for (const mesh of court.doors.shut) mesh.setEnabled(!sacred && !night);
    court.mend(1);
    for (const side of [...SIDES, 'roof'] as const) for (const mesh of sides[side]) mesh.layerMask = VISIBLE;
    flame = smoke = 0;
    fill = 1;
    glow = null;
    for (const id of Object.keys(blaze.power) as (keyof typeof blaze.power)[]) blaze.power[id] = 0;
    dust = ruined ? 0.12 : 0;
    setGate(0);

    const { aim, color: tone, force, target, reach, darkness } = hour.star;
    color(star.diffuse, tone);
    // Au ras des pavés mouillés, le soleil qui vient ferait une flaque blanche.
    star.specular.copyFrom(star.diffuse).scaleInPlace(ruined || next === 'morning' ? 0.08 : 1);
    toStar.set(...aim).normalize();
    if (reach > 0) {
      star.direction.copyFrom(toStar).scaleInPlace(-1);
      star.shadowAngleScale = (2 * Math.atan(reach / STAR_DISTANCE)) / STAR_CONE;
      star.shadowMinZ = STAR_DISTANCE - 26;
      star.shadowMaxZ = STAR_DISTANCE + 26;
      star.intensity = force * STAR_DISTANCE ** 2;
      aimStar({ x: target[0], y: target[1], z: target[2] });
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
      // La bougie éteinte, sa lumière sert d'appoint : le bleu du dehors le soir, le jour renvoyé par les murs le matin.
      const early = mood === 'morning', [x, y, z] = early ? DAY : DUSK;
      candle.position.set(x, y, z);
      color(candle.diffuse, early ? DAY_TINT : DUSK_TINT);
      candle.intensity = fill * (early ? 12 : mood === 'evening' ? 17 * (1 - wreckage.closed) : 0);
    } else {
      const { x, y, z } = uniform.wick;
      candle.position.set(x + Math.sin(t * 5.1) * 0.012 * flame, y + 0.26, z);
      color(candle.diffuse, WARM);
      candle.intensity = 11.5 * burning;
    }
    hearth.diffuse.set(1, 0.36, 0.1);
    let strength = hour.hearth;
    if (glow) {
      hearth.position.set(glow.x, glow.y, glow.z);
      strength = glow.power;
    } else if (mood === 'dusk') {
      // Dehors, cette lumière est celle de la fenêtre : elle tombe sur les pavés.
      hearth.diffuse.set(1, 0.52, 0.2);
      hearth.position.set(WINDOW.x, 1.9, -5.1);
    } else if (mood === 'fire') hearth.position.set(...BLAZE);
    else if (mood === 'dawn') hearth.position.set(...COALS);
    else hearth.position.set(HEARTH.x - 0.3, 0.7, HEARTH.z);
    // Un grand feu respire plus qu'un âtre.
    hearth.intensity = strength * (coals - (mood === 'fire' ? 0.16 * Math.sin(t * 6.3) * Math.sin(t * 2.7) : 0));
    if (mood === 'church') star.intensity = hour.star.force * STAR_DISTANCE ** 2 * (1 - sunk());
    if (hour.star.reach === 0) star.intensity = hour.star.force * burning;
    settle();
    smoke = Math.max(0, smoke - dtMs);
    const falling = wreckage.progress > 0.04 && wreckage.progress < 0.98;
    if (mood !== 'dawn' && mood !== 'church') dust = falling ? Math.min(1, dust + dtMs / 900) : Math.max(wreckage.progress > 0.5 ? 0.14 : 0, dust - dtMs / DUST_MS);
    matter.wind.time = t;
    if (camera) (mood === 'church' ? church.candles : court.lights).update(dtMs * 0.001, t);
    blaze.update(eye, right, up, t, hour.fog.color);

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
    halo.set(0.9, 0.42, 0.14).scaleInPlace(burning * 0.5);
    m.setVector3('candleGlow', halo);
    airAmount[0] = amount[0]; airAmount[1] = amount[1]; airAmount[2] = dust; airAmount[3] = amount[3];
    airMore[0] = smoke / SMOKE_MS; airMore[1] = wreckage.progress > 0.1 ? 1 : 0; airMore[2] = more[2] * coals; airMore[3] = more[3];
    m.setArray4('amount', airAmount);
    m.setArray4('more', airMore);

    airFires[0] = flame; airFires[1] = more[2] > 0 ? 1 : 0; airFires[2] = 0; airFires[3] = 0;
    m.setArray4('fires', airFires);
  };
  const zone = [0, 0, 0, 0];
  const airAmount = [0, 0, 0, 0], airMore = [0, 0, 0, 0], airFires = [0, 0, 0, 0];

  /** La grille de la cave, et sa barre. */
  function setGate(open: number) {
    gate = open;
    const lifted = Math.min(1, open), swung = Math.max(0, open - 1);
    for (const mesh of church.gates) { mesh.position.set(NAVE.x - LADDER.half * swung, CELL.y, LADDER.bottom + 0.05 - LADDER.half * swung); mesh.rotation.y = -1.5 * swung; }
    for (const mesh of church.bolts) { mesh.position.set(NAVE.x + 1.1 * swung, CELL.y + 1.15 + 0.7 * lifted - 1.7 * swung, LADDER.bottom + 0.2 + 0.25 * swung); mesh.rotation.set(0, 0, -0.4 * swung); }
  }
  const { candles: lamps, ids } = church;
  const candles: ChurchLights = {
    ids,
    light: i => void lamps.light(i),
    snuff: i => lamps.snuff(i),
    move: (i, foot) => lamps.move(i, foot, Vector3.UpReadOnly),
    reset() {
      lamps.reset();
      const { x, y, z } = lamps.spots[ids.hand]!;
      lamps.move(ids.hand, { x, y, z }, Vector3.UpReadOnly);
      for (const i of ids.crown) lamps.move(i, { x: NAVE.x, y: -30, z: 0 }, Vector3.UpReadOnly);
    },
  };

  setMood('morning');
  return {
    marks, seat: SEAT, meshes, shadows, wreckage, surroundings, candles, setMood, setGate, update,
    get gate() {
      return gate;
    },
    get mood() {
      return mood;
    },
    setShutters: closed => wreckage.shut(closed),
    setCandle: setFlame,
    setWick(at) {
      uniform.wick.copyFrom(at ?? WICK);
      // Le soir, c'est elle qui dessine les ombres.
      if (hour.star.reach > 0) return;
      star.position.set(uniform.wick.x, uniform.wick.y + 0.32, uniform.wick.z);
      star.forceProjectionMatrixCompute();
    },
    setTable: laid => wreckage.table(laid),
    setLantern(at) {
      if (!at || !lantern) kindled = 0;
      lantern = at;
    },
    tearRoof(progress) {
      wreckage.pose(progress);
      if (progress > 0.12) setFlame(0);
      settle();
    },
    setDoor: open => wreckage.swing(open),
    setChamber: open => wreckage.chamber(open),
    setChest: there => wreckage.chest(there),
    setFence: up => court.mend(up),
    setGlow(at) {
      glow = at;
    },
    setFire(id, power) {
      blaze.power[id] = power;
    },
    follow({ x, y, z }) {
      if (!hour.roams) return;
      const { target } = hour.star, near = mood !== 'church' && z > -14;
      const to = near ? { x: target[0], y: target[1], z: target[2] } : { x, y, z: z - 2 };
      if (Math.abs(to.x - anchor.x) < STEP && Math.abs(to.z - anchor.z) < STEP) return;
      aimStar(near ? to : { x: Math.round(to.x / STEP) * STEP, y: Math.round(y), z: Math.round(to.z / STEP) * STEP });
      const [, up, , wide] = hour.air.zone;
      zone[0] = anchor.x; zone[1] = anchor.y - (near ? target[1] : 0) + up; zone[2] = anchor.z; zone[3] = wide;
      air.material.setArray4('zone', zone);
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
  const seen = house.meshes.filter(m => !/air|blaze/.test(m.name));
  for (const mood of MOODS) {
    house.setMood(mood);
    if (mood === 'evening') house.setCandle(1);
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
    house.update(0, 0);
    await scene.whenReadyAsync();
  }
  house.setMood('morning');
  house.update(0, 0);
  if (spare) {
    scene.activeCamera = null;
    spare.dispose();
  }
  return house;
}
