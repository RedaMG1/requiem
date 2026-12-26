import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CHEST, SEAT, TABLE } from '../house/layout';
import { MORNING, NOTES } from '../script';
import { spot } from '../shots';
import { ahead, type Stage } from '../stage';
import { at, crouch, doze, EAST, face, NORTH, overShoulder, pick, spotAt, TABLE_VIEW } from './common';

/** Tant que l'araignée n'est pas dehors, on reste dans la maison. */
const THRESHOLD = -3.05;
/** Où elle court se cacher. */
const CORNERS = [[-2.75, 0.35], [-2.1, 2.45], [-3.0, -2.9]] as const;
/** Plus vite que ça près d'elle, elle s'échappe. Au bout de trois fois, elle est fatiguée. */
const STEALTH = { speed: 2.3, near: 2.3, tries: 3 };
/** Là où il la laisse partir, dans l'herbe. */
const MEADOW = [-2.6, -9.6] as const;

/** Le matin : le miracle, les bottes, l'araignée et le coffre. */
export async function morning(stage: Stage): Promise<void> {
  const { cast: { brother, sister, mother }, ui, sound, lens, props, flow } = stage;
  stage.set({ mood: 'morning', door: 1, people: ['brother', 'sister', 'mother'] });
  stage.place('brother', 'tableBrother', 'Sit_Chair_Idle', { seated: true });
  doze(stage);
  stage.place('sister', spotAt(-0.72, 0.42, NORTH), 'Idle');
  stage.place('mother', 'hearth', 'Idle');
  props.show('boots', at(1.3, -3.12), { turn: NORTH + 0.35 });
  sister.feel('smile', 0);
  sound.loop('p-birds', 0.5, 2500);
  sound.loop('p-day', 0.35, 2500);
  sound.loop('p-hearth', 0.3, 1500);
  lens.cut(TABLE_VIEW, 0.02);

  // Quelque chose galope sur son bras.
  let riding = true;
  const start = flow.now, hoof = new Vector3(), palm = new Vector3();
  void flow.until(() => {
    const t = (flow.now - start) / 1000, run = 0.5 - 0.5 * Math.cos(t * 1.5), hop = Math.abs(Math.sin(t * 6.4));
    hoof.set(-0.95 + 0.42 * run, 1.21 + 0.09 * hop, -0.36);
    props.show('horse', hoof, { turn: Math.sin(t * 1.5) > 0 ? EAST : -EAST, tilt: 0.22 * Math.cos(t * 6.4) });
    stage.reach('sister', 'right', palm.copyFrom(hoof).addInPlaceFromFloats(0.02, 0.3, 0.05), 1);
    return !riding;
  }).catch(() => {});
  ui.curtain(0, 1700);
  ui.place('Le matin');
  for (let i = 0; i < 9; i++) {
    sound.play('p-tap', { volume: 0.22 + 0.05 * (i % 2), rate: 1.3 });
    await stage.wait(i % 3 === 2 ? 330 : 245);
  }
  brother.sleep(false);
  stage.slump('brother', 0.12, 900);
  for (const side of ['left', 'right'] as const) stage.reach('brother', side, null, 700);
  stage.rustle(0.6);
  await stage.wait(900);
  face(stage, 'brother', 'sister');
  const [first, second, third, fourth, fifth, last] = MORNING.miracle;
  await stage.talk([first, second, third, fourth, fifth]);
  riding = false;
  // Il cache ses doigts pleins de colle.
  for (const [side, z] of [['left', -0.9], ['right', -0.42]] as const) stage.reach('brother', side, new Vector3(-1.05, 0.78, z), 500);
  await stage.talk([last]);
  props.hand('horse', sister.rightHand, new Vector3(0, 0, -0.1), { turn: EAST });
  stage.reach('sister', 'right', null, 400);
  sister.play('Cheer', { fadeMs: 200 });
  await stage.wait(900);
  for (const side of ['left', 'right'] as const) stage.reach('brother', side, null, 500);
  void stage.lead('sister', [at(-0.4, 1.25), at(-2.35, 1.0)], { speed: 2.6, gap: 40 }).catch(() => {});

  // Les bottes.
  await stage.rise(ahead(stage.mark('tableBrother'), -0.35, -0.95));
  brother.look(null);
  stage.free('open', { ms: 1000, north: THRESHOLD });
  ui.goal('Mets tes bottes, près de la porte');
  const boots = stage.mark('boots');
  await stage.arrive(boots.position, 1.2, 'Mettre tes bottes');
  await pick(stage, props.at('boots').position.clone(), () => sound.play('p-cloth2', { volume: 0.8 }));
  props.show('boots', null);
  sound.play('p-step', { volume: 0.25 });
  // Sa mère ne se retourne pas.
  void stage.turn('brother', mother.root.position, 600);
  overShoulder(stage, mother.root.position, 1300);
  await stage.talk(MORNING.boots, { gaze: false });
  void stage.lead('sister', [at(-2.0, 1.55), at(-3.0, 0.6), at(-2.45, -1.7)], { speed: 2.8, gap: 40 }).catch(() => {});
  sister.look(null);
  await stage.wait(700);
  await stage.turn('mother', brother.root.position, 900);
  mother.look(spot(brother.eyes));
  await stage.talk(MORNING.truth, { gaze: false });
  ui.note(NOTES.fingers);
  mother.look(null);
  await stage.wait(3600);
  ui.note(null);
  await stage.wait(500);
  mother.look(spot(brother.eyes));
  await stage.talk(MORNING.notToday, { gaze: false });

  await spider(stage);
  await release(stage);
  await chest(stage);
  sound.loop('p-hearth', 0, 1400);
  ui.curtain(1, 1300);
  await stage.wait(1500);
}

/** Un cri. Lisa est debout sur une chaise, un balai à la main. */
async function spider(stage: Stage): Promise<void> {
  const { cast: { brother, sister }, ui, sound, props, stroll } = stage;
  let corner = 0;
  const bug = props.at('spider'), hole = () => { const [x, z] = CORNERS[corner % CORNERS.length]!; return at(x, z); };
  props.show('spider', hole(), { turn: 1 });
  props.show('horse', null);
  sister.give('stick');
  stage.place('sister', { position: new Vector3(-1.5, SEAT, -0.62), facing: Math.atan2(-1.2, 1) }, 'Attente');
  sound.play('p-gasp', { rate: 1.35, volume: 0.9 });
  sound.play('p-chair', { volume: 0.7 });
  sister.look(bug.position);
  void stage.turn('brother', sister.root.position, 380);
  overShoulder(stage, sister.root.position, 700, { far: 3.1, lift: 1.7 });
  await stage.talk(MORNING.spider, { gaze: false });
  brother.look(null);

  // Un bol, puis de la douceur.
  const shelf = new Vector3(0.72, TABLE.top, -0.98);
  props.show('trap', shelf);
  stage.free('open', { ms: 900, north: THRESHOLD });
  ui.goal('Prends un bol, sur la table');
  await stage.arrive(new Vector3(0.9, 0, -1.8), 1.35, 'Prendre le bol');
  stage.take();
  await stage.turn('brother', shelf, 240);
  stage.reach('brother', 'right', shelf, 320);
  await stage.wait(360);
  sound.play('p-tap', { volume: 0.5 });
  props.hand('trap', brother.rightHand, new Vector3(0, 0.02, -0.12), { tilt: Math.PI });
  stage.reach('brother', 'right', null, 420);
  stage.free('open', { ms: 600, north: THRESHOLD });
  ui.goal('Approche-toi de l’araignée, sans courir');
  // Elle court dès qu'on court.
  for (let turn = 0; ; turn++) {
    const den = hole();
    brother.look(den);
    const gap = () => Math.hypot(brother.root.position.x - den.x, brother.root.position.z - den.z);
    if (await stage.arrive(den, 1.25, 'Poser le bol dessus', () => turn < STEALTH.tries && stroll.speed > STEALTH.speed && gap() < STEALTH.near)) break;
    corner++;
    const from = bug.position.clone(), to = hole();
    sound.play('p-leaves', { volume: 0.35, rate: 1.9 });
    bug.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);
    sister.look(to);
    ui.verdict('Trop vite', 'bad');
    await stage.over(620, k => Vector3.LerpToRef(from, to, k, bug.position));
  }
  const den = bug.position.clone(), up = await crouch(stage, den.add(new Vector3(0, 0.15, 0)));
  overShoulder(stage, den, 700, { far: 2.7, up: 2.2, lift: 0.6 });
  props.show('trap', den);
  sound.play('p-tap', { volume: 0.7 });
  brother.look(null);
  sister.feel('calm', 400);
  await stage.wait(300);
  sister.give(null);
  await stage.talk(MORNING.trapped, { gaze: false });
  const [from, under] = [den.add(new Vector3(0.62, 0, 0)), den];
  props.show('sheet', from);
  const sheet = props.at('sheet');
  sound.play('p-cloth3', { volume: 0.4 });
  await stage.hold('Glisser la feuille dessous', 1500, k => Vector3.LerpToRef(from, under, k, sheet.position));
  props.show('spider', null);
  // Il emporte le tout, à deux mains.
  const tray = stage.bear(true);
  props.hand('sheet', tray);
  props.hand('trap', tray);
  await up();
}

/** Il la porte dehors, et la laisse partir. Lisa suit, trois pas derrière. */
async function release(stage: Stage): Promise<void> {
  const { cast: { brother, sister, mother }, ui, sound, props } = stage;
  sister.root.position.copyFrom(at(-1.55, 0.35));
  sister.play('Idle', { loop: true, fadeMs: 200 });
  mother.look(null);
  sister.look(null);
  const follow = stage.tail('sister', 2.3);
  stage.free('open', { ms: 900, pace: 0.86, north: -13.5 });
  ui.goal('Porte-la dehors, dans l’herbe');
  sound.loop('p-birds', 0.8, 2500);
  sound.loop('p-hearth', 0.12, 2500);
  const meadow = at(...MEADOW), chat = stage.talk(MORNING.outside, { gaze: false });
  await Promise.all([stage.arrive(meadow, 1.7, 'La laisser partir'), chat]);
  const down = brother.root.position.add(new Vector3(Math.sin(brother.root.rotation.y), 0, Math.cos(brother.root.rotation.y)).scale(0.75));
  down.y = at(down.x, down.z).y;
  stage.bear(false);
  const up = await crouch(stage, down, null);
  props.show('sheet', null);
  props.show('trap', down.add(new Vector3(0.4, 0, 0.1)), { tilt: 0 });
  props.show('spider', down);
  const bug = props.at('spider'), away = at(down.x - 1.7, down.z - 1.6);
  bug.rotation.y = Math.atan2(away.x - down.x, away.z - down.z);
  sound.play('p-leaves', { volume: 0.5, rate: 1.6 });
  void stage.over(2600, k => Vector3.LerpToRef(down, away, k, bug.position)).then(() => props.show('spider', null), () => {});
  await stage.wait(500);
  await up();
  props.show('trap', null);
  follow();
  // Elle prend sa main, la retourne, la regarde.
  const { position, rotation } = brother.root, side = new Vector3(position.x + Math.cos(rotation.y) * 0.95, 0, position.z - Math.sin(rotation.y) * 0.95);
  side.y = at(side.x, side.z).y;
  await stage.walk('sister', side, { speed: 1.1 });
  void stage.turn('brother', sister.root.position, 500);
  await stage.turn('sister', brother.root.position, 420);
  face(stage, 'brother', 'sister');
  overShoulder(stage, sister.root.position, 1300, { far: 2.7, lift: 1.25 });
  const joined = Vector3.Center(spot(brother.chest), spot(sister.chest)).addInPlaceFromFloats(0, -0.22, 0);
  stage.reach('brother', 'right', joined, 700);
  stage.reach('sister', 'left', joined.add(new Vector3(0, -0.07, 0)), 700);
  stage.reach('sister', 'right', joined.add(new Vector3(0.05, 0.03, 0.03)), 900);
  await stage.wait(700);
  await stage.talk(MORNING.hands, { gaze: false });
  brother.feel('smile', 500);
  await stage.wait(900);
  stage.reach('brother', 'right', null, 500);
  for (const hand of ['left', 'right'] as const) stage.reach('sister', hand, null, 500);
}

/** Le coffre du père. Une serrure, et pas de clé. */
async function chest(stage: Stage): Promise<void> {
  const { cast: { brother, sister }, ui, sound, props, lens } = stage, mark = stage.mark('chest');
  stage.place('mother', spotAt(1.75, -2.55, NORTH), 'Idle');
  brother.look(null);
  sister.look(null);
  void stage.lead('sister', [at(-4.6, -11.2), at(-5.2, -12.4)], { speed: 2.4, gap: 60 }).catch(() => {});
  stage.free('open', { ms: 900, north: -14 });
  await stage.talk(MORNING.chest, { gaze: false });
  ui.goal('Nettoie le coffre, au fond de la maison');
  void stage.wait(1500).then(() => stage.lead('mother', [at(1.55, -1.75), at(2.2, 0.6), at(2.75, 0.75)], { speed: 1.6, gap: 60 })).then(() => stage.turn('mother', EAST, 500)).catch(() => {});
  await stage.arrive(mark.position, 1.35, 'Nettoyer le coffre');
  stage.take();
  sound.loop('p-hearth', 0.3, 1500);
  await stage.walk('brother', mark.position.add(new Vector3(0, 0, 0.12)), { speed: 0.7, facing: mark.facing });
  overShoulder(stage, new Vector3(CHEST.x, 0, CHEST.z), 900, { far: 2.5, up: 2.5, lift: 0.75 });
  stage.slump('brother', 0.34, 700);
  const cloth = new Vector3(), palm = new Vector3();
  /** Le chiffon va et vient, sous sa main. */
  const rub = (center: Vector3, wide: number, high: number) => (_: number, held: boolean) => {
    if (held) swing += 0.075;
    cloth.set(center.x + Math.sin(swing) * wide, center.y + Math.sin(swing * 2) * high, center.z);
    props.show('rag', cloth, { turn: swing * 0.3, tilt: high > 0 ? -Math.PI / 2 : 0 });
    stage.reach('brother', 'right', palm.copyFrom(cloth).addInPlaceFromFloats(0, 0.07, high > 0 ? -0.08 : 0), 120);
    if (held && Math.cos(swing) * was < 0) sound.play('p-cloth1', { volume: 0.35, rate: 0.85 });
    was = Math.cos(swing);
  };
  let swing = 0, was = 1;
  await stage.hold('Frotter le bois', 2600, rub(new Vector3(CHEST.x, CHEST.top + 0.03, CHEST.z - 0.08), 0.5, 0));
  await stage.talk(MORNING.father, { gaze: false });
  await stage.hold('Frotter les ferrures', 2200, rub(new Vector3(CHEST.x, 0.56, CHEST.z - CHEST.halfZ - 0.06), 0.16, 0.05));
  await stage.talk(MORNING.dust, { gaze: false });
  await stage.wait(900);
  lens.stay();
}
