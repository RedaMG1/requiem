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
import { MISSION } from '../data/mission';
import { createMission } from './mission';
import { ALTARS, ceilingAt, FOES, GARDEN, GATE_Z, groundAt, isLow, ORCHARD, PLACE, sightline, slide, treadAt, TREE, walkable, ZONES } from './plan';
import { PANES, TOWN } from './glow';
import { createStages } from './stage';
import { canStrike, createWatcher, farthest, isAmbush, stepWatcher } from './watcher';
import { Chase } from './chase';
import { SPEED } from './stride';
import { Gesture } from './gesture';
import { Handover } from './handover';
import { Kindling } from './kindling';
import { createLamp, FLAME, flicker } from './lamp';
import { FALLEN, NIGHTLIGHTS, REACH, tally } from './nightlights';
import { createSway } from './sway';
import { mix, smoothDamp, smoothstep, turnDamp, wrap } from './smooth';
import { createSound } from './sound';
import { createDrive } from './drive';
import { createView } from './view';
import { loadTown, plainMaterial } from './stone';
import { breathe, createAir } from '../scene/film';
import { Walker } from './walker';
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
  const ambient = new HemisphericLight('ambient', new Vector3(0, 1, 0), scene); ambient.diffuse = new Color3(0.24, 0.4, 0.72); ambient.groundColor = new Color3(0.16, 0.1, 0.09); ambient.specular = Color3.Black(); ambient.intensity = 1.15;
  const moon = new DirectionalLight('moon', new Vector3(0.16, -0.5, 1).normalize(), scene); moon.diffuse = new Color3(0.42, 0.62, 1); moon.intensity = 1.6; moon.autoUpdateExtends = false; moon.autoCalcShadowZBounds = false;
  Object.assign(moon, { orthoLeft: -20, orthoRight: 20, orthoTop: 20, orthoBottom: -20, shadowMinZ: 1, shadowMaxZ: 90 });
  const lantern = new PointLight('lantern', new Vector3(), scene); lantern.diffuse = new Color3(...FLAME.color); lantern.range = FLAME.range;
  const glows = [0, 1, 2].map(i => { const l = new PointLight(`glow${i}`, new Vector3(0, -50, 0), scene); l.diffuse = new Color3(1, 0.47, 0.17); l.range = 13; l.intensity = 0; return l; });

  const world = createWorld(scene, await loadTown(scene));
  // La façade est à contre-jour : une lueur froide et rasante en dessine la pierre, et le feu du parvis la réchauffe par en bas.
  const relief = new DirectionalLight('relief', new Vector3(0.75, -0.42, -0.5).normalize(), scene); relief.diffuse = new Color3(0.4, 0.55, 0.8); relief.intensity = 1.5; relief.includedOnlyMeshes = world.minster;
  moon.excludedMeshes = world.minster;
  // La pierre lit la lanterne dans l'air du lieu (`scene/film.ts`) : plus doux, avec l'ombre du frère, et bien moins cher qu'une vraie lampe.
  lantern.excludedMeshes = world.meshes;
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
  hero.left = 'hook';
  for (const m of hero.meshes) { m.receiveShadows = true; m.alwaysSelectAsActiveMesh = true; }
  const hand = hero.root.getDescendants(false).find(n => n.name === 'handslot.l');
  const lampIron = plainMaterial(scene, 'lamp-iron', [0.09, 0.085, 0.09], 0.45, 0.8);
  lampIron.directIntensity = 0.1; // la flamme est à un doigt du fer : sans cela, elle le blanchirait
  const lamp = await createLamp(scene, lampIron, plainMaterial(scene, 'lampfire', [0, 0, 0], 1, 0, [3.4, 1.45, 0.42]));

  hero.update(0, null);
  const walker = new Walker(hero.root, { ground: groundAt, tread: treadAt, slide: body => slide(body, 0.62, state.gate) }), { pos, vx, vz, face, height, gait } = walker, sway = createSway(hero.meshes.find(m => m.name === 'Corps') ?? hero.meshes[0]), handover = new Handover(hero.root);
  // Ses gestes se posent par-dessus sa marche : ramasser, tendre la main, pousser.
  const gesture = new Gesture(walker), kindling = new Kindling(walker, gesture, hero.root.getDescendants(false).find(n => n.name === 'handslot.r'), lamp.glow);
  /** La bougie tombée de chaque niche : son rang parmi les lumières, et où elle est. */
  const strays = NIGHTLIGHTS.map((_, k) => { const index = lights.spots.findIndex(q => q.find === k && q.lies), q = lights.spots[index], at = v => new Vector3(v.x, v.y, v.z); return { index, home: at(q), lies: at(q.lies), along: at(q.along), tall: FALLEN.tall }; });

  // --- Les veilleurs errants ---
  const foes = FOES.map(({ path, home, safe }) => Object.assign(createWatcher(path), { home, safe, area: areaAt(...path[0]), shade: false, look: createWanderer(scene, world.materials), gone: 0, heat: 0, bow: 0 }));

  const shadows = new ShadowGenerator(1024, moon); shadows.usePercentageCloserFiltering = true; shadows.bias = 0.004; shadows.normalBias = 0.03; shadows.darkness = 0.25;
  for (const m of [...world.casters, ...hero.meshes.slice(0, -1), ...foes.flatMap(f => f.look.parts)]) shadows.addShadowCaster(m, false);

  const air = createAir({ sheet: world.stuff.warmth.texture, x: TOWN.x, z: TOWN.z, metres: TOWN.metres, panes: PANES });
  breathe(scene.materials.filter(m => !/^(window|lampfire|lantern-fire|lamp-iron)$/.test(m.name)), air);

  scene.activeCamera = camera;
  const pipeline = createPipeline(scene);
  pipeline.imageProcessing.exposure = 1.95; pipeline.imageProcessing.vignetteWeight = 1.3;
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
  const view = createView(canvas, touch), drive = createDrive(canvas, $('stick'), view, { active: () => mode === 'map', click: () => act(), pad: { 8: () => { if (playing) mission.toggle(); } } }), { keys } = drive;
  addEventListener('keydown', e => { if (mode !== 'map' || e.repeat) return; if (e.code === 'KeyM') togglePlan(); if (e.code === 'KeyJ' && playing && !e.ctrlKey && !e.metaKey) mission.toggle(); if (e.code === 'KeyF' || e.code === 'KeyE') act(); });

  // --- Ce que le joueur lit ---
  let sayUntil = 0, placeUntil = 0, shownPlace = '', time = 0;
  const say = (text, s = 4) => { $('say').textContent = text; $('say').style.opacity = 1; sayUntil = time + s; };
  const announce = name => { if (!name || name === shownPlace) return; shownPlace = name; $('place').textContent = name; $('place').style.opacity = 1; placeUntil = time + 2.6; };
  const sound = createSound(); // Il choisit aussi la musique, jouée par le combat.

  // --- Le rappel de mission : J, le bouton, ou Select à la manette ---
  const mission = createMission($('mission'), $('missionBtn'), ALTARS.map(a => a.where));

  // --- Le plan de dev : la même carte, vue de dessus ---
  const plan = $('plan'), pen = plan.getContext('2d'), scale = 2.35, PX = x => 176 + x * scale, PZ = z => 254 + z * scale;
  const togglePlan = () => { const on = plan.classList.toggle('on'); $('planBtn').setAttribute('aria-pressed', on); };
  const drawPlan = () => {
    if (!plan.classList.contains('on')) return;
    pen.clearRect(0, 0, 352, 380); pen.fillStyle = '#5b5044';
    for (const { x0, x1, z0, z1 } of ZONES) pen.fillRect(PX(x0), PZ(z0), (x1 - x0) * scale, (z1 - z0) * scale);
    pen.beginPath(); pen.arc(PX(PLACE.x), PZ(PLACE.z), PLACE.r * scale, 0, 7); pen.fill();
    pen.fillStyle = '#2a3322'; pen.fillRect(PX(GARDEN.x0), PZ(GARDEN.z0), (GARDEN.x1 - GARDEN.x0) * scale, (GARDEN.z1 - GARDEN.z0) * scale); pen.beginPath(); pen.arc(PX(TREE.x), PZ(TREE.z), TREE.r * scale, 0, 7); pen.fill();
    for (const { x, z, r } of ORCHARD) { pen.beginPath(); pen.arc(PX(x), PZ(z), r * scale * 2, 0, 7); pen.fill(); }
    if (!state.gate) { pen.fillStyle = '#b98a3a'; pen.fillRect(PX(-5), PZ(GATE_Z) - 2, 10 * scale, 4); }
    ALTARS.forEach(({ x, z }, i) => { pen.fillStyle = state.flames[i] ? '#ffcf6b' : '#5b4a2c'; pen.strokeStyle = '#e8b04a'; pen.lineWidth = 2; pen.beginPath(); pen.arc(PX(x), PZ(z), 6, 0, 7); pen.fill(); pen.stroke(); });
    NIGHTLIGHTS.forEach(({ x, z }, k) => { if (!state.nightlights[k]) return; pen.fillStyle = '#ffcf6b'; pen.beginPath(); pen.arc(PX(x), PZ(z), 3, 0, 7); pen.fill(); });
    for (const f of foes) { if (f.dead) continue; const [x, z] = [PX(f.x), PZ(f.z)]; pen.fillStyle = f.mood === 'calm' ? 'rgba(232,217,168,.2)' : 'rgba(224,67,76,.4)'; pen.beginPath(); pen.moveTo(x, z); pen.arc(x, z, 9 * scale, Math.PI / 2 - f.a - 0.68, Math.PI / 2 - f.a + 0.68); pen.fill(); pen.fillStyle = '#d8d0c2'; pen.beginPath(); pen.arc(x, z, 5, 0, 7); pen.fill(); }
    pen.save(); pen.translate(PX(pos.x), PZ(pos.z)); pen.rotate(-face.value); pen.fillStyle = '#e0434c'; pen.strokeStyle = '#ffd9a0'; pen.lineWidth = 2; pen.beginPath(); pen.moveTo(0, 13); pen.lineTo(9, -9); pen.lineTo(0, -4); pen.lineTo(-9, -9); pen.closePath(); pen.fill(); pen.stroke(); pen.restore();
  };

  // --- La partie ---
  const START = { x: 0, z: 44 };
  const eye = camera.position.clone(), aim = new Vector3(0, 9, 0);
  walker.place(START.x, START.z, Math.PI);
  /** La caméra peut passer au-dessus de l'eau et des jardins, pas dans les maisons. */
  const chase = new Chase({ open: (x, z) => z > 1.4 || isLow(x, z) || walkable(x, z, -0.25, true), free: (x, z) => z > 1.4 || isLow(x, z) || walkable(x, z, 0.12, true), ceiling: ceilingAt, ground: groundAt }), wantEye = chase.eye, wantAim = chase.aim;
  chase.snap(pos);
  /** De combien il est à genoux, vu de la caméra ; et où elle va se mettre, en radians, à droite de son dos. */
  const kneel = { value: 0, speed: 0 }, BESIDE = 0.62;
  const wideEye = new Vector3(), farAim = new Vector3(0, 20, -60);
  const picked = [null, null, null], NOTHING = { x: 0, y: -50, z: 0, far: true };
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
    gesture.drop(); kindling.forget(); kindled = null; walker.place(START.x, START.z, Math.PI); view.reset(); chase.snap(pos); intro = 0; held = 0; gateOpen = 0; Object.assign(state, { flames: ALTARS.map(() => false), gate: false, ended: false, told: false, warned: false }); cine = null; world.portal.setEnabled(false); mission.close();
    lights.reset(); altars.reset(); NIGHTLIGHTS.forEach((_, k) => wake(k, 0)); shownPlace = '';
    for (const f of foes) { f.dead = false; calm(f); f.look.root.setEnabled(true); f.look.root.scaling.setAll(1); }
    for (const l of world.leaves) l.rotation.y = 0;
  };

  /** Il oublie tout et reprend sa ronde, au plus loin du joueur. */
  const calm = f => { const { x, z, a, turn, next, mood, body } = createWatcher(f.path, farthest(f.path, pos.x, pos.z)); Object.assign(f, { x, z, a, turn, next, mood, body, since: 0, wait: 0, blind: 0, gone: 0, bow: 0 }); };

  // --- Agir : frapper la première, ou pousser les portes ---
  const DOOR = { z: -93.4, stop: -97.1, leaf: -98.02 };
  /** Ce que la touche ferait maintenant. */
  const possible = () => {
    if (mode !== 'map' || !playing || intro < 1 || kindling.state !== 'idle') return null;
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
  /** La veilleuse qu'il est en train d'allumer. */
  let kindled = null;
  function kindle(k) { kindled = k; kindling.start(NIGHTLIGHTS[k], strays[k]); }
  /** Une veilleuse de plus : ses bougies prennent, puis les fenêtres du quartier. */
  function glowing(k) {
    lights.spots.forEach((q, i) => { if (q.find === k) lights.light(i); }); sound.act('windows'); punch = 0.35; wake(k, 0.001);
    const lit = state.nightlights.filter(Boolean).length; say(tally(lit), lit === NIGHTLIGHTS.length ? 7 : 4.5); if (lit === NIGHTLIGHTS.length) sound.bell();
  }
  const enterCine = next => { kindling.stop(0.12); mode = 'cine'; if (next.kind !== 'door') handover.keep(); cine = { t: 0, slow: 1, ...next }; showOffer(null); $('spot').hidden = true; spotted = null; drive.clear(); };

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
  function pushDoors() { enterCine({ kind: 'door', end: 3.3, late: 0, wide: false, palm: new Vector3(0.34, treadAt(0, DOOR.stop) + 1.72, DOOR.leaf) }); say('', 0); }

  /** Les gestes qui mènent au combat. Rend le temps du jeu, plus lent autour du choc. */
  const playCine = dt => {
    const c = cine, f = c.foe; c.t += dt;
    if (c.kind === 'door') {
      // Rien ne s'ouvre avant qu'il ne soit devant : le temps du geste l'attend.
      if (pos.z > DOOR.stop + 0.2 && c.t > 0.4 && c.late < 2.5) { c.late += dt; c.t = 0.4; }
      // La paume d'abord, puis tout le poids du corps : le battant cède, et sa main le suit.
      if (!c.reached && c.t > 0.42) { c.reached = true; gesture.grip = 'flat'; gesture.watch(c.palm, 0.4); gesture.pose('lunge', 0.55, 0.55, 0.25); gesture.right.go({ at: c.palm }, 0.5); }
      if (!c.leant && c.t > 0.92) { c.leant = true; gesture.pose('lunge', 1, 0.7, 0.32); sound.act('palm'); sound.act('heave'); }
      if (!c.freed && c.t > 1.65) { c.freed = true; gesture.end(0.7); }
      const k = smoothstep(1.0, 2.9, c.t); c.palm.x = Math.max(0.34, 0.37 + 2.15 * k); world.portal.setEnabled(k > 0); world.portal.scaling.x = 0.5 + 4.3 * k; world.portal.material.emissiveColor.set(3.4 + 5 * k, 2.1 + 3.6 * k, 1.05 + 2.2 * k);
      if (!c.wide && c.t > 1.0) { c.wide = true; sound.act('doors'); }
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

  /** Ce que ses mains font cette image, et ce que cela change autour de lui. */
  const handle = dt => {
    const beat = kindling.update(dt);
    if (beat) sound.act(beat);
    if (beat === 'light') { lights.light(strays[kindled].index); sound.candle(); }
    if (beat === 'rest') { lights.move(strays[kindled].index, kindling.base, kindling.axis); glowing(kindled); }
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
    gesture.drop(); walker.place(pos.x, pos.z, face.value);
    if (c.kind === 'door' && outcome === 'victory') {
      state.ended = true; playing = false; mode = 'map';
      ended();
      return void cut.shade(0, 700);
    }
    const f = c.foe;
    if (outcome === 'victory') { f.dead = true; f.gone = 0; f.mood = 'calm'; f.bow = 0; for (const other of foes) if (other !== f && !other.dead) calm(other); }
    else {
      const [x, z, a] = c.kind === 'door' ? [0, -90.5, Math.PI] : f.safe;
      walker.place(x, z, a); for (const other of foes) if (!other.dead) calm(other);
    }
    chase.snap(pos); view.look(face.value - Math.PI, 0.13);
    safe = 1.6; mode = 'map'; void view.capture(); last = performance.now();
    if (outcome === 'victory') say(foes.every(o => o.dead) ? 'Plus aucun veilleur ne marche dehors.' : WANDERERS[foes.indexOf(f)].farewell, 4.5);
    else say(c.kind === 'door' ? 'Te revoilà sur le parvis. Les portes sont toujours là.' : outcome === 'fled' ? 'Tu as fui. Il a repris sa ronde.' : 'Tu te relèves un peu plus loin. Il a repris sa ronde.', 5);
    await cut.shade(0, 900);
  }
  
  const AWAY = { x: 0, z: 90, pace: 0 }, seesThrough = (x0, z0, x1, z1) => sightline(x0, z0, x1, z1, state.gate);
  /** Ce que la carte donne à entendre, une fois par image. */
  const hearing = { x: 0, z: 0, yaw: 0, pace: 0, landed: false, fell: -1, rose: -1, swing: 0, area: 'jetty', foes };
  const update = real => {
    if (cine) playCine(real);
    if (mode === 'fight') return;
    const dt = cine ? real * cine.slow : real;
    time += dt; safe = Math.max(0, safe - dt);
    if (playing) { intro = Math.min(1, intro + dt / 6.5); if (intro > 0.15 && intro - dt / 6.5 <= 0.15) announce('La jetée'); if (time > bellAt) { sound.bell(); bellAt = time + 26 + Math.random() * 14; } }
    held = Math.max(0, held - dt); punch = Math.max(0, punch - dt * 1.6);
    // Déplacement, dans le repère de la caméra.
    const going = drive.read(dt); let { amount, run } = going;
    view.update(dt);
    const yaw = view.yaw;
    if (!playing || state.ended || held > 0) amount = 0; if (cine) amount = cine.kind === 'door' && pos.z > DOOR.stop ? 1 : 0;
    if (cine) run = false;
    const want = amount === 0 ? 0 : cine ? Math.min(2.3, 0.5 + (pos.z - DOOR.stop) * 2.2) : run ? SPEED.sprint : SPEED.jog * Math.max(0.35, amount), course = amount === 0 ? face.value : cine ? Math.atan2(-pos.x, DOOR.stop - 0.6 - pos.z) : yaw + Math.PI - Math.atan2(going.x, going.y);
    const wish = { course, want, run, yaw, turn: undefined };
    kindling.steer(dt, amount > 0, wish);
    const moved = walker.move(dt, wish), struck = cine && cine.kind !== 'door';
    handle(dt);
    hero.right = gesture.grip ?? (moved > 2.6 ? 'run' : 'soft');
    hero.update(dt * 1000, null);
    // Pendant un geste, c'est l'animation qui tient le corps, pas la marche.
    if (struck) handover.ease(dt); else { gesture.lead(dt); walker.stride(dt); gesture.apply(dt); }
    kindling.follow(); if (kindling.moves) lights.move(strays[kindled].index, kindling.base, kindling.axis);
    sway.update(dt, vx.value, vz.value, gait.phase, moved);
    // La lanterne pend de sa main, avec un léger balancement.
    lamp.hang(hand, walker, dt); lantern.position.copyFrom(lamp.glow); air.lamp.copyFrom(lamp.glow); air.feet.copyFrom(hero.root.position); lantern.intensity = FLAME.power * 0.28 * flicker(time); air.flame = 14 * flicker(time);

    // Les bougies s'allument à son passage.
    if (playing) for (let i = 0; i < lights.spots.length; i++) { const q = lights.spots[i]; if (q.find !== undefined) continue; const r = q.z < -84 ? 13 : q.z < -64 ? 7.6 : q.y > 2.5 ? 7 : 4.6; if ((q.x - pos.x) ** 2 + (q.z - pos.z) ** 2 < r * r && lights.light(i)) sound.candle(); }
    ALTARS.forEach(({ x, z }, i) => {
      if (state.flames[i] || Math.hypot(x - pos.x, z - pos.z) > 3.7) return;
      state.flames[i] = true; altars.light(i); sound.act('altar'); punch = 0.6;
      if (state.flames.every(Boolean)) { state.gate = true; sound.act('gate', { x: 0, z: GATE_Z }); sound.bell(3.4); say('Toutes les flammes brûlent. Au nord de la place, la grille s’ouvre.', 6); } else say(`Une flamme brûle. Il en manque ${missing()}.`, 6);
    });
    for (let k = 0; k < NIGHTLIGHTS.length; k++) { const share = state.nightlights[k]; if (share > 0 && share < 1) wake(k, Math.min(1, share + dt / 2.8)); }
    if (state.gate) { gateOpen = Math.min(1, gateOpen + dt / 3.2); const e = gateOpen * gateOpen * (3 - 2 * gateOpen); world.leaves.forEach((l, i) => { l.rotation.y = (i ? 1 : -1) * e * 1.75; }); }
    if (!state.gate && !state.told && Math.abs(pos.x) < 5 && Math.abs(pos.z - GATE_Z) < 2.6) { state.told = true; sound.act('locked'); say(`Fermée. Il manque une flamme ${missing()}.`, 7); }

    // Veilleurs errants : ronde, doute, poursuite. La lanterne dit leur humeur.
    const prey = { x: pos.x, z: pos.z, pace: moved };
    foes.forEach((f, i) => {
      const { root, fire } = f.look;
      if (f.dead) { if (!root.isEnabled()) return; if (f.gone <= 0.4 && f.gone + dt > 0.4) sound.act('melt', f); f.gone += dt; const k = smoothstep(0.5, 2.3, f.gone); root.position.set(f.x, groundAt(f.x, f.z) - 0.1 * k, f.z); root.scaling.set(1 + 0.25 * k, Math.max(0.03, 1 - k), 1 + 0.25 * k); fire.emissiveColor.set(3.2 * (1 - k), 1.3 * (1 - k), 0.35 * (1 - k)); if (f.gone > 3.6) root.setEnabled(false); return; }
      const d = Math.hypot(f.x - pos.x, f.z - pos.z), mine = cine?.foe === f;
      // Trop loin, ou derrière trop de murs : il continue sa ronde, mais on ne le dessine pas.
      const seen = d < 42 && isSeen(f.area, AREAS[area || 'jetty'].see); if (root.isEnabled() !== seen) root.setEnabled(seen);
      const shade = seen && d < 24; if (f.shade !== shade) { f.shade = shade; castShadows(); }
      if (!cine && playing && safe === 0 && intro === 1) {
        const said = d < 30 ? stepWatcher(f, prey, f.home, dt, seesThrough) : stepWatcher(f, AWAY, f.home, dt, seesThrough);
        if (said === 'noticed') { spotted = f; spotUntil = time + 1.1; sound.act('noticed', f); }
        if (said === 'lost') sound.act('lost', f);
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
    if (playing && !struck) { hearing.x = pos.x; hearing.z = pos.z; hearing.yaw = yaw; hearing.pace = moved; hearing.landed = gait.landed; hearing.fell = gait.steps.fell; hearing.rose = gait.steps.rose; hearing.swing = lamp.swing; hearing.area = areaAt(pos.x, pos.z); sound.update(dt, hearing); }
    showOffer(possible());
    $('flash').style.opacity = punch * 0.8;

    // Où sommes-nous ?
    if (playing && intro > 0.2) { const at = ZONES.find(z => z.name && pos.x > z.x0 && pos.x < z.x1 && pos.z > z.z0 && pos.z < z.z1); announce(Math.hypot(pos.x - PLACE.x, pos.z - PLACE.z) < PLACE.r - 1 ? PLACE.name : at?.name); }
    if (time > sayUntil) $('say').style.opacity = 0; if (time > placeUntil) $('place').style.opacity = 0;

    // --- Caméra : elle suit le corps avec un peu de souplesse, et l'œil suit la souris sans retard ---
    // Quand il s'agenouille, elle s'approche et passe un peu sur sa droite : on voit ce que font ses mains.
    smoothDamp(kneel, kindling.busy ? 1 : 0, 0.3, dt);
    if (kindling.busy) { const off = wrap(view.yaw - face.value - Math.PI); if (off > -1 && off < BESIDE) view.drift((BESIDE - off) * (1 - Math.exp(-dt * 2.6))); }
    chase.update(dt, walker, moved, amount > 0, view, (engine.getAspectRatio(camera) < 1 ? 7.4 : 6) * view.zoom * (1 - 0.28 * kneel.value), punch, kneel.value * 0.8);
    const e = intro * intro * (3 - 2 * intro);
    if (intro < 1) { wideEye.set(5.5 * (1 - e), 7.5, 63); Vector3.LerpToRef(wideEye, wantEye, e, eye); Vector3.LerpToRef(farAim, wantAim, e, aim); } else { eye.copyFrom(wantEye); aim.copyFrom(wantAim); }
    camera.position.copyFrom(eye); if (punch > 0) camera.position.addInPlaceFromFloats(Math.sin(time * 71) * 0.05 * punch, Math.sin(time * 83) * 0.05 * punch, 0);
    camera.setTarget(aim); camera.fov = frameFov(chase.fov, engine.getAspectRatio(camera));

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
    floating.update(dt, time); lights.update(dt, time); altars.update(dt, time); mission.follow(state); drawPlan();
  };
  const mark = new Vector3(), SCREEN = new Viewport(0, 0, 1, 1), front = new Vector3(), ahead3 = () => aim.subtractToRef(camera.position, front);
  /** Les trois bougies allumées les plus proches, assez éloignées l'une de l'autre. Sans rien jeter en mémoire. */
  const altarGlow = ALTARS.map(a => ({ x: a.x, y: 2.2, z: a.z, strong: 2.4 }));
  function choose() {
    let n = 0; picked[0] = picked[1] = picked[2] = null;
    for (let i = 0; i < ALTARS.length && n < 3; i++) if (state.flames[i] && Math.hypot(ALTARS[i].x - pos.x, ALTARS[i].z - pos.z) < 22) picked[n++] = altarGlow[i];
    for (; n < 3; n++) { let best = null, near = 260; for (let i = 0; i < lights.spots.length; i++) { if (lights.life[i] < 0.5) continue; const q = lights.spots[i], d = (q.x - pos.x) ** 2 + (q.z - pos.z) ** 2; if (d >= near) continue; let free = true; for (let k = 0; k < n; k++) if ((picked[k].x - q.x) ** 2 + (picked[k].z - q.z) ** 2 < 25) free = false; if (free) { near = d; best = q; } } if (!best) break; picked[n] = best; }
  }

  update(0.016);
  // Ce qui n'apparaît que plus tard, sa lame et la lumière des portes, passe une fois devant la carte graphique : rien ne se prépare en plein jeu.
  const later = [world.portal, ...hero.weapon.meshes]; for (const m of later) m.setEnabled(true); world.portal.scaling.x = 0.5;
  scene.render(); await scene.whenReadyAsync(); scene.render(); for (const m of later) m.setEnabled(false);
  tell('Les veilleurs s’éveillent…');
  fight = await createFight(canvas, engine, world.stuff.matter, $('fight'), inside => createStages(inside, world.stuff), outcome => void backToMap(outcome));
  sound.conduct(fight.game.score);
  setQuality(quality.level);
  let last = performance.now(), paused = false;
  const frame = now => {
    const ms = now - last; last = now; if (document.hidden || mode === 'away') return;
    if (mode === 'fight') return fight.frame(now);
    // Un écran n'affiche pas ses images à la microseconde près : on lisse la durée, sinon le mouvement tremble.
    smoothDt = ms > 120 ? 1 / 60 : mix(smoothDt, clamp(ms / 1000, 0.002, 0.05), 0.25);
    // Avant de dessiner : changer la finesse efface l'écran, et on verrait une image noire.
    if (playing && !paused && mode === 'map' && quality.frame(now, true)) setQuality(quality.level);
    if (!paused) update(smoothDt); scene.render();
  };
  /** À appeler dans le clic ou l'appui qui fait entrer : le navigateur n'autorise le son et la souris qu'à ce moment-là. */
  const begin = quiet => {
    if (state.ended) reset(); void sound.start().then(() => mute(quiet)); void view.capture(); last = performance.now(); playing = true; $('tools').hidden = false; canvas.focus();
    setTimeout(() => say(`${MISSION.goal}.`, 5), 6800);
    setTimeout(() => say(touch ? 'Pouce gauche pour marcher, à fond pour courir. Pouce droit pour regarder.' : 'ZQSD ou flèches pour marcher, Maj pour sprinter. La souris pour regarder. J pour relire ta mission.', 7), 12_500);
  };
  // À la souris, Échap met en pause : le curseur revient, et on règle sa vitesse.
  const pause = on => { paused = on; sound.soften(on); $('rest').hidden = !on; if (!on) { last = performance.now(); quality.settle(); } };
  view.onChange(on => { if (playing && !touch && !state.ended && mode === 'map') pause(!on); });
  $('back').addEventListener('click', () => void view.capture());
  $('speed').value = view.sensitivity; $('speed').addEventListener('input', e => { view.sensitivity = Number(e.target.value); });
  canvas.addEventListener('click', () => { if (playing && !touch && mode === 'map') void view.capture(); });
  $('act').addEventListener('click', act);
  $('planBtn').addEventListener('click', togglePlan);
  $('missionBtn').addEventListener('click', () => mission.toggle());
  let silent = false; const mute = off => { silent = off; sound.mute(off); fight.setSound(!off); $('soundBtn').setAttribute('aria-pressed', !off); $('soundBtn').textContent = off ? 'Son coupé' : 'Son'; };
  $('soundBtn').addEventListener('click', () => mute(!silent));
  if (import.meta.env.MODE === 'test') Object.assign(window, { map: { get mode() { return mode; }, get cine() { return cine; }, act, possible, strike, caught, pushDoors, peace: () => { safe = 1e9; }, war: () => { safe = 0; }, fight, cut, backToMap, get paused() { return paused; }, mission, engine, scene, camera, update, pos, state, foes, hero, view, look: v => view.look(v[0], v[1]), face: h => { face.value = h; face.speed = 0; }, keys, gait, vx, vz, quality, setQuality, frame, begin: () => { playing = true; intro = 1; }, intro: v => { playing = true; intro = v; }, snap: () => { for (let i = 0; i < 40; i++) update(0.05); } } });
  return { begin, frame, resize: () => quality.settle(), sleep(on) { fight.sleep(on); if (on) sound.pause(); else { sound.resume(); quality.settle(); } } };
}
