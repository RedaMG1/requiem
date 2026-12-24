// @ts-nocheck
import '@fontsource/im-fell-english/400.css';
import '@fontsource/alegreya-sans/400.css';
import { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { Engine } from '@babylonjs/core/Engines/engine';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { MeshoptCompression } from '@babylonjs/core/Meshes/Compression/meshoptCompression';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import '@babylonjs/core/Rendering/depthRendererSceneComponent';
import { Scene } from '@babylonjs/core/scene';
import '@babylonjs/loaders/glTF/2.0';
import { createRng } from '../core/rng';
import { createActor } from '../scene/actor';
import { createShafts } from '../scene/arena';
import { frameFov } from '../scene/camera';
import { ACTORS, createPipeline } from '../scene/engine';
import { captureSurroundings, noiseTexture } from '../scene/environment';
import { createQuality, LEVELS, startLevel } from '../scene/quality';
import { createHaze, createLights, createSky, createWater, HAZE, WATER_Y } from './nature';
import { ALTARS, FOES, GARDEN, GATE_Z, groundAt, PLACE, slide, TREE, walkable, ZONES } from './plan';
import { Gait } from './gait';
import { createSway } from './sway';
import { mix, smoothDamp, smoothstep, turnDamp, wrap } from './smooth';
import { createSound } from './sound';
import { createView } from './view';
import { plainMaterial } from './stone';
import { createWanderer, createWorld } from './world';

const $ = id => document.getElementById(id);
const canvas = $('view');
const touch = matchMedia('(pointer: coarse)').matches;
if (touch) document.body.classList.add('touch');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

async function main() {
  const engine = new Engine(canvas, false, { powerPreference: 'high-performance', audioEngine: false });
  const sharp = 1 / Math.min(devicePixelRatio || 1, touch ? 1.35 : 1.5);
  engine.setHardwareScalingLevel(sharp);
  MeshoptCompression.Configuration.decoder.url = `${import.meta.env.BASE_URL}lib/meshopt_decoder.js`;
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

  const world = createWorld(scene);
  // La façade est à contre-jour : une lueur froide et rasante en dessine la pierre, et le feu du parvis la réchauffe par en bas.
  const relief = new DirectionalLight('relief', new Vector3(0.75, -0.42, -0.5).normalize(), scene); relief.diffuse = new Color3(0.4, 0.55, 0.8); relief.intensity = 1.5; relief.includedOnlyMeshes = world.minster;
  moon.excludedMeshes = world.minster;
  const noise = noiseTexture(scene);
  const sky = createSky(scene, noise);

  // Bougies qui flottent sur l'eau, par petits groupes.
  const rng = createRng(77), drift = [];
  for (let i = 0; i < 150; i++) { const s = rng.next() < 0.5 ? -1 : 1, far = rng.next() ** 1.7; drift.push({ x: s * (4.6 + far * 46), y: WATER_Y + 0.03, z: 12 + rng.next() * 62, lit: true, size: 0.75 + rng.next() * 0.5 }); if (Math.abs(drift.at(-1).x) < 13.4 && drift.at(-1).z < 15.5) drift.pop(); }
  const floating = createLights(scene, drift, 'sea');
  const lights = createLights(scene, world.candles, 'path');
  const altars = createLights(scene, ALTARS.map(({ x, z }) => ({ x, y: 1.75, z, lit: false, size: 3.2, pool: 0.02 })), 'altar');
  const water = createWater(scene, noise, [sky.dome, floating.flame, lights.flame, ...world.meshes.filter(m => /^(quay|alley|town|cathedral|rose)/.test(m.name))]);
  const haze = createHaze(scene, noise);
  // Rais de la rosace, jusque sur la place.
  const shine = createShafts(scene, createRng(12)), beams = scene.getMeshByName('shafts');
  beams.unfreezeWorldMatrix(); beams.scaling.set(1.35, 3.25, 2.57); beams.position.set(0, 0, -50); beams.computeWorldMatrix(true); beams.freezeWorldMatrix(); beams.alwaysSelectAsActiveMesh = true;

  // --- Le personnage ---
  const hero = await createActor(scene, { ...ACTORS.duelist, idle: 'Idle', position: new Vector3(0, 0, 44) }, null);
  for (const m of hero.weapon.meshes) m.setEnabled(false);
  for (const m of hero.meshes) { m.receiveShadows = true; m.alwaysSelectAsActiveMesh = true; }
  const hand = hero.root.getDescendants(false).find(n => n.name === 'handslot.l');
  const lampRoot = new TransformNode('lamp', scene);
  const iron = world.materials.iron, fire = plainMaterial(scene, 'lampfire', [0, 0, 0], 1, 0, [3.4, 1.45, 0.42]);
  const lampParts = [[0.34, 0.34, 0.05, 0], [0.3, 0.12, 0.12, 0.42], [0.05, 0.05, 0.2, 0.52]].map(([b, t, h, y]) => { const m = CreateCylinder('lp', { height: h, diameterBottom: b, diameterTop: t, tessellation: 8 }, scene); m.position.y = y - 0.62; m.material = iron; return m; });
  for (let i = 0; i < 4; i++) { const m = CreateCylinder('lb', { height: 0.4, diameter: 0.03, tessellation: 5 }, scene); const a = i * Math.PI / 2 + 0.78; m.position.set(Math.cos(a) * 0.14, -0.4, Math.sin(a) * 0.14); m.material = iron; lampParts.push(m); }
  const bulb = CreateSphere('bulb', { diameter: 0.2, segments: 8 }, scene); bulb.position.y = -0.4; bulb.scaling.y = 1.4; bulb.material = fire; lampParts.push(bulb);
  for (const m of lampParts) { m.parent = lampRoot; m.isPickable = false; }

  // Au repos, l'ancien geste écarte trop les bras : on les ramène le long du corps.
  const arms = [['upperarm.l', 1], ['upperarm.r', -1]].map(([name, s]) => [hero.root.getDescendants(false).find(n => n.name === name), Quaternion.RotationAxis(new Vector3(0, 0, 1), s * -0.36)]);
  const settleArms = () => { for (const [bone, q] of arms) q.multiplyToRef(bone.rotationQuaternion, bone.rotationQuaternion); };
  hero.update(0, null); settleArms();
  const gait = new Gait(hero.root), sway = createSway(hero.meshes[0]);

  // --- Les veilleurs errants ---
  const foes = FOES.map(({ path }) => ({ path, ...createWanderer(scene, world.materials), i: 1, x: path[0][0], z: path[0][1], a: Math.atan2(path[1][0] - path[0][0], path[1][1] - path[0][1]), gone: 0, dead: false, wait: 0 }));

  const shadows = new ShadowGenerator(1024, moon); shadows.usePercentageCloserFiltering = true; shadows.bias = 0.004; shadows.normalBias = 0.03; shadows.darkness = 0.25;
  for (const m of [...world.casters, ...hero.meshes.slice(0, -1), ...foes.flatMap(f => f.parts)]) shadows.addShadowCaster(m, false);

  scene.activeCamera = camera;
  const pipeline = createPipeline(scene);
  pipeline.imageProcessing.exposure = 1.95; pipeline.imageProcessing.vignetteWeight = 2.6;
  await captureSurroundings(scene, [sky.dome, ...world.meshes]).catch(e => console.warn('reflets', e));
  scene.environmentIntensity = 0.8;

  // --- Ce qu'on dessine : seulement ce qui peut se voir d'ici. C'est ce qui permettra d'ajouter des lieux sans rien ralentir ---
  const zoneOf = m => m.name.replace(/-[^-]*$/, ''), AREAS = {
    jetty: { hide: ['cloister', 'graves', 'altars', 'tree', 'gate-1', 'gate1'], cast: ['quay', 'alley'] },
    alley: { hide: ['cloister', 'graves', 'altars'], cast: ['alley', 'quay'] },
    square: { hide: ['quay'], cast: ['square', 'tree', 'gate-1', 'gate1', 'stairs'] },
    cloister: { hide: ['quay', 'alley', 'graves', 'gate-1', 'gate1'], cast: ['cloister', 'altars'] },
    graves: { hide: ['quay', 'alley', 'cloister'], cast: ['graves', 'altars'] },
    steps: { hide: ['cloister', 'altars', 'quay'], cast: ['stairs', 'gate-1', 'gate1'] },
  };
  let area = '';
  const foeParts = foes.map(f => f.parts), heroParts = hero.meshes.slice(0, -1), zoned = world.meshes.map(m => [m, zoneOf(m)]);
  const enterArea = name => {
    if (name === area) return; area = name; const { hide, cast } = AREAS[name];
    for (const [m, zone] of zoned) m.setEnabled(!hide.includes(zone));
    const list = shadows.getShadowMap().renderList; list.length = 0; list.push(...heroParts, ...foeParts.flat()); for (const [m, zone] of zoned) if (cast.includes(zone) && world.casters.includes(m)) list.push(m);
  };
  const areaAt = () => (pos.z > 0 ? 'jetty' : pos.z > -31 ? 'alley' : pos.z < -61 ? 'steps' : pos.x < -17 ? 'cloister' : pos.x > 17 ? 'graves' : 'square');
  // --- Finesse de l'image : elle s'adapte à l'appareil, comme dans le combat ---
  const quality = createQuality(startLevel(touch));
  const setQuality = index => { const l = LEVELS[index]; engine.setHardwareScalingLevel(sharp * l.scale); pipeline.samples = l.samples; pipeline.fxaaEnabled = l.samples === 1; water.reflect(l.reflections); haze.setEnabled(l.mist); if (shadows.mapSize !== l.shadows) shadows.mapSize = l.shadows; };
  setQuality(quality.level);

  // --- Commandes ---
  const keys = new Set(), stick = { id: null, x: 0, y: 0 };
  const view = createView(canvas, touch);
  const KEYS = { KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', ShiftLeft: 'run', ShiftRight: 'run' };
  addEventListener('keydown', e => { const k = KEYS[e.code]; if (k) { keys.add(k); e.preventDefault(); } if (e.code === 'KeyM' && !e.repeat) togglePlan(); });
  addEventListener('keyup', e => { const k = KEYS[e.code]; if (k) keys.delete(k); });
  const knob = $('stick').firstElementChild;
  const letGo = () => { stick.id = null; stick.x = stick.y = 0; knob.style.transform = ''; $('stick').style.cssText = ''; };
  addEventListener('blur', () => { keys.clear(); letGo(); });
  const drag = e => { let x = (e.clientX - stick.ox) / 52, y = (e.clientY - stick.oy) / 52; const n = Math.hypot(x, y); if (n > 1) { x /= n; y /= n; } stick.x = x; stick.y = y; knob.style.transform = `translate(${x * 39}px,${y * 39}px)`; };
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return;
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
  const sound = createSound();

  // --- Le plan de dev : la même carte, vue de dessus ---
  const plan = $('plan'), pen = plan.getContext('2d'), scale = 3.35, PX = x => 176 + x * scale, PZ = z => 352 + z * scale;
  const togglePlan = () => { const on = plan.classList.toggle('on'); $('planBtn').setAttribute('aria-pressed', on); };
  const drawPlan = () => {
    if (!plan.classList.contains('on')) return;
    pen.clearRect(0, 0, 352, 520); pen.fillStyle = '#3b3540';
    for (const { x0, x1, z0, z1 } of ZONES) pen.fillRect(PX(x0), PZ(z0), (x1 - x0) * scale, (z1 - z0) * scale);
    pen.beginPath(); pen.arc(PX(PLACE.x), PZ(PLACE.z), PLACE.r * scale, 0, 7); pen.fill();
    pen.fillStyle = '#17231a'; pen.fillRect(PX(GARDEN.x0), PZ(GARDEN.z0), (GARDEN.x1 - GARDEN.x0) * scale, (GARDEN.z1 - GARDEN.z0) * scale); pen.beginPath(); pen.arc(PX(TREE.x), PZ(TREE.z), TREE.r * scale, 0, 7); pen.fill();
    if (!state.gate) { pen.fillStyle = '#b98a3a'; pen.fillRect(PX(-5), PZ(GATE_Z) - 2, 10 * scale, 4); }
    ALTARS.forEach(({ x, z }, i) => { pen.fillStyle = state.flames[i] ? '#ffcf6b' : '#5b4a2c'; pen.strokeStyle = '#e8b04a'; pen.lineWidth = 2; pen.beginPath(); pen.arc(PX(x), PZ(z), 6, 0, 7); pen.fill(); pen.stroke(); });
    for (const f of foes) { if (f.dead) continue; const [x, z] = [PX(f.x), PZ(f.z)]; pen.fillStyle = 'rgba(232,217,168,.2)'; pen.beginPath(); pen.moveTo(x, z); pen.arc(x, z, 9 * scale, Math.PI / 2 - f.a - 0.6, Math.PI / 2 - f.a + 0.6); pen.fill(); pen.fillStyle = '#d8d0c2'; pen.beginPath(); pen.arc(x, z, 5, 0, 7); pen.fill(); }
    pen.save(); pen.translate(PX(pos.x), PZ(pos.z)); pen.rotate(-face.value); pen.fillStyle = '#e0434c'; pen.strokeStyle = '#ffd9a0'; pen.lineWidth = 2; pen.beginPath(); pen.moveTo(0, 13); pen.lineTo(9, -9); pen.lineTo(0, -4); pen.lineTo(-9, -9); pen.closePath(); pen.fill(); pen.stroke(); pen.restore();
  };

  // --- La partie ---
  const START = { x: 0, z: 44 };
  const pos = new Vector3(START.x, 0, START.z), eye = camera.position.clone(), aim = new Vector3(0, 9, 0);
  /** Vitesse au sol et orientation : chacune a son amorti, rien ne change d'un coup. */
  const vx = { value: 0, speed: 0 }, vz = { value: 0, speed: 0 }, face = { value: Math.PI, speed: 0 };
  const lean = { value: 0, speed: 0 }, bank = { value: 0, speed: 0 }, ahead = { value: 0, speed: 0 }, height = { value: 0, speed: 0 }, pace = { value: 0, speed: 0 };
  const follow = { x: { value: 0, speed: 0 }, y: { value: 0, speed: 0 }, z: { value: 44, speed: 0 }, dist: { value: 6, speed: 0 }, wide: { value: 0, speed: 0 }, yaw: { value: 0, speed: 0 } };
  const wideEye = new Vector3(), wantEye = new Vector3(), wantAim = new Vector3(), farAim = new Vector3(0, 20, -60);
  const floorAt = (forward, side) => { const s = Math.sin(face.value), c = Math.cos(face.value), k = 1.05; return clamp((groundAt(pos.x + (s * forward + c * side) * k, pos.z + (c * forward - s * side) * k) - pos.y) / k, -0.5, 0.5); };
  const body = { x: 0, z: 0, vx: 0, vz: 0 }, picked = [null, null, null], NOTHING = { x: 0, y: -50, z: 0, far: true };
  let intro = 0, playing = false, held = 0, bellAt = 14, gateOpen = 0, punch = 0, lookAgain = 0, smoothDt = 1 / 60;
  const state = { flames: [false, false], gate: false, ended: false, told: false };
  const reset = () => {
    pos.set(START.x, 0, START.z); view.reset(); for (const k of [vx, vz, lean, bank, ahead, height, pace]) k.value = k.speed = 0; face.value = Math.PI; face.speed = 0; follow.x.value = START.x; follow.y.value = 0; follow.z.value = START.z; intro = 0; held = 0; gateOpen = 0; Object.assign(state, { flames: [false, false], gate: false, ended: false, told: false });
    lights.reset(); altars.reset(); shownPlace = '';
    for (const f of foes) { [f.x, f.z] = f.path[0]; f.i = 1; f.turn = null; f.dead = false; f.gone = 0; f.root.setEnabled(true); f.root.scaling.setAll(1); }
    for (const l of world.leaves) l.rotation.y = 0;
  };

  const update = dt => {
    time += dt;
    if (playing) { intro = Math.min(1, intro + dt / 6.5); if (intro > 0.15 && intro - dt / 6.5 <= 0.15) announce('La jetée'); if (time > bellAt) { sound.bell(); bellAt = time + 26 + Math.random() * 14; } }
    held = Math.max(0, held - dt); punch = Math.max(0, punch - dt * 1.6);
    // Déplacement, dans le repère de la caméra.
    let mx = stick.x + (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0), my = -stick.y + (keys.has('u') ? 1 : 0) - (keys.has('d') ? 1 : 0), run = keys.has('run');
    const pad = navigator.getGamepads?.()[0];
    if (pad) { const dead = v => (Math.abs(v) > 0.16 ? (v - Math.sign(v) * 0.16) / 0.84 : 0); mx += dead(pad.axes[0]); my -= dead(pad.axes[1]); view.spin(dead(pad.axes[2] ?? 0) * dt * 2.7, dead(pad.axes[3] ?? 0) * dt * 1.7); run ||= pad.buttons[7]?.pressed || pad.buttons[10]?.pressed; }
    view.update(dt);
    const yaw = view.yaw;
    let amount = Math.min(1, Math.hypot(mx, my)); if (amount < 0.1 || !playing || state.ended || held > 0) amount = 0;
    if (stick.id !== null && amount > 0.9) run = true;
    const want = amount === 0 ? 0 : run ? 6.2 : 2.3 * Math.max(0.45, amount), course = amount > 0 ? yaw + Math.PI - Math.atan2(mx, my) : face.value;
    // Vitesse : elle part vite, s'arrête un peu plus vite encore, et tourne sans angle.
    const ease = amount > 0 ? 0.17 : 0.13, ox = vx.value, oz = vz.value;
    smoothDamp(vx, Math.sin(course) * want, ease, dt); smoothDamp(vz, Math.cos(course) * want, ease, dt);
    const bx = pos.x, bz = pos.z; body.x = pos.x + vx.value * dt; body.z = pos.z + vz.value * dt; body.vx = vx.value; body.vz = vz.value;
    slide(body, 0.62, state.gate); pos.x = body.x; pos.z = body.z; vx.value = body.vx; vz.value = body.vz;
    pos.y = smoothDamp(height, groundAt(pos.x, pos.z), 0.07, dt);
    const real = smoothDamp(pace, Math.max(Math.hypot(pos.x - bx, pos.z - bz) / Math.max(dt, 1e-4), amount > 0 && Math.abs(wrap(course - face.value)) > 0.5 ? 2.3 : 0), 0.1, dt); // en demi-tour, elle continue de poser ses pas
    // Elle se tourne vers sa route, se penche dans les virages, et son regard y arrive avant son corps.
    const turning = face.speed; if (amount > 0) turnDamp(face, course, run ? 0.13 : 0.16, dt); else smoothDamp(face, face.value, 0.1, dt);
    const s = Math.sin(face.value), c = Math.cos(face.value), push = ((vx.value - ox) * s + (vz.value - oz) * c) / Math.max(dt, 1e-3);
    smoothDamp(lean, clamp(push * 0.012, -0.16, 0.2), 0.14, dt); smoothDamp(bank, clamp(-turning * real * 0.011, -0.24, 0.24), 0.13, dt);
    smoothDamp(ahead, amount > 0 ? clamp(wrap(course - face.value) * 0.8, -0.8, 0.8) : clamp(wrap(yaw + Math.PI - face.value) * 0.35, -0.5, 0.5), 0.16, dt);
    hero.root.position.copyFrom(pos); hero.root.rotation.y = face.value; hero.update(dt * 1000, null); settleArms();
    gait.update(dt, real, lean.value, bank.value, ahead.value, floorAt); if (gait.landed) sound.step(real > 4);
    sway.update(dt, vx.value, vz.value, gait.phase, real);
    // La lanterne pend de sa main, avec un léger balancement.
    hand.computeWorldMatrix(true); lampRoot.position.copyFrom(hand.getAbsolutePosition()); lampRoot.position.x += c * 0.1; lampRoot.position.z -= s * 0.1;
    lampRoot.rotation.set(-lean.value * 1.2 + Math.sin(gait.phase * 12.57) * 0.05 * Math.min(1, real), face.value, bank.value * 1.3 + Math.sin(gait.phase * 6.28) * 0.09 * Math.min(1, real));
    lantern.position.set(lampRoot.position.x + s * 0.35, lampRoot.position.y - 0.1, lampRoot.position.z + c * 0.35); lantern.intensity = 46 * (0.92 + 0.06 * Math.sin(time * 9.1) + 0.04 * Math.sin(time * 21.7));

    // Les bougies s'allument à son passage.
    if (playing) for (let i = 0; i < lights.spots.length; i++) { const q = lights.spots[i], r = q.z < -84 ? 13 : q.z < -64 ? 7.6 : q.y > 2.5 ? 7 : 4.6; if ((q.x - pos.x) ** 2 + (q.z - pos.z) ** 2 < r * r && lights.light(i)) sound.candle(); }
    ALTARS.forEach(({ x, z }, i) => {
      if (state.flames[i] || Math.hypot(x - pos.x, z - pos.z) > 3.7) return;
      state.flames[i] = true; altars.light(i); sound.flame(); punch = 0.6;
      if (state.flames.every(Boolean)) { state.gate = true; sound.gate(); say('Les deux flammes brûlent. Au nord de la place, la grille s’ouvre.', 6); } else say('Une flamme sur deux. L’autre attend de l’autre côté de la place.', 5);
    });
    if (state.gate) { gateOpen = Math.min(1, gateOpen + dt / 3.2); const e = gateOpen * gateOpen * (3 - 2 * gateOpen); world.leaves.forEach((l, i) => { l.rotation.y = (i ? 1 : -1) * e * 1.75; }); }
    if (!state.gate && !state.told && Math.abs(pos.x) < 5 && Math.abs(pos.z - GATE_Z) < 2.6) { state.told = true; say('Fermée. Une flamme manque au cloître, une autre au cimetière.', 6); }

    // Veilleurs errants : ils suivent leur ronde, et se tournent vers toi s'ils te voient.
    for (const f of foes) {
      if (f.dead) { f.gone += dt; f.root.scaling.y = Math.max(0.02, 1 - f.gone * 1.1); f.root.position.y -= 0; if (f.gone > 1) f.root.setEnabled(false); continue; }
      const hx = pos.x - f.x, hz = pos.z - f.z, d = Math.hypot(hx, hz), to = Math.atan2(hx, hz), off = Math.abs(wrap(to - f.a)), sees = playing && d < 9 && off < 0.7 && walkable((pos.x + f.x) / 2, (pos.z + f.z) / 2, 0.1, state.gate);
      let gx, gz, v = 1.25; if (sees) { gx = pos.x; gz = pos.z; v = 3.6; } else { [gx, gz] = f.path[f.i]; if (Math.hypot(gx - f.x, gz - f.z) < 0.3) { f.i = (f.i + 1) % f.path.length; f.wait = 1.2; } }
      f.wait = Math.max(0, f.wait - dt); if (f.wait > 0 && !sees) v = 0; if (held > 0) v = 0;
      const turn = Math.atan2(gx - f.x, gz - f.z); turnDamp((f.turn ||= { value: f.a, speed: 0 }), turn, 0.42, dt); f.a = f.turn.value; f.x += Math.sin(f.a) * v * dt; f.z += Math.cos(f.a) * v * dt;
      f.root.position.set(f.x, 0.06 + 0.07 * Math.sin(time * 1.7 + f.i), f.z); f.root.rotation.set(sees ? 0.12 : 0.03, f.a, 0.02 * Math.sin(time * 1.3));
      if (d < 1.9 && playing && held === 0) { f.dead = true; held = 1.5; punch = 1; sound.clash(); say(off > 1.7 ? 'Combat ! Tu l’as pris dans le dos : tu joues en premier.' : 'Combat ! Il t’a vu venir : c’est lui qui commence.', 4.5); }
    }
    $('flash').style.opacity = punch * 0.8;

    // Où sommes-nous ?
    if (playing && intro > 0.2) { const at = ZONES.find(z => z.name && pos.x > z.x0 && pos.x < z.x1 && pos.z > z.z0 && pos.z < z.z1); announce(Math.hypot(pos.x - PLACE.x, pos.z - PLACE.z) < PLACE.r - 1 ? PLACE.name : at?.name); }
    if (!state.ended && pos.z < -96.2 && Math.abs(pos.x) < 4) { state.ended = true; document.exitPointerLock?.(); sound.bell(); setTimeout(() => { $('hint').textContent = 'Les portes s’ouvrent sur la nef. Ici commence le combat contre le Veilleur.'; $('go').textContent = 'Recommencer'; $('veil').classList.remove('clear'); playing = false; }, 900); }
    if (time > sayUntil) $('say').style.opacity = 0; if (time > placeUntil) $('place').style.opacity = 0;

    // --- Caméra : elle suit le corps avec un peu de souplesse, et l'œil suit la souris sans retard ---
    const portrait = engine.getAspectRatio(camera) < 1, far = (portrait ? 7.4 : 6) * view.zoom, pitch = view.pitch;
    if (amount > 0) view.trail(smoothDamp(follow.yaw, clamp(wrap(face.value - Math.PI - yaw), -1.2, 1.2) * 0.75, 0.5, dt) * dt); else smoothDamp(follow.yaw, 0, 0.25, dt);
    smoothDamp(follow.x, pos.x, 0.09, dt); smoothDamp(follow.z, pos.z, 0.09, dt); smoothDamp(follow.y, pos.y, 0.2, dt); smoothDamp(follow.wide, smoothstep(3.2, 6, real), 0.4, dt);
    const cy = Math.cos(pitch), ex = Math.sin(yaw) * cy, ez = Math.cos(yaw) * cy, ey = Math.sin(pitch), sx = Math.cos(yaw) * 0.55, sz = -Math.sin(yaw) * 0.55;
    const tx = follow.x.value, ty = follow.y.value + 2.25, tz = follow.z.value, reach = clear(tx, tz, ex, ez, far + 0.4 * follow.wide.value);
    // Un mur approche : elle avance vite. La place revient : elle recule lentement.
    smoothDamp(follow.dist, reach, reach < follow.dist.value ? 0.07 : 0.55, dt);
    const dist = follow.dist.value * (1 - punch * 0.12), e = intro * intro * (3 - 2 * intro);
    wantEye.set(tx + ex * dist + sx, Math.max(groundAt(tx, tz + ez * dist) + 0.35, ty + ey * dist + 0.25), tz + ez * dist + sz);
    wantAim.set(tx + sx - ex * 3, ty + 0.55 - ey * 3, tz + sz - ez * 3);
    if (intro < 1) { wideEye.set(5.5 * (1 - e), 7.5, 63); Vector3.LerpToRef(wideEye, wantEye, e, eye); Vector3.LerpToRef(farAim, wantAim, e, aim); } else { eye.copyFrom(wantEye); aim.copyFrom(wantAim); }
    camera.position.copyFrom(eye); if (punch > 0) camera.position.addInPlaceFromFloats(Math.sin(time * 71) * 0.05 * punch, Math.sin(time * 83) * 0.05 * punch, 0);
    camera.setTarget(aim); camera.fov = frameFov(0.95 + 0.07 * follow.wide.value, engine.getAspectRatio(camera));

    // Trois lueurs suivent les bougies allumées les plus proches. Le choix se refait quelques fois par seconde.
    lookAgain -= dt; if (lookAgain <= 0) { lookAgain = 0.2; choose(); }
    for (let i = 0; i < 3; i++) {
      const l = glows[i], p = picked[i] ?? NOTHING, here = (l.position.x - p.x) ** 2 + (l.position.z - p.z) ** 2 < 0.36;
      if (!here && l.intensity < 1) { l.position.set(p.x, p.y + 0.95, p.z); }
      const goal = here && !p.far ? 20 * (p.strong ?? 1) * (0.92 + 0.08 * Math.sin(time * 8 + i * 2)) : 0; l.intensity += (goal - l.intensity) * Math.min(1, dt * 7);
    }
    moon.position.set(pos.x - moon.direction.x * 45, pos.y - moon.direction.y * 45, pos.z - moon.direction.z * 45);

    sky.update(camera.position, time); enterArea(areaAt()); const sea = pos.z > 1 || (pos.z > -13 && Math.cos(view.yaw) < 0.35) || (pos.z < -70 && Math.cos(view.yaw) < 0.2); water.enable(sea || intro < 1); if (sea || intro < 1) water.update(camera.position, time); haze.update(camera.position, time); shine(0.15, time * 1000);
    floating.update(dt, time); lights.update(dt, time); altars.update(dt, time); drawPlan();
  };
  /** Les trois bougies allumées les plus proches, assez éloignées l'une de l'autre. Sans rien jeter en mémoire. */
  const altarGlow = ALTARS.map(a => ({ x: a.x, y: 2.2, z: a.z, strong: 2.4 }));
  function choose() {
    let n = 0; picked[0] = picked[1] = picked[2] = null;
    for (let i = 0; i < 2; i++) if (state.flames[i] && Math.hypot(ALTARS[i].x - pos.x, ALTARS[i].z - pos.z) < 22) picked[n++] = altarGlow[i];
    for (; n < 3; n++) { let best = null, near = 260; for (let i = 0; i < lights.spots.length; i++) { if (lights.life[i] < 0.5) continue; const q = lights.spots[i], d = (q.x - pos.x) ** 2 + (q.z - pos.z) ** 2; if (d >= near) continue; let free = true; for (let k = 0; k < n; k++) if ((picked[k].x - q.x) ** 2 + (picked[k].z - q.z) ** 2 < 25) free = false; if (free) { near = d; best = q; } } if (!best) break; picked[n] = best; }
  }
  /** Recul possible derrière elle, au centimètre près : par paliers, la caméra tremblerait le long des murs. */
  function clear(x, z, dx, dz, far) {
    let ok = 1.2; for (let k = 1.5; k <= far; k += 0.35) { if (!open(x + dx * k, z + dz * k)) { let lo = ok, hi = k; for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (open(x + dx * m, z + dz * m)) lo = m; else hi = m; } return Math.max(1.3, lo - 0.3); } ok = k; }
    return far;
  }
  /** La caméra peut passer au-dessus de l'eau et des jardins, pas dans les maisons. */
  const open = (x, z) => z > 12 || walkable(x, z, -0.7, true) || (x > GARDEN.x0 && x < GARDEN.x1 && z > GARDEN.z0 && z < GARDEN.z1);

  update(0.016);
  await scene.whenReadyAsync();
  let last = performance.now(), paused = false;
  const frame = now => {
    const ms = now - last; last = now; if (document.hidden) return;
    // Un écran n'affiche pas ses images à la microseconde près : on lisse la durée, sinon le mouvement tremble.
    smoothDt = ms > 120 ? 1 / 60 : mix(smoothDt, clamp(ms / 1000, 0.002, 0.05), 0.25);
    if (!paused) update(smoothDt); scene.render();
    if (playing && !paused && quality.frame(now, true)) setQuality(quality.level);
  };
  engine.runRenderLoop(() => frame(performance.now()));
  let resizing; new ResizeObserver(() => { clearTimeout(resizing); resizing = setTimeout(() => { engine.resize(); quality.settle(); }, 120); }).observe(canvas);
  document.addEventListener('visibilitychange', () => (document.hidden ? sound.pause() : (sound.resume(), quality.settle())));
  $('hint').textContent = touch ? 'Pouce gauche pour marcher, à fond pour courir. Pouce droit pour regarder autour.' : 'ZQSD ou flèches pour marcher, Maj pour courir. La souris pour regarder. Échap libère la souris, M affiche le plan.';
  $('go').hidden = false; $('tools').hidden = false;
  $('go').addEventListener('click', () => { if (state.ended) reset(); void sound.start(); void view.capture(); $('veil').classList.add('clear'); playing = true; canvas.focus(); setTimeout(() => say('Rejoins la cathédrale.', 5), 6800); });
  // À la souris, Échap met en pause : le curseur revient, et on règle sa vitesse.
  const pause = on => { paused = on; $('rest').hidden = !on; if (!on) { last = performance.now(); quality.settle(); } };
  view.onChange(on => { if (playing && !touch && !state.ended) pause(!on); });
  $('back').addEventListener('click', () => void view.capture());
  $('speed').value = view.sensitivity; $('speed').addEventListener('input', e => { view.sensitivity = Number(e.target.value); });
  canvas.addEventListener('click', () => { if (playing && !touch) void view.capture(); });
  $('planBtn').addEventListener('click', togglePlan);
  let quiet = false; $('soundBtn').addEventListener('click', () => { quiet = !quiet; sound.mute(quiet); $('soundBtn').setAttribute('aria-pressed', !quiet); $('soundBtn').textContent = quiet ? 'Son coupé' : 'Son'; });
  if (import.meta.env.MODE === 'test') Object.assign(window, { map: { engine, scene, camera, update, pos, state, foes, hero, view, look: v => view.look(v[0], v[1]), face: h => { face.value = h; face.speed = 0; }, keys, gait, vx, vz, quality, setQuality, frame, begin: () => { playing = true; intro = 1; $('veil').remove(); }, intro: v => { playing = true; intro = v; }, snap: () => { for (let i = 0; i < 40; i++) update(0.05); } } });
  document.body.dataset.ready = 'yes';
}
main().catch(e => { console.error(e); $('hint').textContent = 'Ce lieu n’a pas pu s’afficher sur cet appareil.'; });
