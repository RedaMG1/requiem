import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { BED, HEARTH, TABLE, WINDOW } from '../house/layout';
import { NOTES, SUPPER } from '../script';
import { frameOf, spot } from '../shots';
import { ahead, type Stage } from '../stage';
import type { PropId } from '../props';
import type { HumanId } from '../types';
import { at, BED_NARROW, BED_VIEW, EAST, face, layDown, NORTH, overShoulder, spotAt, SUPPER_VIEW, WEST } from './common';

/** Les bols, dans l'ordre où elle les pose. Le quatrième est pour celui qui est parti. */
const BOWLS: readonly { id: PropId; x: number; z: number }[] = [{ id: 'bowl', x: -0.72, z: -0.62 }, { id: 'bowl2', x: 0.72, z: -0.68 }, { id: 'bowl3', x: 0.05, z: -1.0 }, { id: 'bowl4', x: 0.12, z: -0.2 }];
const PILE = new Vector3(0.62, TABLE.top, -0.22);
/** Le bord de la fenêtre, et la mèche de la bougie qu'elle y laisse. */
const SILL = new Vector3(WINDOW.x + 0.3, WINDOW.bottom + 0.03, -3.55), WICK = SILL.add(new Vector3(0, 0.25, 0));
/** Sa main, dans celle de Lisa, au bord du lit. */
const CLASP = new Vector3(BED.x + 0.5, BED.top + 0.3, BED.z + 0.05);
/** Par-dessus son épaule, la fenêtre, la cour et le portail. */
const LOOKOUT = frameOf([-1.8, 2.12, -0.85], [-0.75, 1.62, -5], 0.8);
/** Il essaie de retirer sa main tant de fois, ou renonce après ce temps. */
const TUGS = 2, GIVE_UP = 9000;

/** Le dîner, la porte restée ouverte, et le coucher. */
export async function supper(stage: Stage): Promise<void> {
  const { cast: { brother, sister, mother }, ui, sound, lens, props } = stage;
  stage.set({ mood: 'evening', candle: 1, people: ['brother', 'sister', 'mother'] });
  stage.place('brother', 'tableBrother', 'Sit_Chair_Idle', { seated: true });
  stage.place('sister', 'tableSister', 'Sit_Chair_Idle', { seated: true });
  stage.place('mother', spotAt(0.32, 0.34, NORTH), 'Idle');
  props.show('wrap', null);
  BOWLS.forEach(({ id }, i) => props.show(id, PILE.add(new Vector3(0, 0.055 * (3 - i), 0))));
  props.show('candlestick', SILL);
  sound.loop('p-hearth', 0.8, 1500);
  sound.loop('p-crickets', 0.3, 1500);
  sound.loop('p-evening', 0.4, 2600);
  brother.look(spot(mother.eyes));
  sister.look(spot(mother.eyes));
  lens.cut(SUPPER_VIEW, 0.02);
  ui.curtain(0, 1300);
  ui.place('Le dîner');
  await stage.wait(900);

  // Un, deux, trois, quatre.
  for (const { id, x, z } of BOWLS) {
    await carry(stage, 'mother', id, new Vector3(x, TABLE.top, z), 640);
    await stage.wait(170);
  }
  // Elle s'arrête. Elle le reprend, et va le ranger.
  await stage.wait(1500);
  mother.feel('grief', 500);
  sister.look(spot(brother.eyes));
  stage.reach('mother', 'right', props.at('bowl4'), 420);
  await stage.wait(620);
  props.hand('bowl4', mother.rightHand, new Vector3(0, -0.02, -0.14));
  stage.reach('mother', 'right', null, 500);
  stage.slump('mother', 0, 600);
  brother.look(props.at('bowl4').getAbsolutePosition());
  const shelf = at(HEARTH.x - 1.05, 0.55);
  await stage.walk('mother', shelf, { speed: 0.85, facing: EAST });
  await stage.wait(500);
  props.show('bowl4', null);
  sound.play('p-tap', { volume: 0.4 });
  mother.feel('calm', 600);
  await stage.wait(700);
  sister.look(props.at('bowl2').getAbsolutePosition());
  brother.look(props.at('bowl').getAbsolutePosition());
  const seat = stage.mark('tableMother');
  await stage.walk('mother', at(2.35, -1.9), { speed: 1.15 });
  await stage.walk('mother', ahead(seat, -0.55), { speed: 1.1, facing: seat.facing });
  sound.play('p-chair', { volume: 0.7 });
  await stage.sit('mother', 'tableMother');

  const [where, someone] = SUPPER.bread;
  brother.look(props.at('bowl').getAbsolutePosition());
  sister.look(spot(brother.eyes));
  mother.look(spot(brother.eyes));
  await stage.talk([where, someone], { gaze: false });
  brother.look(spot(mother.eyes));
  await stage.wait(1700);
  // Elle ne demande rien. Elle verse un peu de son bol dans le sien.
  const own = BOWLS[2]!, his = BOWLS[0]!, bowl = props.at('bowl3'), home = new Vector3(own.x, TABLE.top, own.z), over = new Vector3(his.x + 0.2, TABLE.top + 0.24, his.z - 0.1);
  stage.slump('mother', 0.3, 700);
  await carry(stage, 'mother', 'bowl3', over, 900, false);
  await stage.over(500, k => { bowl.rotation.z = 0.75 * k; });
  await stage.wait(650);
  await stage.over(380, k => { bowl.rotation.z = 0.75 * (1 - k); });
  await carry(stage, 'mother', 'bowl3', home, 800);
  brother.look(props.at('bowl').getAbsolutePosition());
  await stage.wait(500);
  sister.look(props.at('bowl2').getAbsolutePosition());
  await stage.wait(900);
  await stage.talk(SUPPER.bowl);
  // Il ne répond pas assez vite.
  brother.look(props.at('bowl2').getAbsolutePosition());
  await stage.wait(700);
  await stage.talk(SUPPER.laugh);
  brother.feel('smile', 160);
  const his2 = laugh(stage, 'brother', 3600, 0.2);
  mother.look(props.at('bowl3').getAbsolutePosition());
  await stage.wait(1100);
  // Elle essaie de rester sérieuse, puis elle craque.
  mother.feel('smile', 200);
  const hers = laugh(stage, 'mother', 2500, 0.15);
  await stage.wait(850);
  sister.feel('smile', 200);
  mother.look(spot(sister.eyes));
  await Promise.all([his2, hers, laugh(stage, 'sister', 2700, 0.24)]);
  await stage.wait(700);
  await stage.talk(SUPPER.question);
  await stage.wait(1900);
  ui.curtain(1, 1100);
  await stage.wait(1300);

  await afterwards(stage);
  await bedtime(stage);
}

/** Pose un objet ailleurs sur la table, sans le lâcher du regard. */
async function carry(stage: Stage, who: HumanId, id: PropId, to: Vector3, ms: number, release = true): Promise<void> {
  const { props, sound } = stage, thing = props.at(id), from = thing.position.clone();
  stage.reach(who, 'right', thing, 200);
  if (who === 'mother') stage.slump('mother', Math.min(0.45, Vector3.Distance(from, to) * 0.3), ms * 0.6);
  await stage.wait(150);
  await stage.over(ms, k => {
    const t = k * k * (3 - 2 * k);
    Vector3.LerpToRef(from, to, t, thing.position);
    thing.position.y += 0.16 * Math.sin(Math.PI * t);
  });
  if (!release) return;
  sound.play('p-tap', { volume: 0.4, rate: 0.9 });
  stage.reach(who, 'right', null, 380);
}

/** Ses épaules sautent. Le rire s'éteint doucement. */
async function laugh(stage: Stage, who: HumanId, ms: number, strong: number): Promise<void> {
  const start = stage.flow.now;
  await stage.over(ms, k => {
    const t = (stage.flow.now - start) / 1000;
    stage.slump(who, strong * (1 - k * k) * (0.75 + 0.45 * Math.sin(t * 25)), 0);
  });
  stage.slump(who, 0, 300);
}

/** Par la fenêtre, l'inconnu s'enfuit. La porte est restée ouverte. */
async function afterwards(stage: Stage): Promise<void> {
  const { cast: { brother, sister, mother, stranger }, ui, sound, lens, props, house } = stage;
  // Lisa est allée se coucher. Leur mère range près de l'âtre.
  layDown(stage, false);
  stage.place('mother', stage.mark('hearth'), 'Idle');
  stage.place('brother', spotAt(1.55, 0.55, WEST), 'Idle');
  for (const human of [brother, sister, mother]) human.feel('calm', 0);
  const tray = stage.bear(true);
  BOWLS.slice(0, 3).forEach(({ id }, i) => props.hand(id, tray, new Vector3(0, 0.055 * i, 0)));
  house.setDoor(0.55);
  stage.free('house', { ms: 0, shut: true });
  ui.curtain(0, 1100);
  ui.goal('Pose les bols près de la fenêtre');
  const window = stage.mark('window');
  await stage.arrive(window.position, 1.25, 'Poser les bols');
  stage.take();
  // Il se tient à gauche de la fenêtre : on voit la cour par-dessus son épaule.
  if (!stage.narrow) lens.glide(LOOKOUT, 1300);
  await stage.walk('brother', at(-2.0, -2.72), { speed: 0.7, facing: NORTH - 0.35 });
  stage.slump('brother', 0.2, 500);
  const pile = new Vector3(WINDOW.x - 0.32, SILL.y, -3.52);
  const from = tray.getAbsolutePosition().clone();
  BOWLS.slice(0, 3).forEach(({ id }) => props.show(id, from));
  await stage.over(520, k => BOWLS.slice(0, 3).forEach(({ id }, i) => { Vector3.LerpToRef(from, pile, k, props.at(id).position); props.at(id).position.y += 0.055 * i; }));
  sound.play('p-tap', { volume: 0.5 });
  stage.bear(false);
  stage.slump('brother', 0, 600);

  // Dehors, sous la lune, quelqu'un traverse la cour en courant.
  stranger.setEnabled(true);
  stage.place('stranger', spotAt(0.6, -7.2, NORTH), 'Idle');
  stranger.feel('fear', 0);
  sound.play('p-earth1', { volume: 0.5 });
  void stage.walk('stranger', at(2.45, -18.2), { clip: 'Running_A', speed: 0.8 }).then(() => stage.walk('stranger', at(2.7, -30), { clip: 'Running_A', speed: 0.8 })).then(() => stranger.setEnabled(false), () => {});
  brother.feel('fear', 300);
  await stage.wait(2900);
  brother.feel('calm', 900);
  await stage.wait(700);
  sound.play('p-creak', { volume: 0.7, rate: 0.9 });
  sound.loop('p-wind', 0.35, 700);
  void stage.over(900, k => house.setDoor(0.55 - 0.12 * Math.sin(k * Math.PI)));
  brother.look(new Vector3(2.6, 1.6, -3.4));
  await stage.wait(900);
  brother.look(null);
  stage.free('house', { ms: 900, shut: true });
  ui.goal('Ferme la porte');
  const door = at(2.35, -2.35);
  await stage.arrive(door, 1.35, 'Fermer la porte');
  stage.take();
  await stage.walk('brother', at(2.2, -2.45), { speed: 0.7 });
  await stage.turn('brother', new Vector3(2.75, 0, -3.6), 300);
  overShoulder(stage, new Vector3(2.75, 0, -3.6), 900, { far: 2.8, lift: 1.5 });
  const leaf = new Vector3();
  const push = (open: number) => { house.setDoor(open); const a = 1.9 * open; leaf.set(3.45 - 1.2 * Math.cos(a), 1.5, -3.55 + 1.2 * Math.sin(a) + 0.1); };
  push(0.55);
  stage.reach('brother', 'right', leaf, 400);
  await stage.wait(420);
  sound.play('p-creak', { volume: 0.6 });
  await stage.over(1100, k => { push(0.55 * (1 - k * k * (3 - 2 * k))); stage.reach('brother', 'right', leaf, 1); });
  sound.play('p-step', { volume: 0.9, rate: 0.8 });
  sound.loop('p-wind', 0, 500);
  // Le loquet.
  await stage.wait(260);
  sound.play('p-tap', { volume: 0.8, rate: 0.7 });
  stage.reach('brother', 'right', null, 600);
  await stage.wait(500);
  mother.look(spot(brother.eyes));
  void stage.turn('mother', brother.root.position, 700);
  await stage.turn('brother', mother.root.position, 700);
  brother.look(spot(mother.eyes));
  overShoulder(stage, mother.root.position, 1200);
  await stage.talk(SUPPER.wind, { gaze: false });
  await stage.wait(900);

  // Elle pose sa bougie au bord de la fenêtre, comme tous les soirs.
  mother.look(null);
  brother.look(null);
  stage.free('house', { ms: 900, shut: true });
  await stage.lead('mother', [at(1.9, 0.75), at(-1.75, 0.75), at(-2.05, -1.6), at(-0.95, -2.72)], { speed: 1.9, gap: 60 });
  await stage.turn('mother', NORTH, 400);
  stage.reach('mother', 'right', WICK, 500);
  await stage.wait(600);
  sound.play('p-light');
  house.setWick(WICK);
  await stage.over(500, k => house.setCandle(0.4 + 0.6 * k));
  stage.reach('mother', 'right', null, 600);
  await stage.wait(500);
  stage.take();
  await stage.turn('brother', mother.root.position, 500);
  overShoulder(stage, mother.root.position, 1300);
  await stage.talk(SUPPER.candle, { gaze: false });
  await stage.wait(1500);
}

/** Il lui donne sa main. S'il essaie de la reprendre, elle la serre plus fort. */
async function bedtime(stage: Stage): Promise<void> {
  const { cast: { brother, sister, mother }, ui, sound, lens, props, flow, house } = stage;
  stage.free('house', { ms: 1000, shut: true });
  ui.goal('Va dire bonne nuit à Lisa');
  void stage.lead('mother', [at(-2.05, -1.6), at(-1.75, 0.9), at(1.4, 1.3), at(2.65, 1.9)], { speed: 1.5, gap: 60 }).then(() => stage.turn('mother', 0, 300)).catch(() => {});
  props.show('horse', new Vector3(BED.x - 0.38, BED.top + 0.12, BED.z + 0.2), { turn: 0.4 });
  const beside = at(BED.x + 1.12, BED.z + 0.1);
  await stage.arrive(beside, 1.2, 'T’asseoir près d’elle');
  stage.take();
  lens.glide(stage.narrow ? BED_NARROW : BED_VIEW, 1500);
  await stage.walk('brother', beside, { speed: 0.6, facing: WEST });
  await stage.kneel('brother', 1, 800);
  face(stage, 'brother', 'sister');
  // La coupure de tout à l'heure : elle la trouve quand même.
  await stage.wait(500);
  const palm = CLASP.add(new Vector3(0.1, 0.06, 0));
  stage.reach('brother', 'right', palm, 800);
  stage.reach('sister', 'right', CLASP, 1000);
  await stage.wait(900);
  await stage.talk(SUPPER.cut, { gaze: false });
  await stage.wait(700);
  stage.reach('sister', 'left', props.at('horse'), 900);
  sound.play('p-cloth1', { volume: 0.4 });
  await stage.talk(SUPPER.stay, { gaze: false });
  await stage.wait(900);
  sister.sleep(true);
  sister.look(null);
  sound.loop('p-crickets', 0.12, 2000);
  sound.play('p-sigh', { volume: 0.5 });
  await stage.wait(1700);
  // Leur mère va se coucher.
  mother.setEnabled(false);

  const free = new Vector3(0.24, 0.1, 0.02), pulled = new Vector3(), start = flow.now;
  for (let tug = 0; tug < TUGS; tug++) {
    const before = stage.presses;
    ui.prompt('act', 'Retirer ta main');
    await flow.until(() => stage.presses > before || flow.now - start > GIVE_UP);
    ui.prompt(null);
    if (stage.presses === before) break;
    // Elle la serre plus fort.
    await stage.over(620, k => {
      const out = Math.sin(Math.min(1, k * 1.25) * Math.PI) * 0.75;
      stage.reach('brother', 'right', pulled.copyFrom(palm).addInPlace(free.scale(out)), 1);
      stage.reach('sister', 'right', pulled.subtract(new Vector3(0.1, 0.06, 0)), 1);
    });
    stage.rustle(0.5);
    await stage.wait(700);
  }
  brother.feel('smile', 700);
  stage.slump('brother', 0.55, 2600);
  brother.look(null);
  brother.sleep(true);
  // Au bord de la fenêtre, la bougie est restée allumée.
  const draught = flow.now;
  let burning = true;
  void flow.until(() => { house.setCandle(0.86 + 0.14 * Math.sin((flow.now - draught) * 0.006) * Math.sin((flow.now - draught) * 0.0023)); return !burning; }).catch(() => {});
  if (!stage.narrow) lens.glide(frameOf([-2.6, 2.05, 2.6], [-1.1, 1.45, -3.4], 0.74), 4200);
  await stage.wait(4300);
  sound.loop('p-evening', 0, 2200);
  sound.loop('p-hearth', 0, 2200);
  ui.curtain(1, 1900);
  await stage.wait(2500);
  burning = false;
  await knock(stage);
}

/** Dans le noir. Trois petits coups, des pieds nus, un loquet. On comprendra bien plus tard. */
async function knock(stage: Stage): Promise<void> {
  const { ui, sound } = stage;
  sound.loop('p-crickets', 0.06, 600);
  await stage.wait(700);
  ui.note(NOTES.knock);
  for (let i = 0; i < 3; i++) {
    sound.play('p-stick2', { volume: 0.32, rate: 0.62 });
    await stage.wait(430);
  }
  await stage.wait(1700);
  for (let i = 0; i < 6; i++) {
    sound.play(i % 2 ? 'p-stone1' : 'p-stone3', { volume: 0.16, rate: 1.45, pan: -0.5 + i * 0.18 });
    await stage.wait(330);
  }
  ui.note(null);
  await stage.wait(500);
  sound.play('p-tap', { volume: 0.5, rate: 0.7, pan: 0.5 });
  await stage.wait(300);
  sound.play('p-creak', { volume: 0.3, rate: 0.85, pan: 0.5 });
  sound.loop('p-crickets', 0, 900);
  await stage.wait(1700);
}
