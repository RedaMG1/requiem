import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { BED } from '../house/layout';
import { EVENING, MEAL, MEAL_ORDER } from '../script';
import { frameOf, spot } from '../shots';
import { ahead, type Stage } from '../stage';

/** Assis, vu de derrière son épaule : la petite en face, leur mère à gauche, la bougie entre eux. */
const TABLE_VIEW = frameOf([-3.35, 2.2, 0.72], [0.55, 1.42, -0.95], 0.8);
/** Pendant qu'il choisit, elle passe à gauche de l'image : les réponses ne cachent pas son regard. */
const ASK_VIEW = frameOf([-2.95, 2.12, 0.62], [0.9, 1.42, -0.3], 0.72);
/** Au bord du lit : lui de dos, la petite qui dort, leur mère au pied. */
const BED_VIEW = frameOf([-0.75, 2.35, 2.75], [-3.75, 1.25, 1.0], 0.82);

/** La maison, le soir. On y marche, on s'assied, on répond à sa question, et on la porte au lit. */
export async function evening(stage: Stage): Promise<void> {
  const { cast: { brother, sister, mother }, ui, sound, lens, house } = stage;
  stage.set({ mood: 'evening', people: ['brother', 'sister', 'mother'] });
  stage.place('brother', { position: new Vector3(2.75, 0, -2.85), facing: -0.95 }, 'Idle');
  stage.place('sister', 'tableSister', 'Sit_Chair_Idle', { seated: true });
  stage.place('mother', 'window', 'Idle');
  // Il a soufflé sa lanterne en entrant, et l'a laissée près de la porte.
  stage.lantern(new Vector3(1.75, 0, -3.2), false);
  sister.look(spot(mother.eyes));
  sound.loop('p-hearth', 1, 1500);
  sound.loop('p-crickets', 0.35, 1500);
  sound.loop('p-evening', 0.66, 2600);
  sound.loop('p-table', 0.8, 1500);
  stage.free('house', { ms: 0 });
  ui.curtain(0, 1300);
  ui.place('La maison');
  ui.goal('Va t’asseoir à table');

  // Leur mère ferme les volets, allume la bougie et s'assied, pendant qu'il traverse la pièce.
  const settled = settleDown(stage);
  const chair = stage.mark('tableBrother');
  await stage.arrive(ahead(chair, -0.75), 1.25, 'T’asseoir');
  stage.take();
  sound.play('p-chair');
  lens.glide(TABLE_VIEW, 1500);
  await stage.sit('brother', 'tableBrother');
  brother.look(spot(sister.eyes));
  sister.look(spot(mother.eyes));
  await settled;
  await stage.wait(400);

  await stage.say(EVENING.why);
  mother.feel('fear', 700);
  sound.loop('p-table', 0, 300);
  await stage.wait(1100);
  sound.loop('p-table', 0.7, 1500);
  mother.feel('calm', 500);
  brother.look(spot(mother.eyes));
  await stage.say(EVENING.eat);
  // Elle se tourne vers son frère, l'air de rien.
  sister.feel('smile', 420);
  sister.look(spot(brother.eyes));
  brother.look(spot(sister.eyes));
  mother.look(spot(brother.eyes));
  await stage.say(EVENING.question);
  sound.loop('p-table', 0, 600);
  lens.glide(ASK_VIEW, 1500);
  const answer = await stage.ask(MEAL_ORDER.map(id => ({ id, label: MEAL[id].label })), 'list', 'Ta réponse');
  stage.answers.meal = answer;

  const { reply } = MEAL[answer];
  lens.glide(TABLE_VIEW, 1300);
  if (reply.who === 'mother') {
    mother.feel('smile', 300);
    sister.feel('smile', 200);
    brother.look(spot(mother.eyes));
  }
  if (answer === 'mother') sister.feel('anger', 180);
  if (answer === 'both') sister.feel('smile', 200);
  if (answer === 'unsure') sister.feel('calm', 300);
  await stage.wait(320);
  await stage.say(reply);
  if (answer === 'unsure') sister.feel('smile', 400);
  brother.feel('smile', 500);
  await stage.wait(1200);

  // Plus tard : elle dort sur la table.
  ui.curtain(1, 900);
  sound.loop('p-table', 0, 900);
  await stage.wait(1100);
  sister.feel('calm', 0);
  sister.sleep(true);
  sister.look(null);
  // Le front sur ses bras croisés, au bord de la table.
  stage.slump('sister', 1, 0);
  const seat = stage.mark('tableSister');
  for (const [side, left] of [['left', -0.1], ['right', 0.12]] as const) {
    const hand = ahead(seat, 0.62, left);
    hand.y = 1.17;
    stage.reach('sister', side, hand, 0);
  }
  brother.feel('calm', 0);
  brother.look(spot(sister.head));
  // Leur mère s'est levée. Elle regarde le feu.
  stage.place('mother', { position: new Vector3(2.75, 0, 1.55), facing: Math.PI / 2 + 0.5 }, 'Idle');
  house.setCandle(0.6);
  sound.loop('p-crickets', 0.2, 900);
  lens.cut(TABLE_VIEW, 0.03);
  ui.curtain(0, 900);
  await stage.wait(1700);

  // Il la porte au lit.
  await stage.rise(ahead(chair, -0.35, -0.95));
  brother.look(null);
  stage.free('house', { ms: 900 });
  ui.goal('Porte-la au lit');
  await stage.arrive(ahead(seat, -0.55, 0.3), 1.35, 'La porter');
  stage.take();
  lens.stay();
  await stage.turn('brother', sister.root.position, 260);
  await stage.lift();
  stage.free('house', { ms: 800, pace: 0.72 });
  ui.goal('Porte-la au lit');
  mother.look(null);
  // Leur mère les suit jusqu'au pied du lit.
  const beside = stage.mark('bed');
  void stage.lead('mother', [new Vector3(1.2, 0, 1.4), new Vector3(-1.4, 0, 0.75), new Vector3(-2.95, 0, 0.35)], { speed: 1.35, gap: 20 }).then(() => stage.turn('mother', beside.position, 400), () => {});
  await stage.arrive(beside.position, 1.3, 'La coucher');
  stage.take();
  lens.glide(BED_VIEW, 1500);
  await stage.walk('brother', beside.position, { speed: 0.7, facing: beside.facing });
  await stage.lay(pillow(), TILT);
  sound.play('p-sigh', { volume: 0.7 });
  brother.look(spot(sister.head));
  mother.feel('grief', 600);
  await stage.wait(1500);
  mother.look(spot(brother.eyes));
  const [promise, always] = EVENING.promise;
  brother.look(spot(mother.eyes));
  await stage.say(promise);
  brother.look(spot(sister.head));
  await stage.wait(700);
  await stage.say(always);
  await stage.wait(700);
  sound.loop('p-evening', 0, 1600);
  ui.curtain(1, 1500);
  await stage.wait(1800);
}

/** Elle ferme les volets, allume une bougie, et s'assied. */
async function settleDown(stage: Stage): Promise<void> {
  const { cast: { mother, brother }, sound, house } = stage;
  await stage.wait(1900);
  mother.play('Interact', { fadeMs: 260 });
  sound.play('p-shutter');
  await stage.over(760, k => house.setShutters(k * k));
  sound.loop('p-crickets', 0.12, 400);
  await stage.wait(700);
  const seat = stage.mark('tableMother');
  await stage.walk('mother', ahead(seat, -0.55), { facing: seat.facing });
  mother.play('Use_Item', { fadeMs: 240 });
  await stage.wait(520);
  sound.play('p-light');
  await stage.over(900, k => house.setCandle(k));
  await stage.wait(500);
  sound.play('p-chair', { volume: 0.7 });
  await stage.sit('mother', 'tableMother');
  mother.look(spot(brother.eyes));
}

const TILT = 0.46;
/** Sa place sous la couverture, la tête sur l'oreiller, au sud. */
const pillow = () => ({ position: new Vector3(BED.x, BED.top - 0.2, BED.z + 0.35), facing: Math.PI });
/** La petite dort dans son lit. */
export function layDown(stage: Stage): void {
  stage.place('sister', pillow(), 'Lie_Idle');
  // Inclinée : ses jambes passent sous la couverture, sa tête reste sur l'oreiller.
  stage.cast.sister.root.rotation.x = TILT;
  stage.cast.sister.sleep(true);
}
