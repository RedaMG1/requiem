// @ts-nocheck
import { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Viewport } from '@babylonjs/core/Maths/math.viewport';
import { WANDERERS } from '../data/foes';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import '@babylonjs/core/Rendering/depthRendererSceneComponent';
import { Scene } from '@babylonjs/core/scene';
import '@babylonjs/loaders/glTF/2.0';
import { createRng } from '../core/rng';
import { createActor } from '../scene/actor';
import { createShafts } from '../scene/arena';
import { frameFov } from '../scene/camera';
import { createPipeline, LEADS } from '../scene/engine';
import { captureSurroundings, noiseTexture } from '../scene/environment';
import { createQuality, LEVELS, startLevel } from '../scene/quality';
import { createHaze, createLights, createSky, createWater, HAZE, WATER_Y } from './nature';
import { createCut } from './cut';
import { createFight } from './fight';
import { AREAS, areaAt, isSeen, seesWater } from './areas';
import { ALTARS, ceilingAt, FOES, GARDEN, GATE_Z, groundAt, isLow, ORCHARD, PLACE, sightline, slide, TREE, walkable, ZONES } from './plan';
import { createStages } from './stage';
import { canStrike, createWatcher, farthest, isAmbush, stepWatcher } from './watcher';
import { Gait, SPEED } from './gait';
import { NIGHTLIGHTS, REACH, tally } from './nightlights';
import { createSway } from './sway';
import { mix, smoothDamp, smoothstep, turnDamp, wrap } from './smooth';
import { createSound } from './sound';
import { createView } from './view';
import { loadTown, plainMaterial } from './stone';
import { createWanderer, createWorld } from './world';

const $ = id => document.getElementById(id);
const canvas = $('view');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Prépare le lieu et ses combats sur le moteur de la page. `tell` : ce qui se charge en ce moment. `ended` : le Veilleur est tombé. */
export async function createMap(engine, { touch, sharp, tell, ended }) {
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true; scene.skipPointerMovePicking = true;
  scene.clearColor = new Color4(...HAZE, 1); scene.fogMode = Scene.FOGMODE_EXP2; scene.fogDensity = 0.0062; scene.fogColor = new Color3(...HAZE);
  const camera = new TargetCamera('camera', new Vector3(0, 9, 62), scene); camera.minZ = 0.15; camera.maxZ = 800;

  // --- Lumières : la rosace, froide ; les flammes, chaudes ---
  const ambient = new HemisphericLight('ambient', new Vector3(0, 1, 0), scene); ambient.diffuse = new Color3(0.34, 0.42, 0.58); ambient.groundColor = new Color3(0.1, 0.085, 0.09); ambient.specular = Color3.Black(); ambient.intensity = 0.95;
  const moon = new DirectionalLight('moon', new Vector3(0.16, -0.5, 1).normalize(), scene); moon.diffuse = new Color3(0.52, 0.7, 0.95); moon.intensity = 2.3; moon.autoUpdateExtends = false; moon.autoCalcShadowZBounds = false;
  Object.assign(moon, { orthoLeft: -20, orthoRight: 20, orthoTop: 20, orthoBottom: -20, shadowMinZ: 1, shadowMaxZ: 90 });
  const lantern = new PointLight('lantern', new Vector3(), scene); lantern.diffuse = new Color3(1, 0.55, 0.24); lantern.range = 17;
  const glows = [0, 1, 2].map(i => { const l = new PointLight(`glow${i}`, new Vector3(0, -50, 0), scene); l.diffuse = new Color3(1, 0.47, 0.17); l.range = 13; l.intensity = 0; return l; });

  const world = createWorld(scene, await loadTown(scene));
  // La façade est à contre-jour : une lueur froide et rasante en dessine la pierre, et le feu du parvis la réchauffe par en bas.
  const relief = new DirectionalLight('relief', new Vector3(0.75, -0.42, -0.5).normalize(), scene); relief.diffuse = new Color3(0.4, 0.55, 0.8); relief.intensity = 1.5; relief.includedOnlyMeshes = world.minster;
  moon.excludedMeshes = world.minster;
  const noise = noiseTexture(scene);
  const sky = createSky(scene, noise);

  // Bougies qui flottent sur l'eau, par petits groupes.
  const rng = createRng(77), drift = [];
  for (let i = 0; i < 150; i++) { const s = rng.next() < 0.5 ? -1 : 1, far = rng.next() ** 1.7; drift.push({ x: s * (4.6 + far * 46), y: WATER_Y + 0.03, z: 12 + rng.next() * 62, lit: true, size: 0.75 + rng.next() * 0.5 }); const { x, z } = drift.at(-1); if ((Math.abs(x) < 13.4 && z < 15.5) || (x > -48 && x < -10 && z < 21.5) || (x < -34.6 && x > -39.4 && z < 28) || (x > 12 && x < 25.6 && z < 10.5)) drift.pop(); }
  // Et quelques-unes sur le canal, entre les ponts.
  for (let i = 0; i < 11; i++) drift.push({ x: 26 + rng.next() * 6, y: WATER_Y + 0.03, z: -26 + i * 2.7 + rng.next() * 1.6, lit: true, size: 0.75 + rng.next() * 0.5 });
  const floating = createLights(scene, drift, 'sea');
  const lights = createLights(scene, world.candles, 'path');
  const altars = createLights(scene, ALTARS.map(({ x, z }) => ({ x, y: 1.75, z, lit: false, size: 3.2, pool: 0.02 })), 'altar');
  // Le reflet se passe des boiseries et des dalles : dans l'eau ridée, on n'en voit rien.
  const water = createWater(scene, noise, [sky.dome, floating.flame, lights.flame, ...world.meshes.filter(m => /^(quay|alley|town|cathedral|rose|port|canal)/.test(m.name) && !/-(trim|paving|leaf)$/.test(m.name))]);
  const haze = createHaze(scene, noise);
  // Rais de la rosace, jusque sur la place.
  const shine = createShafts(scene, createRng(12)), beams = scene.getMeshByName('shafts');
  beams.unfreezeWorldMatrix(); beams.scaling.set(1.35, 3.25, 2.57); beams.position.set(0, 0, -50); beams.computeWorldMatrix(true); beams.freezeWorldMatrix(); beams.alwaysSelectAsActiveMesh = true;

  // --- Le personnage ---
  const hero = await createActor(scene, { ...LEADS.brother, idle: 'Idle', position: new Vector3(0, 0, 44) }, null);
  for (const m of hero.weapon.meshes) m.setEnabled(false);
  for (const m of hero.meshes) { m.receiveShadows = true; m.alwaysSelectAsActiveMesh = true; }
  const hand = hero.root.getDescendants(false).find(n => n.name === 'handslot.l');
  const lampRoot = new TransformNode('lamp', scene);
  const iron = world.materials.iron, fire = plainMaterial(scene, 'lampfire', [0, 0, 0], 1, 0, [3.4, 1.45, 0.42]);
  const lampParts = [[0.34, 0.34, 0.05, 0], [0.3, 0.12, 0.12, 0.42], [0.05, 0.05, 0.2, 0.52]].map(([b, t, h, y]) => { const m = CreateCylinder('lp', { height: h, diameterBottom: b, diameterTop: t, tessellation: 8 }, scene); m.position.y = y - 0.62; m.material = iron; return m; });
  for (let i = 0; i < 4; i++) { const m = CreateCylinder('lb', { height: 0.4, diameter: 0.03, tessellation: 5 }, scene); const a = i * Math.PI / 2 + 0.78; m.position.set(Math.cos(a) * 0.14, -0.4, Math.sin(a) * 0.14); m.material = iron; lampParts.push(m); }
  lampParts.splice(0, 7, Mesh.MergeMeshes(lampParts, true)); // tout le fer en un seul dessin
  const bulb = CreateSphere('bulb', { diameter: 0.2, segments: 8 }, scene); bulb.position.y = -0.4; bulb.scaling.y = 1.4; bulb.material = fire; lampParts.push(bulb);
  for (const m of lampParts) { m.parent = lampRoot; m.isPickable = false; }

  hero.update(0, null);
  const gait = new Gait(hero.root), sway = createSway(hero.meshes.find(m => m.name === 'Corps') ?? hero.meshes[0]);

  // --- Les veilleurs errants ---
  const foes = FOES.map(({ path, home, safe }) => Object.assign(createWatcher(path), { home, safe, area: areaAt(...path[0]), shade: false, look: createWanderer(scene, world.materials), gone: 0, heat: 0, bow: 0 }));

  const shadows = new ShadowGenerator(1024, moon); shadows.usePercentageCloserFiltering = true; shadows.bias = 0.004; shadows.normalBias = 0.03; shadows.darkness = 0.25;
  for (const m of [...world.casters, ...hero.meshes.slice(0, -1), ...foes.flatMap(f => f.look.parts)]) shadows.addShadowCaster(m, false);

  scene.activeCamera = camera;
  const pipeline = createPipeline(scene);
  pipeline.imageProcessing.exposure = 1.95; pipeline.imageProcessing.vignetteWeight = 2.6;
  await captureSurroundings(scene, [sky.dome, ...world.meshes]).catch(e => console.warn('reflets', e));
  scene.environmentIntensity = 0.8;

  // --- Ce qu'on dessine : seulement ce qui peut se voir d'ici (voir `areas.ts`) ---
    let area = '';
  const heroParts = hero.meshes.slice(0, -1), zoned = world.meshes.map(m => [m, m.group]);
  const enterArea = name => {
    if (name === area) return; area = name; const { see, cast } = AREAS[name];
    for (const [m, zone] of zoned) m.setEnabled(isSeen(zone, see));
    solid = zoned.filter(([m, zone]) => cast.includes(zone) && world.casters.includes(m) && m.material !== world.kinds.glow).map(([m]) => m); castShadows();
  };
  /** Ce qui fait une ombre : le héros, le décor d'ici, et les seuls veilleurs assez proches pour que la leur se voie. */
  let solid = [];
  const castShadows = () => { const list = shadows.getShadowMap().renderList; list.length = 0; list.push(...heroParts); for (const f of foes) if (f.shade) for (const m of f.look.parts) if (m !== f.look.flame) list.push(m); list.push(...solid); };
  // --- Finesse de l'image : elle s'adapte à l'appareil, comme dans le combat ---
  const quality = createQuality(startLevel(touch));
  const setQuality = index => { const l = LEVELS[index]; engine.setHardwareScalingLevel(sharp * l.scale); pipeline.samples = l.samples; pipeline.fxaaEnabled = l.samples === 1; water.reflect(l.reflections); haze.setEnabled(l.mist); if (shadows.mapSize !== l.shadows) shadows.mapSize = l.shadows; };
  setQuality(quality.level);

  // --- Commandes ---
  const keys = new Set(), stick = { id: null, x: 0, y: 0 };
  const view = createView(canvas, touch);
  const KEYS = { KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', ShiftLeft: 'run', ShiftRight: 'run' };
  addEventListener('keydown', e => { const k = KEYS[e.code]; if (k) { keys.add(k); e.preventDefault(); } if (mode !== 'map') return; if (e.code === 'KeyM' && !e.repeat) togglePlan(); if ((e.code === 'KeyF' || e.code === 'KeyE') && !e.repeat) act(); });
  addEventListener('keyup', e => { const k = KEYS[e.code]; if (k) keys.delete(k); });
  const knob = $('stick').firstElementChild;
  const letGo = () => { stick.id = null; stick.x = stick.y = 0; knob.style.transform = ''; $('stick').style.cssText = ''; };
  addEventListener('blur', () => { keys.clear(); letGo(); });
  const drag = e => { let x = (e.clientX - stick.ox) / 52, y = (e.clientY - stick.oy) / 52; const n = Math.hypot(x, y); if (n > 1) { x /= n; y /= n; } stick.x = x; stick.y = y; knob.style.transform = `translate(${x * 39}px,${y * 39}px)`; };
  canvas.addEventListener('pointerdown', e => {
    if (mode !== 'map') return;
    // Souris capturée : le clic gauche agit, comme dans tous les jeux d'action.
    if (e.pointerType === 'mouse') { if (e.button === 0 && view.mode !== 'none') act(); return; }
    canvas.setPointerCapture(e.pointerId);
    if (e.clientX < innerWidth * 0.5 && stick.id === null) { stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; $('stick').style.cssText = `left:${e.clientX - 62}px;top:${e.clientY - 62}px;bottom:auto`; }
    else view.grab(e);
  });
  canvas.addEventListener('pointermove', e => { if (e.pointerId === stick.id) drag(e); else view.drag(e); });
  for (const name of ['pointerup', 'pointercancel']) canvas.addEventListener(name, e => { if (e.pointerId === stick.id) letGo(); view.drop(e); });

  // --- Ce que le joueur lit ---
  let sayUntil = 0, placeUntil = 0, shownPlace = '', time = 0;
  const say = (text, s = 4) => { $('say').textContent = text; $('say').style.opacity = 1; sayUntil = time + s; };
  const announce = name => { if (!name || name === shownPlace) return; shownPlace = name; $('place').textContent = name; $('place').style.opacity = 1; placeUntil = time + 2.6; };
  const sound = createSound(); // Il choisit aussi la musique, jouée par le combat.

  // --- Le plan de dev : la même carte, vue de dessus ---
  const plan = $('plan'), pen = plan.getContext('2d'), scale = 2.35, PX = x => 176 + x * scale, PZ = z => 254 + z * scale;
  const togglePlan = () => { const on = plan.classList.toggle('on'); $('planBtn').setAttribute('aria-pressed', on); };
  const drawPlan = () => {
    if (!plan.classList.contains('on')) return;
    pen.clearRect(0, 0, 352, 380); pen.fillStyle = '#3b3540';
    for (const { x0, x1, z0, z1 } of ZONES) pen.fillRect(PX(x0), PZ(z0), (x1 - x0) * scale, (z1 - z0) * scale);
    pen.beginPath(); pen.arc(PX(PLACE.x), PZ(PLACE.z), PLACE.r * scale, 0, 7); pen.fill();
    pen.fillStyle = '#17231a'; pen.fillRect(PX(GARDEN.x0), PZ(GARDEN.z0), (GARDEN.x1 - GARDEN.x0) * scale, (GARDEN.z1 - GARDEN.z0) * scale); pen.beginPath(); pen.arc(PX(TREE.x), PZ(TREE.z), TREE.r * scale, 0, 7); pen.fill();
    for (const { x, z, r } of ORCHARD) { pen.beginPath(); pen.arc(PX(x), PZ(z), r * scale * 2, 0, 7); pen.fill(); }
    if (!state.gate) { pen.fillStyle = '#b98a3a'; pen.fillRect(PX(-5), PZ(GATE_Z) - 2, 10 * scale, 4); }
    ALTARS.forEach(({ x, z }, i) => { pen.fillStyle = state.flames[i] ? '#ffcf6b' : '#5b4a2c'; pen.strokeStyle = '#e8b04a'; pen.lineWidth = 2; pen.beginPath(); pen.arc(PX(x), PZ(z), 6, 0, 7); pen.fill(); pen.stroke(); });
    NIGHTLIGHTS.forEach(({ x, z }, k) => { if (!state.nightlights[k]) return; pen.fillStyle = '#ffcf6b'; pen.beginPath(); pen.arc(PX(x), PZ(z), 3, 0, 7); pen.fill(); });
    for (const f of foes) { if (f.dead) continue; const [x, z] = [PX(f.x), PZ(f.z)]; pen.fillStyle = f.mood === 'calm' ? 'rgba(232,217,168,.2)' : 'rgba(224,67,76,.4)'; pen.beginPath(); pen.moveTo(x, z); pen.arc(x, z, 9 * scale, Math.PI / 2 - f.a - 0.68, Math.PI / 2 - f.a + 0.68); pen.fill(); pen.fillStyle = '#d8d0c2'; pen.beginPath(); pen.arc(x, z, 5, 0, 7); pen.fill(); }
    pen.save(); pen.translate(PX(pos.x), PZ(pos.z)); pen.rotate(-face.value); pen.fillStyle = '#e0434c'; pen.strokeStyle = '#ffd9a0'; pen.lineWidth = 2; pen.beginPath(); pen.moveTo(0, 13); pen.lineTo(9, -9); pen.lineTo(0, -4); pen.lineTo(-9, -9); pen.closePath(); pen.fill(); pen.stroke(); pen.restore();
  };

  // --- La partie ---
  const START = { x: 0, z: 44 };
  const pos = new Vector3(START.x, 0, START.z), eye = camera.position.clone(), aim = new Vector3(0, 9, 0);
  /** Vitesse au sol et orientation : chacune a son amorti, rien ne change d'un coup. */
  const vx = { value: 0, speed: 0 }, vz = { value: 0, speed: 0 }, face = { value: Math.PI, speed: 0 };
  const lean = { value: 0, speed: 0 }, bank = { value: 0, speed: 0 }, ahead = { value: 0, speed: 0 }, height = { value: 0, speed: 0 }, pace = { value: 0, speed: 0 };
  const follow = { x: { value: 0, speed: 0 }, y: { value: 0, speed: 0 }, z: { value: 44, speed: 0 }, dist: { value: 6, speed: 0 }, wide: { value: 0, speed: 0 }, side: { value: 1, speed: 0 }, yaw: { value: 0, speed: 0 } };
  const wideEye = new Vector3(), wantEye = new Vector3(), wantAim = new Vector3(), farAim = new Vector3(0, 20, -60);
  const floorAt = (forward, side) => { const s = Math.sin(face.value), c = Math.cos(face.value), k = 1.05; return clamp((groundAt(pos.x + (s * forward + c * side) * k, pos.z + (c * forward - s * side) * k) - pos.y) / k, -0.5, 0.5); };
  const body = { x: 0, z: 0, vx: 0, vz: 0 }, picked = [null, null, null], NOTHING = { x: 0, y: -50, z: 0, far: true };
  let intro = 0, playing = false, held = 0, bellAt = 14, gateOpen = 0, punch = 0, lookAgain = 0, smoothDt = 1 / 60;
  const state = { flames: ALTARS.map(() => false), nightlights: NIGHTLIGHTS.map(() => 0), gate: false, ended: false, told: false, warned: false };
  /** Allume les fenêtres autour d'une veilleuse, sur la carte et dans les décors de combat. */
  const wake = (k, share) => { state.nightlights[k] = share; for (const tell of world.stuff.wakers) tell(k, share); };
  /** 'map' : on se promène. 'cine' : un geste se joue. 'fight' : le combat tient l'écran. 'away' : voile fermé entre les deux. */
  let mode = 'map', cine = null, offer = null, safe = 0, spotted = null, spotUntil = 0;
  /** Les flammes qui manquent, dites en clair : « au cloître, au verger et à la chapelle ». */
  const missing = () => ALTARS.filter((_, i) => !state.flames[i]).map(a => a.where).join(', ').replace(/, ([^,]*)$/, ' et $1');
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cut = createCut($('cut'), still);
  let fight = null;
  const reset = () => {
    pos.set(START.x, 0, START.z); view.reset(); for (const k of [vx, vz, lean, bank, ahead, height, pace]) k.value = k.speed = 0; face.value = Math.PI; face.speed = 0; follow.x.value = START.x; follow.y.value = 0; follow.z.value = START.z; intro = 0; held = 0; gateOpen = 0; Object.assign(state, { flames: ALTARS.map(() => false), gate: false, ended: false, told: false, warned: false }); cine = null; world.portal.setEnabled(false);
    lights.reset(); altars.reset(); NIGHTLIGHTS.forEach((_, k) => wake(k, 0)); shownPlace = '';
    for (const f of foes) { f.dead = false; calm(f); f.look.root.setEnabled(true); f.look.root.scaling.setAll(1); }
    for (const l of world.leaves) l.rotation.y = 0;
  };

  /** Il oublie tout et reprend sa ronde, au plus loin du joueur. */
  const calm = f => { const { x, z, a, turn, next, mood, body } = createWatcher(f.path, farthest(f.path, pos.x, pos.z)); Object.assign(f, { x, z, a, turn, next, mood, body, since: 0, wait: 0, blind: 0, gone: 0, bow: 0 }); };

  // --- Agir : frapper la première, ou pousser les portes ---
  const DOOR = { z: -93.4, stop: -97.1 };
  /** Ce que la touche ferait maintenant. */
  const possible = () => {
    if (mode !== 'map' || !playing || intro < 1) return null;
    if (pos.z < DOOR.z && Math.abs(pos.x) < 4.6) return { kind: 'door', label: 'Pousser les portes' };
    const hero = { x: pos.x, z: pos.z, a: face.value };
    let best = null, near = Infinity;
    for (const f of foes) { const d = Math.hypot(f.x - pos.x, f.z - pos.z); if (d < near && canStrike(f, hero)) { near = d; best = f; } }
    if (best) return { kind: 'strike', foe: best, label: isAmbush(best) ? 'Frapper dans le dos' : 'Frapper le premier' };
    const find = NIGHTLIGHTS.findIndex(({ x, z }, k) => !state.nightlights[k] && Math.hypot(x - pos.x, z - pos.z) < REACH);
    return find < 0 ? null : { kind: 'nightlight', find, label: 'Allumer la veilleuse' };
  };
  const showOffer = next => {
    if (next?.label === offer?.label) { offer = next; return; }
    offer = next; $('act').hidden = !next; if (next) $('actLabel').textContent = next.label;
  };
  const act = () => { const now = possible(); if (!now) return; if (now.kind === 'door') pushDoors(); else if (now.kind === 'nightlight') kindle(now.find); else strike(now.foe); };
  /** Une veilleuse de plus : ses bougies prennent, puis les fenêtres du quartier. */
  function kindle(k) {
    lights.spots.forEach((q, i) => { if (q.find === k) lights.light(i); }); sound.candle(); sound.flame(); punch = 0.35; wake(k, 0.001);
    const lit = state.nightlights.filter(Boolean).length; say(tally(lit), lit === NIGHTLIGHTS.length ? 7 : 4.5); if (lit === NIGHTLIGHTS.length) sound.bell();
  }
  const enterCine = next => { mode = 'cine'; cine = { t: 0, slow: 1, ...next }; showOffer(null); $('spot').hidden = true; spotted = null; keys.clear(); letGo(); };

  /** Elle bondit et frappe. Le coup porté, l'image se fend et le combat commence. */
  function strike(f) {
    const dx = f.x - pos.x, dz = f.z - pos.z, d = Math.hypot(dx, dz) || 1, ambush = isAmbush(f);
    for (const m of hero.weapon.meshes) m.setEnabled(true);
    hero.play('Taille', { fadeMs: 70, speed: 1.35 }); fight.play('windupSlash', { volume: 0.55, rate: 1.25 });
    enterCine({ kind: 'strike', foe: f, opening: ambush ? 'ambush' : 'first', hit: 0.42, end: 0.74, color: '#ffd68a', x0: pos.x, z0: pos.z, x1: f.x - dx / d * 1.95, z1: f.z - dz / d * 1.95, a: Math.atan2(dx, dz) });
  }
  /** Il l'a rattrapée : c'est lui qui frappe. */
  function caught(f) {
    const dx = pos.x - f.x, dz = pos.z - f.z, d = Math.hypot(dx, dz) || 1;
    fight.play('swingHeavy', { volume: 0.7 });
    enterCine({ kind: 'caught', foe: f, opening: 'caught', hit: 0.24, end: 0.58, color: '#ff5a4a', x0: pos.x, z0: pos.z, x1: pos.x + dx / d * 1.5, z1: pos.z + dz / d * 1.5, a: Math.atan2(-dx, -dz) });
  }
  function pushDoors() { enterCine({ kind: 'door', end: 3.3, wide: false }); say('', 0); }

  /** Les gestes qui mènent au combat. Rend le temps du jeu, plus lent autour du choc. */
  const playCine = dt => {
    const c = cine, f = c.foe; c.t += dt;
    if (c.kind === 'door') {
      const k = smoothstep(1.0, 2.9, c.t); world.portal.setEnabled(k > 0); world.portal.scaling.x = 0.5 + 4.3 * k; world.portal.material.emissiveColor.set(3.4 + 5 * k, 2.1 + 3.6 * k, 1.05 + 2.2 * k);
      if (!c.wide && c.t > 1.0) { c.wide = true; sound.gate(); fight.play('crack', { volume: 0.35, rate: 0.6 }); }
      view.look(view.yaw + wrap(-view.yaw) * Math.min(1, dt * 2.4), mix(view.pitch, 0.02, Math.min(1, dt * 2)));
      if (c.t >= c.end - 0.75 && !c.veiled) { c.veiled = true; void cut.shade(1, 700, '#ffe3b4').then(() => startFight(() => fight.watcher()).then(() => cut.shade(0, 1300))); }
      return;
    }
    const near = smoothstep(0.05, c.hit, c.t);
    if (c.kind === 'strike') { height.value = groundAt(pos.x, pos.z); pos.set(mix(c.x0, c.x1, near), groundAt(pos.x, pos.z), mix(c.z0, c.z1, near)); }
    else { const back = smoothstep(c.hit * 0.55, c.end * 0.8, c.t); pos.x = mix(c.x0, c.x1, back); pos.z = mix(c.z0, c.z1, back); f.bow = smoothstep(0, c.hit, c.t); }
    turnDamp(face, c.a, 0.05, dt); vx.value = vz.value = 0;
    if (!c.struck && c.t >= c.hit) {
      c.struck = true; punch = 1; c.slow = 0.22;
      $('flash').classList.toggle('gold', c.kind === 'strike'); f.heat = 2.4;
      if (c.kind === 'strike') { f.bow = -0.7; fight.play('slash'); fight.play('strike', { volume: 0.9 }); } else { hero.play('Hit_A', { fadeMs: 40 }); fight.play('hit'); }
      sound.clash(c.kind === 'caught');
    }
    if (c.t >= c.end && !c.over) { c.over = true; scene.render(); void cut.play(canvas, c.color, () => startFight(() => fight.wanderer(foes.indexOf(f), c.opening))); }
  };

  /** Le combat prend l'écran, les touches et la musique. */
  async function startFight(begin) {
    mode = 'fight'; sound.battle(cine.kind === 'door'); document.exitPointerLock?.(); document.body.classList.add('fighting'); $('place').style.opacity = $('say').style.opacity = $('flash').style.opacity = 0; begin();
  }
  /** Le combat rend l'écran. */
  async function backToMap(outcome) {
    mode = 'away'; const c = cine; cine = null;
    await cut.shade(1, 420, '#07080c');
    document.body.classList.remove('fighting'); setQuality(quality.level); quality.settle();
    for (const m of hero.weapon.meshes) m.setEnabled(false);
    hero.play('Idle', { loop: true, fadeMs: 0 }); punch = 0; world.portal.setEnabled(false);
    for (const k of [vx, vz, lean, bank, ahead, pace]) k.value = k.speed = 0;
    if (c.kind === 'door' && outcome === 'victory') {
      state.ended = true; playing = false; mode = 'map';
      ended();
      return void cut.shade(0, 700);
    }
    const f = c.foe;
    if (outcome === 'victory') { f.dead = true; f.gone = 0; f.mood = 'calm'; f.bow = 0; for (const other of foes) if (other !== f && !other.dead) calm(other); }
    else {
      const [x, z, a] = c.kind === 'door' ? [0, -90.5, Math.PI] : f.safe;
      pos.set(x, groundAt(x, z), z); face.value = a; for (const other of foes) if (!other.dead) calm(other);
    }
    face.speed = 0; height.value = pos.y; height.speed = 0; follow.x.value = pos.x; follow.z.value = pos.z; follow.y.value = pos.y; view.look(face.value - Math.PI, 0.13);
    safe = 1.6; mode = 'map'; void view.capture(); last = performance.now();
    if (outcome === 'victory') say(foes.every(o => o.dead) ? 'Plus aucun veilleur ne marche dehors.' : WANDERERS[foes.indexOf(f)].farewell, 4.5);
    else say(c.kind === 'door' ? 'Te revoilà sur le parvis. Les portes sont toujours là.' : outcome === 'fled' ? 'Tu as fui. Il a repris sa ronde.' : 'Tu te relèves un peu plus loin. Il a repris sa ronde.', 5);
    await cut.shade(0, 900);
  }
  
  const AWAY = { x: 0, z: 90, pace: 0 }, seesThrough = (x0, z0, x1, z1) => sightline(x0, z0, x1, z1, state.gate);
  /** Ce que la carte donne à entendre, une fois par image. */
  const hearing = { x: 0, z: 0, yaw: 0, pace: 0, landed: false, area: 'jetty', foes };
  const update = real => {
    if (cine) playCine(real);
    if (mode === 'fight') return;
    const dt = cine ? real * cine.slow : real;
    time += dt; safe = Math.max(0, safe - dt);
    if (playing) { intro = Math.min(1, intro + dt / 6.5); if (intro > 0.15 && intro - dt / 6.5 <= 0.15) announce('La jetée'); if (time > bellAt) { sound.bell(); bellAt = time + 26 + Math.random() * 14; } }
    held = Math.max(0, held - dt); punch = Math.max(0, punch - dt * 1.6);
    // Déplacement, dans le repère de la caméra.
    let mx = stick.x + (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0), my = -stick.y + (keys.has('u') ? 1 : 0) - (keys.has('d') ? 1 : 0), run = keys.has('run');
    const pad = navigator.getGamepads?.()[0];
    if (pad) { const dead = v => (Math.abs(v) > 0.16 ? (v - Math.sign(v) * 0.16) / 0.84 : 0); mx += dead(pad.axes[0]); my -= dead(pad.axes[1]); view.spin(dead(pad.axes[2] ?? 0) * dt * 2.7, dead(pad.axes[3] ?? 0) * dt * 1.7); run ||= pad.buttons[7]?.pressed || pad.buttons[10]?.pressed; }
    view.update(dt);
    const yaw = view.yaw;
    let amount = Math.min(1, Math.hypot(mx, my)); if (amount < 0.1 || !playing || state.ended || held > 0) amount = 0; if (cine) amount = cine.kind === 'door' && pos.z > DOOR.stop ? 1 : 0;
    if (stick.id !== null && amount > 0.9) run = true;
    if (cine) run = false;
    const want = amount === 0 ? 0 : cine ? SPEED.stroll : run ? SPEED.sprint : SPEED.jog * Math.max(0.35, amount), course = amount === 0 ? face.value : cine ? Math.atan2(-pos.x, DOOR.stop - 0.6 - pos.z) : yaw + Math.PI - Math.atan2(mx, my);
    // Vitesse : elle part vite, s'arrête un peu plus vite encore, et tourne sans angle.
    const ease = amount > 0 ? (run ? 0.24 : 0.17) : 0.13, ox = vx.value, oz = vz.value;
    smoothDamp(vx, Math.sin(course) * want, ease, dt); smoothDamp(vz, Math.cos(course) * want, ease, dt);
    const bx = pos.x, bz = pos.z; body.x = pos.x + vx.value * dt; body.z = pos.z + vz.value * dt; body.vx = vx.value; body.vz = vz.value;
    slide(body, 0.62, state.gate); pos.x = body.x; pos.z = body.z; vx.value = body.vx; vz.value = body.vz;
    pos.y = smoothDamp(height, groundAt(pos.x, pos.z), 0.07, dt);
    const moved = smoothDamp(pace, Math.max(Math.hypot(pos.x - bx, pos.z - bz) / Math.max(dt, 1e-4), amount > 0 && Math.abs(wrap(course - face.value)) > 0.5 ? SPEED.jog * 0.6 : 0), 0.1, dt); // en demi-tour, elle continue de poser ses pas
    // Elle se tourne vers sa route, se penche dans les virages, et son regard y arrive avant son corps.
    const turning = face.speed; if (amount > 0) turnDamp(face, course, run ? 0.13 : 0.16, dt); else smoothDamp(face, face.value, 0.1, dt);
    const gesture = cine && cine.kind !== 'door', s = Math.sin(face.value), c = Math.cos(face.value), push = ((vx.value - ox) * s + (vz.value - oz) * c) / Math.max(dt, 1e-3);
    smoothDamp(lean, clamp(push * 0.012, -0.16, 0.2), 0.14, dt); smoothDamp(bank, clamp(-turning * moved * 0.011, -0.24, 0.24), 0.13, dt);
    smoothDamp(ahead, amount > 0 ? clamp(wrap(course - face.value) * 0.8, -0.8, 0.8) : clamp(wrap(yaw + Math.PI - face.value) * 0.35, -0.5, 0.5), 0.16, dt);
    hero.root.position.copyFrom(pos); hero.root.rotation.y = face.value; hero.update(dt * 1000, null);
    // Pendant un geste, c'est l'animation qui tient le corps, pas la marche.
    if (!gesture) gait.update(dt, moved, lean.value, bank.value, ahead.value, floorAt);
    sway.update(dt, vx.value, vz.value, gait.phase, moved);
    // La lanterne pend de sa main, avec un léger balancement.
    hand.computeWorldMatrix(true); lampRoot.position.copyFrom(hand.getAbsolutePosition()); lampRoot.position.x += c * 0.1; lampRoot.position.z -= s * 0.1;
    lampRoot.rotation.set(-lean.value * 1.2 + Math.sin(gait.phase * 12.57) * 0.05 * Math.min(1, moved), face.value, bank.value * 1.3 + Math.sin(gait.phase * 6.28) * 0.09 * Math.min(1, moved));
    lantern.position.set(lampRoot.position.x + s * 0.35, lampRoot.position.y - 0.1, lampRoot.position.z + c * 0.35); lantern.intensity = 46 * (0.92 + 0.06 * Math.sin(time * 9.1) + 0.04 * Math.sin(time * 21.7));

    // Les bougies s'allument à son passage.
    if (playing) for (let i = 0; i < lights.spots.length; i++) { const q = lights.spots[i]; if (q.find !== undefined) continue; const r = q.z < -84 ? 13 : q.z < -64 ? 7.6 : q.y > 2.5 ? 7 : 4.6; if ((q.x - pos.x) ** 2 + (q.z - pos.z) ** 2 < r * r && lights.light(i)) sound.candle(); }
    ALTARS.forEach(({ x, z }, i) => {
      if (state.flames[i] || Math.hypot(x - pos.x, z - pos.z) > 3.7) return;
      state.flames[i] = true; altars.light(i); sound.flame(); punch = 0.6;
      if (state.flames.every(Boolean)) { state.gate = true; sound.gate(); say('Toutes les flammes brûlent. Au nord de la place, la grille s’ouvre.', 6); } else say(`Une flamme brûle. Il en manque ${missing()}.`, 6);
    });
    for (let k = 0; k < NIGHTLIGHTS.length; k++) { const share = state.nightlights[k]; if (share > 0 && share < 1) wake(k, Math.min(1, share + dt / 2.8)); }
    if (state.gate) { gateOpen = Math.min(1, gateOpen + dt / 3.2); const e = gateOpen * gateOpen * (3 - 2 * gateOpen); world.leaves.forEach((l, i) => { l.rotation.y = (i ? 1 : -1) * e * 1.75; }); }
    if (!state.gate && !state.told && Math.abs(pos.x) < 5 && Math.abs(pos.z - GATE_Z) < 2.6) { state.told = true; say(`Fermée. Il manque une flamme ${missing()}.`, 7); }

    // Veilleurs errants : ronde, doute, poursuite. La lanterne dit leur humeur.
    const prey = { x: pos.x, z: pos.z, pace: moved };
    foes.forEach((f, i) => {
      const { root, fire } = f.look;
      if (f.dead) { if (!root.isEnabled()) return; f.gone += dt; const k = smoothstep(0.5, 2.3, f.gone); root.position.set(f.x, groundAt(f.x, f.z) - 0.1 * k, f.z); root.scaling.set(1 + 0.25 * k, Math.max(0.03, 1 - k), 1 + 0.25 * k); fire.emissiveColor.set(3.2 * (1 - k), 1.3 * (1 - k), 0.35 * (1 - k)); if (f.gone > 3.6) root.setEnabled(false); return; }
      const d = Math.hypot(f.x - pos.x, f.z - pos.z), mine = cine?.foe === f;
      // Trop loin, ou derrière trop de murs : il continue sa ronde, mais on ne le dessine pas.
      const seen = d < 42 && isSeen(f.area, AREAS[area || 'jetty'].see); if (root.isEnabled() !== seen) root.setEnabled(seen);
      const shade = seen && d < 24; if (f.shade !== shade) { f.shade = shade; castShadows(); }
      if (!cine && playing && safe === 0 && intro === 1) {
        const said = d < 30 ? stepWatcher(f, prey, f.home, dt, seesThrough) : stepWatcher(f, AWAY, f.home, dt, seesThrough);
        if (said === 'noticed') { spotted = f; spotUntil = time + 1.1; fight.play('windupPierce', { volume: 0.5 }); }
        if (said === 'lost') fight.play('snuff', { volume: 0.5 });
        if (said === 'caught') caught(f);
        if (d < 15 && !state.warned && f.mood === 'calm') { state.warned = true; say('Un veilleur. Près de lui, ne sprinte pas : il t’entendrait. S’il te voit, il frappe le premier.', 7); }
      } else if (!cine && !playing) stepWatcher(f, AWAY, f.home, dt, seesThrough);
      const hot = f.mood === 'alert' || f.mood === 'chase' || mine ? 1 : f.mood === 'search' ? 0.45 : 0; f.heat += (hot - f.heat) * Math.min(1, dt * 9);
      const beat = 1 + f.heat * 0.35 * Math.sin(time * 19); fire.emissiveColor.set((3.2 + 7 * f.heat) * beat, 1.3 - 0.5 * f.heat, 0.35 - 0.2 * f.heat);
      f.look.flame.scaling.y = 1 + 0.55 * f.heat + 0.1 * Math.sin(time * 14 + i);
      const reel = f.bow < 0 ? f.bow * 0.55 : f.bow * 0.42, step = f.bow > 0 ? f.bow * 0.3 : f.bow * 0.35;
      root.position.set(f.x + Math.sin(f.a) * step, groundAt(f.x, f.z) + 0.06 + 0.07 * Math.sin(time * 1.7 + i * 2) + (f.mood === 'alert' ? 0.16 * Math.sin(Math.PI * Math.min(1, f.since / 0.3)) : 0), f.z + Math.cos(f.a) * step);
      root.rotation.set((f.mood === 'chase' ? 0.17 : 0.03) + reel, f.a, 0.02 * Math.sin(time * 1.3));
    });
    if (playing && !gesture) { hearing.x = pos.x; hearing.z = pos.z; hearing.yaw = yaw; hearing.pace = moved; hearing.landed = gait.landed; hearing.area = areaAt(pos.x, pos.z); sound.update(dt, hearing); }
    showOffer(possible());
    $('flash').style.opacity = punch * 0.8;

    // Où sommes-nous ?
    if (playing && intro > 0.2) { const at = ZONES.find(z => z.name && pos.x > z.x0 && pos.x < z.x1 && pos.z > z.z0 && pos.z < z.z1); announce(Math.hypot(pos.x - PLACE.x, pos.z - PLACE.z) < PLACE.r - 1 ? PLACE.name : at?.name); }
    if (time > sayUntil) $('say').style.opacity = 0; if (time > placeUntil) $('place').style.opacity = 0;

    // --- Caméra : elle suit le corps avec un peu de souplesse, et l'œil suit la souris sans retard ---
    const portrait = engine.getAspectRatio(camera) < 1, far = (portrait ? 7.4 : 6) * view.zoom, pitch = view.pitch;
    if (amount > 0) view.trail(smoothDamp(follow.yaw, clamp(wrap(face.value - Math.PI - yaw), -1.2, 1.2) * 0.75, 0.5, dt) * dt); else smoothDamp(follow.yaw, 0, 0.25, dt);
    smoothDamp(follow.x, pos.x, 0.09, dt); smoothDamp(follow.z, pos.z, 0.09, dt); smoothDamp(follow.y, pos.y, 0.2, dt); smoothDamp(follow.wide, smoothstep(4.4, 8.2, moved), 0.4, dt);
    const cy = Math.cos(pitch), ex = Math.sin(yaw) * cy, ez = Math.cos(yaw) * cy, ey = Math.sin(pitch);
    const tx = follow.x.value, ty = follow.y.value + 2.25, tz = follow.z.value, reach = clear(tx, tz, ex, ez, far + 0.4 * follow.wide.value);
    // Un mur approche : elle avance vite. La place revient : elle recule lentement.
    smoothDamp(follow.dist, reach, reach < follow.dist.value ? 0.07 : 0.55, dt);
    const dist = follow.dist.value * (1 - punch * 0.12), px = tx + ex * dist, pz = tz + ez * dist, ox1 = Math.cos(yaw) * 0.55, oz1 = -Math.sin(yaw) * 0.55;
    // Elle regarde par-dessus l'épaule droite, sauf si un mur est là : elle se recentre alors, au lieu d'entrer dedans.
    let side = 1; while (side > -0.7 && !free(px + ox1 * side, pz + oz1 * side)) side -= 0.4;
    smoothDamp(follow.side, side, side < follow.side.value ? 0.06 : 0.4, dt);
    const sx = ox1 * follow.side.value, sz = oz1 * follow.side.value, e = intro * intro * (3 - 2 * intro);
    wantEye.set(tx + ex * dist + sx, Math.max(groundAt(tx, tz + ez * dist) + 0.35, ty + ey * dist + 0.25), tz + ez * dist + sz);
    wantEye.y = Math.min(wantEye.y, ceilingAt(wantEye.x, wantEye.z));
    wantAim.set(tx + sx - ex * 3, ty + 0.55 - ey * 3, tz + sz - ez * 3);
    if (intro < 1) { wideEye.set(5.5 * (1 - e), 7.5, 63); Vector3.LerpToRef(wideEye, wantEye, e, eye); Vector3.LerpToRef(farAim, wantAim, e, aim); } else { eye.copyFrom(wantEye); aim.copyFrom(wantAim); }
    camera.position.copyFrom(eye); if (punch > 0) camera.position.addInPlaceFromFloats(Math.sin(time * 71) * 0.05 * punch, Math.sin(time * 83) * 0.05 * punch, 0);
    camera.setTarget(aim); camera.fov = frameFov(0.95 + 0.11 * follow.wide.value, engine.getAspectRatio(camera));

    if (spotted) {
      if (time > spotUntil || spotted.dead) { spotted = null; $('spot').hidden = true; }
      else {
        const p = Vector3.Project(mark.set(spotted.x, groundAt(spotted.x, spotted.z) + 4.95, spotted.z), Matrix.IdentityReadOnly, camera.getTransformationMatrix(), SCREEN), behind = Vector3.Dot(mark.subtractInPlace(camera.position), ahead3()) < 0;
        const x = behind ? (p.x > 0.5 ? 0.06 : 0.94) : clamp(p.x, 0.06, 0.94), y = behind ? 0.55 : clamp(p.y, 0.2, 0.8);
        $('spot').hidden = false; $('spot').style.transform = `translate(${(x * innerWidth).toFixed(1)}px, ${(y * innerHeight).toFixed(1)}px) translate(-50%, -100%)`;
      }
    }

    // Trois lueurs suivent les bougies allumées les plus proches. Le choix se refait quelques fois par seconde.
    lookAgain -= dt; if (lookAgain <= 0) { lookAgain = 0.2; choose(); }
    for (let i = 0; i < 3; i++) {
      const l = glows[i], p = picked[i] ?? NOTHING, here = (l.position.x - p.x) ** 2 + (l.position.z - p.z) ** 2 < 0.36;
      if (!here && l.intensity < 1) { l.position.set(p.x, p.y + 0.95, p.z); }
      const goal = here && !p.far ? 20 * (p.strong ?? 1) * (0.92 + 0.08 * Math.sin(time * 8 + i * 2)) : 0; l.intensity += (goal - l.intensity) * Math.min(1, dt * 7);
    }
    moon.position.set(pos.x - moon.direction.x * 45, pos.y - moon.direction.y * 45, pos.z - moon.direction.z * 45);

    sky.update(camera.position, time); enterArea(areaAt(pos.x, pos.z)); const sea = seesWater(pos.x, pos.z, Math.cos(view.yaw) < 0.35); water.enable(sea || intro < 1); if (sea || intro < 1) water.update(camera.position, time); haze.update(camera.position, time); shine(0.15, time * 1000);
    floating.update(dt, time); lights.update(dt, time); altars.update(dt, time); drawPlan();
  };
  const mark = new Vector3(), SCREEN = new Viewport(0, 0, 1, 1), front = new Vector3(), ahead3 = () => aim.subtractToRef(camera.position, front);
  /** Les trois bougies allumées les plus proches, assez éloignées l'une de l'autre. Sans rien jeter en mémoire. */
  const altarGlow = ALTARS.map(a => ({ x: a.x, y: 2.2, z: a.z, strong: 2.4 }));
  function choose() {
    let n = 0; picked[0] = picked[1] = picked[2] = null;
    for (let i = 0; i < ALTARS.length && n < 3; i++) if (state.flames[i] && Math.hypot(ALTARS[i].x - pos.x, ALTARS[i].z - pos.z) < 22) picked[n++] = altarGlow[i];
    for (; n < 3; n++) { let best = null, near = 260; for (let i = 0; i < lights.spots.length; i++) { if (lights.life[i] < 0.5) continue; const q = lights.spots[i], d = (q.x - pos.x) ** 2 + (q.z - pos.z) ** 2; if (d >= near) continue; let free = true; for (let k = 0; k < n; k++) if ((picked[k].x - q.x) ** 2 + (picked[k].z - q.z) ** 2 < 25) free = false; if (free) { near = d; best = q; } } if (!best) break; picked[n] = best; }
  }
  /** Recul possible derrière elle, au centimètre près : par paliers, la caméra tremblerait le long des murs. */
  function clear(x, z, dx, dz, far) {
    let ok = 1.2; for (let k = 1.5; k <= far; k += 0.35) { if (!open(x + dx * k, z + dz * k)) { let lo = ok, hi = k; for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (open(x + dx * m, z + dz * m)) lo = m; else hi = m; } return Math.max(1.3, lo - 0.3); } ok = k; }
    return far;
  }
  /** La caméra peut passer au-dessus de l'eau et des jardins, pas dans les maisons. */
  const open = (x, z) => z > 1.4 || isLow(x, z) || walkable(x, z, -0.25, true);
  const free = (x, z) => z > 1.4 || isLow(x, z) || walkable(x, z, 0.12, true);

  update(0.016);
  // Ce qui n'apparaît que plus tard, sa lame et la lumière des portes, passe une fois devant la carte graphique : rien ne se prépare en plein jeu.
  const later = [world.portal, ...hero.weapon.meshes]; for (const m of later) m.setEnabled(true); world.portal.scaling.x = 0.5;
  scene.render(); await scene.whenReadyAsync(); scene.render(); for (const m of later) m.setEnabled(false);
  tell('Les veilleurs s’éveillent…');
  fight = await createFight(canvas, engine, $('fight'), inside => createStages(inside, world.stuff), outcome => void backToMap(outcome));
  sound.conduct(fight.game.score);
  setQuality(quality.level);
  let last = performance.now(), paused = false;
  const frame = now => {
    const ms = now - last; last = now; if (document.hidden || mode === 'away') return;
    if (mode === 'fight') return fight.frame(now);
    // Un écran n'affiche pas ses images à la microseconde près : on lisse la durée, sinon le mouvement tremble.
    smoothDt = ms > 120 ? 1 / 60 : mix(smoothDt, clamp(ms / 1000, 0.002, 0.05), 0.25);
    if (!paused) update(smoothDt); scene.render();
    if (playing && !paused && mode === 'map' && quality.frame(now, true)) setQuality(quality.level);
  };
  /** À appeler dans le clic ou l'appui qui fait entrer : le navigateur n'autorise le son et la souris qu'à ce moment-là. */
  const begin = quiet => {
    if (state.ended) reset(); void sound.start().then(() => mute(quiet)); void view.capture(); last = performance.now(); playing = true; $('tools').hidden = false; canvas.focus();
    setTimeout(() => say('Rejoins la cathédrale.', 5), 6800);
    setTimeout(() => say(touch ? 'Pouce gauche pour marcher, à fond pour courir. Pouce droit pour regarder.' : 'ZQSD ou flèches pour marcher, Maj pour sprinter. La souris pour regarder.', 7), 12_500);
  };
  // À la souris, Échap met en pause : le curseur revient, et on règle sa vitesse.
  const pause = on => { paused = on; $('rest').hidden = !on; if (!on) { last = performance.now(); quality.settle(); } };
  view.onChange(on => { if (playing && !touch && !state.ended && mode === 'map') pause(!on); });
  $('back').addEventListener('click', () => void view.capture());
  $('speed').value = view.sensitivity; $('speed').addEventListener('input', e => { view.sensitivity = Number(e.target.value); });
  canvas.addEventListener('click', () => { if (playing && !touch && mode === 'map') void view.capture(); });
  $('act').addEventListener('click', act);
  $('planBtn').addEventListener('click', togglePlan);
  let silent = false; const mute = off => { silent = off; sound.mute(off); fight.setSound(!off); $('soundBtn').setAttribute('aria-pressed', !off); $('soundBtn').textContent = off ? 'Son coupé' : 'Son'; };
  $('soundBtn').addEventListener('click', () => mute(!silent));
  if (import.meta.env.MODE === 'test') Object.assign(window, { map: { get mode() { return mode; }, get cine() { return cine; }, act, possible, strike, caught, pushDoors, peace: () => { safe = 1e9; }, war: () => { safe = 0; }, fight, cut, backToMap, get paused() { return paused; }, engine, scene, camera, update, pos, state, foes, hero, view, look: v => view.look(v[0], v[1]), face: h => { face.value = h; face.speed = 0; }, keys, gait, vx, vz, quality, setQuality, frame, begin: () => { playing = true; intro = 1; }, intro: v => { playing = true; intro = v; }, snap: () => { for (let i = 0; i < 40; i++) update(0.05); } } });
  return { begin, frame, resize: () => quality.settle(), sleep(on) { fight.sleep(on); if (on) sound.pause(); else { sound.resume(); quality.settle(); } } };
}
