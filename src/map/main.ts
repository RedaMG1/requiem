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
import { createHaze, createLights, createSky, createWater, HAZE, WATER_Y } from './nature';
import { ALTARS, FOES, GARDEN, GATE_Z, groundAt, PLACE, TREE, walkable, ZONES } from './plan';
import { createSound } from './sound';
import { plainMaterial } from './stone';
import { createWanderer, createWorld } from './world';

const $ = id => document.getElementById(id);
const canvas = $('view');
const touch = matchMedia('(pointer: coarse)').matches;
if (touch) document.body.classList.add('touch');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const angle = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

async function main() {
  const engine = new Engine(canvas, false, { powerPreference: 'high-performance', audioEngine: false });
  const sharp = 1 / Math.min(devicePixelRatio || 1, touch ? 1.35 : 1.5);
  let level = 1; engine.setHardwareScalingLevel(sharp);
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

  // Ses gestes empruntés écartent trop les bras : on les ramène le long du corps.
  const arms = [['upperarm.l', 1], ['upperarm.r', -1]].map(([name, s]) => [hero.root.getDescendants(false).find(n => n.name === name), Quaternion.RotationAxis(new Vector3(0, 0, 1), s * -0.36)]);
  const settleArms = () => { for (const [bone, q] of arms) q.multiplyToRef(bone.rotationQuaternion, bone.rotationQuaternion); };

  // --- Les veilleurs errants ---
  const foes = FOES.map(({ path }) => ({ path, ...createWanderer(scene, world.materials), i: 1, x: path[0][0], z: path[0][1], a: Math.atan2(path[1][0] - path[0][0], path[1][1] - path[0][1]), gone: 0, dead: false, wait: 0 }));

  const shadows = new ShadowGenerator(1024, moon); shadows.usePercentageCloserFiltering = true; shadows.bias = 0.004; shadows.normalBias = 0.03; shadows.darkness = 0.25;
  for (const m of [...world.casters, ...hero.meshes.slice(0, -1), ...foes.flatMap(f => f.parts)]) shadows.addShadowCaster(m, false);

  scene.activeCamera = camera;
  const pipeline = createPipeline(scene);
  pipeline.samples = touch ? 1 : 4; pipeline.fxaaEnabled = touch;
  pipeline.imageProcessing.exposure = 1.95; pipeline.imageProcessing.vignetteWeight = 2.6;
  await captureSurroundings(scene, [sky.dome, ...world.meshes]).catch(e => console.warn('reflets', e));
  scene.environmentIntensity = 0.8;

  // --- Commandes ---
  const keys = new Set(), stick = { id: null, x: 0, y: 0 }, look = { id: null, x: 0, y: 0 };
  let yaw = 0, pitch = 0.13, idleLook = 9;
  const KEYS = { KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', ShiftLeft: 'run', ShiftRight: 'run' };
  addEventListener('keydown', e => { const k = KEYS[e.code]; if (k) { keys.add(k); e.preventDefault(); } if (e.code === 'KeyM' && !e.repeat) togglePlan(); });
  addEventListener('keyup', e => { const k = KEYS[e.code]; if (k) keys.delete(k); });
  addEventListener('blur', () => { keys.clear(); letGo(); });
  const knob = $('stick').firstElementChild;
  const letGo = () => { stick.id = null; stick.x = stick.y = 0; look.id = null; knob.style.transform = ''; $('stick').style.cssText = ''; };
  const drag = e => { let x = (e.clientX - stick.ox) / 52, y = (e.clientY - stick.oy) / 52; const n = Math.hypot(x, y); if (n > 1) { x /= n; y /= n; } stick.x = x; stick.y = y; knob.style.transform = `translate(${x * 39}px,${y * 39}px)`; };
  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId);
    if (e.pointerType !== 'mouse' && e.clientX < innerWidth * 0.5 && stick.id === null) { stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; $('stick').style.cssText = `left:${e.clientX - 62}px;top:${e.clientY - 62}px;bottom:auto`; }
    else { look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; }
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId === stick.id) return drag(e);
    if (e.pointerId !== look.id) return;
    const k = 2.6 / Math.min(innerWidth, 900);
    yaw -= (e.clientX - look.x) * k; pitch = clamp(pitch + (e.clientY - look.y) * k * 0.7, -0.24, 0.75); look.x = e.clientX; look.y = e.clientY; idleLook = 0;
  });
  for (const name of ['pointerup', 'pointercancel']) canvas.addEventListener(name, e => { if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; knob.style.transform = ''; $('stick').style.cssText = ''; } if (e.pointerId === look.id) look.id = null; });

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
    pen.save(); pen.translate(PX(pos.x), PZ(pos.z)); pen.rotate(-heading); pen.fillStyle = '#e0434c'; pen.strokeStyle = '#ffd9a0'; pen.lineWidth = 2; pen.beginPath(); pen.moveTo(0, 13); pen.lineTo(9, -9); pen.lineTo(0, -4); pen.lineTo(-9, -9); pen.closePath(); pen.fill(); pen.stroke(); pen.restore();
  };

  // --- La partie ---
  const START = { x: 0, z: 44 };
  const pos = new Vector3(START.x, 0, START.z), eye = camera.position.clone(), aim = new Vector3(0, 9, 0);
  let heading = Math.PI, speed = 0, gait = 'Idle', stride = 0, intro = 0, playing = false, held = 0, bellAt = 14, gateOpen = 0, punch = 0;
  const state = { flames: [false, false], gate: false, ended: false, told: false };
  const reset = () => {
    pos.set(START.x, 0, START.z); heading = Math.PI; yaw = 0; pitch = 0.13; speed = 0; intro = 0; held = 0; gateOpen = 0; Object.assign(state, { flames: [false, false], gate: false, ended: false, told: false });
    lights.reset(); altars.reset(); shownPlace = '';
    for (const f of foes) { [f.x, f.z] = f.path[0]; f.i = 1; f.dead = false; f.gone = 0; f.root.setEnabled(true); f.root.scaling.setAll(1); }
    for (const l of world.leaves) l.rotation.y = 0;
  };

  const update = dt => {
    time += dt;
    if (playing) { intro = Math.min(1, intro + dt / 6.5); if (intro > 0.15 && intro - dt / 6.5 <= 0.15) announce('La jetée'); if (time > bellAt) { sound.bell(); bellAt = time + 26 + Math.random() * 14; } }
    held = Math.max(0, held - dt); punch = Math.max(0, punch - dt * 1.6);
    // Déplacement, dans le repère de la caméra.
    let mx = stick.x + (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0), my = -stick.y + (keys.has('u') ? 1 : 0) - (keys.has('d') ? 1 : 0), run = keys.has('run');
    const pad = navigator.getGamepads?.()[0];
    if (pad) { const dead = v => (Math.abs(v) > 0.18 ? v : 0); mx += dead(pad.axes[0]); my -= dead(pad.axes[1]); const lx = dead(pad.axes[2] ?? 0), ly = dead(pad.axes[3] ?? 0); if (lx || ly) { yaw -= lx * dt * 2.4; pitch = clamp(pitch + ly * dt * 1.4, -0.24, 0.75); idleLook = 0; } run ||= pad.buttons[7]?.pressed || pad.buttons[10]?.pressed; }
    let amount = Math.min(1, Math.hypot(mx, my)); if (amount < 0.12 || !playing || state.ended || held > 0) amount = 0;
    if (stick.id !== null && amount > 0.86) run = true;
    const want = amount === 0 ? 0 : run ? 6.4 : 2.9 * Math.max(0.6, amount);
    if (amount > 0) { const dir = Math.atan2(mx, my), goal = yaw + Math.PI - dir; heading += angle(heading, goal) * Math.min(1, dt * 9); }
    speed += (want - speed) * Math.min(1, dt * (want > speed ? 6 : 10)); if (speed < 0.05) speed = 0;
    const dx = Math.sin(heading) * speed * dt, dz = Math.cos(heading) * speed * dt, bx = pos.x, bz = pos.z;
    if (walkable(pos.x + dx, pos.z, 0.62, state.gate)) pos.x += dx; if (walkable(pos.x, pos.z + dz, 0.62, state.gate)) pos.z += dz;
    pos.y += (groundAt(pos.x, pos.z) - pos.y) * Math.min(1, dt * 14);
    const real = Math.hypot(pos.x - bx, pos.z - bz) / Math.max(dt, 1e-4), next = real < 0.35 ? 'Idle' : real > 4.4 ? 'Running_A' : 'Walking_A';
    if (next !== gait) { gait = next; hero.play(gait, { loop: true, fadeMs: 240, speed: gait === 'Running_A' ? 1.24 : gait === 'Walking_A' ? 1.42 : 0.8 }); }
    stride += real * dt; if (stride > (gait === 'Running_A' ? 2.05 : 1.15)) { stride = 0; sound.step(gait === 'Running_A'); }
    hero.root.position.copyFrom(pos); hero.root.rotation.y = heading; hero.update(dt * 1000, null); settleArms();
    // La lanterne pend de sa main, avec un léger balancement.
    hand.computeWorldMatrix(true); lampRoot.position.copyFrom(hand.getAbsolutePosition()); lampRoot.position.x += Math.cos(heading) * 0.16; lampRoot.position.z -= Math.sin(heading) * 0.16; lampRoot.rotation.set(Math.sin(time * 5.2) * 0.05 * (0.4 + real * 0.3), heading, Math.sin(time * 4.1) * 0.05 * (0.4 + real * 0.3));
    lantern.position.set(lampRoot.position.x + Math.sin(heading) * 0.35, lampRoot.position.y - 0.1, lampRoot.position.z + Math.cos(heading) * 0.35); lantern.intensity = 46 * (0.92 + 0.06 * Math.sin(time * 9.1) + 0.04 * Math.sin(time * 21.7));

    // Les bougies s'allument à son passage.
    if (playing) lights.spots.forEach((s, i) => { const r = s.z < -84 ? 13 : s.z < -64 ? 7.6 : s.y > 2.5 ? 7 : 4.6; if ((s.x - pos.x) ** 2 + (s.z - pos.z) ** 2 < r * r && lights.light(i)) sound.candle(); });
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
      const hx = pos.x - f.x, hz = pos.z - f.z, d = Math.hypot(hx, hz), to = Math.atan2(hx, hz), off = Math.abs(angle(f.a, to)), sees = playing && d < 9 && off < 0.7 && walkable((pos.x + f.x) / 2, (pos.z + f.z) / 2, 0.1, state.gate);
      let gx, gz, v = 1.25; if (sees) { gx = pos.x; gz = pos.z; v = 3.6; } else { [gx, gz] = f.path[f.i]; if (Math.hypot(gx - f.x, gz - f.z) < 0.3) { f.i = (f.i + 1) % f.path.length; f.wait = 1.2; } }
      f.wait = Math.max(0, f.wait - dt); if (f.wait > 0 && !sees) v = 0; if (held > 0) v = 0;
      const turn = Math.atan2(gx - f.x, gz - f.z); f.a += angle(f.a, turn) * Math.min(1, dt * 2.6); f.x += Math.sin(f.a) * v * dt; f.z += Math.cos(f.a) * v * dt;
      f.root.position.set(f.x, 0.06 + 0.07 * Math.sin(time * 1.7 + f.i), f.z); f.root.rotation.set(sees ? 0.12 : 0.03, f.a, 0.02 * Math.sin(time * 1.3));
      if (d < 1.9 && playing && held === 0) { f.dead = true; held = 1.5; punch = 1; sound.clash(); say(off > 1.7 ? 'Combat ! Tu l’as pris dans le dos : tu joues en premier.' : 'Combat ! Il t’a vu venir : c’est lui qui commence.', 4.5); }
    }
    $('flash').style.opacity = punch * 0.8;

    // Où sommes-nous ?
    if (playing && intro > 0.2) { const at = ZONES.find(z => z.name && pos.x > z.x0 && pos.x < z.x1 && pos.z > z.z0 && pos.z < z.z1); announce(Math.hypot(pos.x - PLACE.x, pos.z - PLACE.z) < PLACE.r - 1 ? PLACE.name : at?.name); }
    if (!state.ended && pos.z < -96.2 && Math.abs(pos.x) < 4) { state.ended = true; sound.bell(); setTimeout(() => { $('hint').textContent = 'Les portes s’ouvrent sur la nef. Ici commence le combat contre le Veilleur.'; $('go').textContent = 'Recommencer'; $('veil').classList.remove('clear'); playing = false; }, 900); }
    if (time > sayUntil) $('say').style.opacity = 0; if (time > placeUntil) $('place').style.opacity = 0;

    // --- Caméra : derrière elle, un peu basse, et elle recule quand un mur la gêne ---
    idleLook += dt; if (amount > 0 && idleLook > 1.6) yaw += angle(yaw, heading - Math.PI) * Math.min(1, dt * 0.9);
    const portrait = engine.getAspectRatio(camera) < 1, target = new Vector3(pos.x, pos.y + 2.25, pos.z), far = portrait ? 7.4 : 6.1; let dist = far;
    const cy = Math.cos(pitch), ox = Math.sin(yaw) * cy, oz = Math.cos(yaw) * cy, oy = Math.sin(pitch);
    for (let k = 1.4; k <= far; k += 0.3) if (!open(target.x + ox * k, target.z + oz * k)) { dist = Math.max(1.5, k - 0.35); break; }
    dist *= 1 - punch * 0.12;
    const wantEye = new Vector3(target.x + ox * dist + Math.cos(yaw) * 0.55, Math.max(groundAt(target.x, target.z + oz * dist) + 0.35, target.y + oy * dist + 0.25), target.z + oz * dist - Math.sin(yaw) * 0.55);
    const wantAim = new Vector3(target.x + Math.cos(yaw) * 0.55 - ox * 3, target.y + 0.55 - oy * 3, target.z - Math.sin(yaw) * 0.55 - oz * 3);
    const e = intro * intro * (3 - 2 * intro), wide = new Vector3(5.5 * (1 - e), 7.5, 63);
    if (intro < 1) { eye.copyFrom(Vector3.Lerp(wide, wantEye, e)); aim.copyFrom(Vector3.Lerp(new Vector3(0, 20, -60), wantAim, e)); }
    else { const k = 1 - Math.exp(-dt * 9); Vector3.LerpToRef(eye, wantEye, k, eye); Vector3.LerpToRef(aim, wantAim, 1 - Math.exp(-dt * 13), aim); }
    camera.position.copyFrom(eye); if (punch > 0) camera.position.addInPlaceFromFloats(Math.sin(time * 71) * 0.05 * punch, Math.sin(time * 83) * 0.05 * punch, 0);
    camera.setTarget(aim); camera.fov = frameFov(0.95, engine.getAspectRatio(camera));

    // Trois lueurs suivent les bougies allumées les plus proches.
    const near = lights.spots.map((s, i) => [s, (s.x - pos.x) ** 2 + (s.z - pos.z) ** 2, lights.life[i]]).filter(n => n[2] > 0.5 && n[1] < 260).sort((a, b) => a[1] - b[1]);
    const picked = []; for (const n of near) { if (picked.length === 3) break; if (picked.every(p => Math.hypot(p.x - n[0].x, p.z - n[0].z) > 5)) picked.push(n[0]); }
    ALTARS.forEach((a, i) => { if (state.flames[i] && Math.hypot(a.x - pos.x, a.z - pos.z) < 22) picked.unshift({ x: a.x, y: 2.2, z: a.z, strong: 2.4 }); });
    glows.forEach((l, i) => { const p = picked[i], goal = p ? 20 * (p.strong ?? 1) * (0.92 + 0.08 * Math.sin(time * 8 + i * 2)) : 0; if (p && (l.intensity < 1 || Math.hypot(l.position.x - p.x, l.position.z - p.z) < 0.6)) l.position.set(p.x, p.y + 0.95, p.z); const here = p && Math.hypot(l.position.x - p.x, l.position.z - p.z) < 0.6; l.intensity += ((here ? goal : 0) - l.intensity) * Math.min(1, dt * 7); });
    moon.position.set(pos.x - moon.direction.x * 45, pos.y - moon.direction.y * 45, pos.z - moon.direction.z * 45);

    sky.update(camera.position, time); water.enable(pos.z > -13); if (pos.z > -13) water.update(camera.position, time); haze.update(camera.position, time); shine(0.15, time * 1000);
    floating.update(dt, time); lights.update(dt, time); altars.update(dt, time); drawPlan();
  };
  /** La caméra peut passer au-dessus de l'eau et des jardins, pas dans les maisons. */
  const open = (x, z) => z > 12 || walkable(x, z, -0.7, true) || (x > GARDEN.x0 && x < GARDEN.x1 && z > GARDEN.z0 && z < GARDEN.z1);

  update(0.016);
  await scene.whenReadyAsync();
  // Adapte la finesse à la machine.
  let last = performance.now(), slow = 0, fast = 0;
  const frame = now => { const ms = now - last; last = now; if (document.hidden) return; update(clamp(ms / 1000, 0, 0.05)); scene.render(); if (playing) { slow = ms > 23 ? slow + 1 : Math.max(0, slow - 1); fast = ms < 13 ? fast + 1 : 0; if (slow > 40 && level < 2) { level *= 1.2; engine.setHardwareScalingLevel(sharp * level); slow = 0; } if (fast > 600 && level > 1) { level = Math.max(1, level / 1.2); engine.setHardwareScalingLevel(sharp * level); fast = 0; } } };
  engine.runRenderLoop(() => frame(performance.now()));
  let resizing; new ResizeObserver(() => { clearTimeout(resizing); resizing = setTimeout(() => engine.resize(), 120); }).observe(canvas);
  document.addEventListener('visibilitychange', () => (document.hidden ? sound.pause() : sound.resume()));
  $('hint').textContent = touch ? 'Pouce gauche pour marcher, à fond pour courir. Pouce droit pour regarder autour.' : 'ZQSD ou flèches pour marcher, Maj pour courir. Glisse avec la souris pour regarder.';
  $('go').hidden = false; $('tools').hidden = false;
  $('go').addEventListener('click', () => { if (state.ended) reset(); void sound.start(); $('veil').classList.add('clear'); playing = true; canvas.focus(); setTimeout(() => say('Rejoins la cathédrale.', 5), 6800); });
  $('planBtn').addEventListener('click', togglePlan);
  let quiet = false; $('soundBtn').addEventListener('click', () => { quiet = !quiet; sound.mute(quiet); $('soundBtn').setAttribute('aria-pressed', !quiet); $('soundBtn').textContent = quiet ? 'Son coupé' : 'Son'; });
  if (import.meta.env.MODE === 'test') Object.assign(window, { map: { engine, scene, camera, update, pos, state, foes, hero, look: v => { yaw = v[0]; pitch = v[1]; }, face: h => { heading = h; }, keys, begin: () => { playing = true; intro = 1; $('veil').remove(); }, intro: v => { playing = true; intro = v; }, snap: () => { for (let i = 0; i < 40; i++) update(0.05); } } });
  document.body.dataset.ready = 'yes';
}
main().catch(e => { console.error(e); $('hint').textContent = 'Ce lieu n’a pas pu s’afficher sur cet appareil.'; });
