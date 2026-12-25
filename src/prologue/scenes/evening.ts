import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { EVENING, MEAL, MEAL_ORDER } from '../script';
import { frameOf, portrait, spot } from '../shots';
import { BED } from '../house/layout';
import { ahead, type Stage } from '../stage';

/** Décalage du visage vers la gauche pendant qu'on choisit, en unités. */
const SPLIT = -0.26;

/** À table : on répond à sa question. */
export async function evening(stage: Stage): Promise<void> {
  const { cast: { brother, sister, mother }, ui, sound, lens, house } = stage;
  stage.set({ mood: 'evening', people: ['brother', 'sister', 'mother'] });
  stage.place('brother', 'tableBrother', 'Sit_Chair_Idle', { seated: true });
  stage.place('sister', 'tableSister', 'Sit_Chair_Idle', { seated: true });
  stage.place('mother', 'window', 'Idle');
  sister.look(spot(mother.eyes));
  sound.loop('p-hearth', 0.6, 1500);
  sound.loop('p-crickets', 0.35, 1500);
  sound.loop('p-evening', 0.5, 2600);
  sound.loop('p-table', 0.8, 1500);
  ui.setCinema(true);
  // Par-dessus l'épaule de la petite, vers la fenêtre.
  const window = spot(mother.eyes);
  const child = spot(sister.eyes);
  const back = child.subtract(window);
  back.y = 0;
  back.normalize();
  lens.cut({ eye: child.add(back.scale(1.5)).addInPlaceFromFloats(-back.z * 0.7, 0.55, back.x * 0.7), at: Vector3.Lerp(window, child, 0.1), fov: 0.72 }, 0.05);
  ui.curtain(0, 1100);
  await stage.wait(1300);

  // Elle ferme les volets.
  mother.play('Interact', { fadeMs: 260 });
  sound.play('p-shutter');
  await stage.over(760, k => house.setShutters(k * k));
  sound.loop('p-crickets', 0.12, 400);
  await stage.wait(700);

  // Et elle allume une bougie.
  const seat = stage.mark('tableMother');
  await stage.walk('mother', ahead(seat, -0.55), { facing: seat.facing });
  mother.play('Use_Item', { fadeMs: 240 });
  lens.cut(portrait(mother, { yaw: -0.5, far: 2.3, fov: 0.6, low: -0.02 }), 0.04);
  await stage.wait(520);
  sound.play('p-light');
  await stage.over(900, k => house.setCandle(k));
  await stage.wait(900);

  // Coupe sur la petite : pendant ce temps, leur mère s'est assise.
  sound.play('p-chair');
  stage.rustle(0.5);
  stage.place('mother', 'tableMother', 'Sit_Chair_Idle', { seated: true });
  mother.look(spot(sister.eyes));
  brother.look(spot(sister.eyes));
  sister.look(spot(mother.eyes));
  lens.cut(portrait(sister, { yaw: 0.35, far: 1.55 }), 0.03);
  await stage.wait(350);
  await stage.say(EVENING.why);
  lens.cut(portrait(mother, { yaw: -0.35, far: 1.6 }), 0.02);
  mother.feel('fear', 700);
  sound.loop('p-table', 0, 300);
  await stage.wait(1100);
  sound.loop('p-table', 0.7, 1500);
  mother.feel('calm', 500);
  await stage.say(EVENING.eat);
  // Elle se tourne vers son frère, l'air de rien.
  sister.feel('smile', 420);
  sister.look(spot(brother.eyes));
  mother.look(spot(brother.eyes));
  // Pas par-dessus l'épaule : la bougie serait devant son visage.
  lens.cut(portrait(sister, { yaw: 0.4, far: 1.6, fov: 0.56 }), 0.03);
  await stage.say(EVENING.question);
  // Elle passe à gauche de l'image : les réponses ne cachent pas son regard.
  sound.loop('p-table', 0, 600);
  lens.glide(portrait(sister, { yaw: 0.36, far: 1.45, fov: 0.54, side: SPLIT }), 1500, 0.015);
  const answer = await stage.ask(MEAL_ORDER.map(id => ({ id, label: MEAL[id].label })), 'list', 'Ta réponse');
  stage.answers.meal = answer;

  const { reply } = MEAL[answer];
  const speaker = reply.who === 'mother' ? mother : sister;
  if (reply.who === 'mother') {
    mother.feel('smile', 300);
    sister.feel('smile', 200);
    lens.cut(portrait(mother, { yaw: -0.3, far: 1.55 }), 0.03);
  } else lens.cut(portrait(speaker, { yaw: 0.25, far: 1.35, fov: 0.55 }), 0.03);
  if (answer === 'mother') sister.feel('anger', 180);
  if (answer === 'both') sister.feel('smile', 200);
  if (answer === 'unsure') sister.feel('calm', 300);
  await stage.wait(320);
  await stage.say(reply);
  if (answer === 'unsure') sister.feel('smile', 400);
  brother.feel('smile', 500);
  lens.cut(portrait(brother, { yaw: -0.4, far: 1.6 }), 0.03);
  await stage.wait(1500);

  // Plus tard : elle dort sur la table.
  ui.curtain(1, 900);
  sound.loop('p-table', 0, 900);
  await stage.wait(1100);
  sister.feel('calm', 0);
  sister.sleep(true);
  sister.look(null);
  // Le front sur ses bras croisés, au bord de la table.
  stage.slump('sister', 1, 0);
  const seat2 = stage.mark('tableSister');
  for (const [side, left] of [['left', -0.1], ['right', 0.12]] as const) {
    const hand = ahead(seat2, 0.62, left);
    hand.y = 1.17;
    stage.reach('sister', side, hand, 0);
  }
  brother.feel('calm', 0);
  brother.look(spot(sister.eyes));
  mother.look(spot(sister.eyes));
  house.setCandle(0.6);
  sound.loop('p-crickets', 0.2, 900);
  lens.cut(portrait(sister, { yaw: 0.6, far: 1.6, fov: 0.62, low: 0.1 }), 0.05);
  ui.curtain(0, 900);
  await stage.wait(2600);
  ui.curtain(1, 700);
  await stage.wait(900);

  // Il l'a portée au lit.
  const bed = stage.mark('bed');
  stage.slump('sister', 0, 0);
  for (const side of ['left', 'right'] as const) stage.reach('sister', side, null, 0);
  layDown(stage);
  const beside = bed.position;
  stage.place('brother', bed, 'Idle');
  const door = Vector3.Lerp(stage.mark('tableMother').position, beside, 0.42);
  stage.place('mother', { position: door, facing: Math.atan2(beside.x - door.x, beside.z - door.z) }, 'Idle');
  brother.look(spot(sister.head));
  mother.look(spot(brother.eyes));
  mother.feel('grief', 0);
  // Du pied du lit : elle dort sous la couverture, et il est debout à côté d'elle.
  lens.cut(frameOf([-2.75, 2.1, -0.35], [-3.6, 1.2, 2.4], 0.74), 0.05);
  ui.curtain(0, 1000);
  await stage.wait(900);
  sound.play('p-sigh', { volume: 0.7 });
  await stage.wait(1700);
  const [promise, always] = EVENING.promise;
  lens.cut(portrait(mother, { yaw: -0.3, far: 1.6 }), 0.03);
  await stage.wait(300);
  await stage.say(promise);
  brother.look(spot(sister.head));
  lens.cut(portrait(brother, { yaw: 0.35, far: 1.5, fov: 0.54 }), 0.04);
  await stage.wait(700);
  await stage.say(always);
  await stage.wait(700);
  sound.loop('p-evening', 0, 1600);
  ui.curtain(1, 1500);
  await stage.wait(1800);
}

/** La petite dort dans son lit, la tête sur l'oreiller, au sud. */
export function layDown(stage: Stage): void {
  stage.place('sister', { position: new Vector3(BED.x, BED.top - 0.2, BED.z + 0.35), facing: Math.PI }, 'Lie_Idle');
  // Inclinée : ses jambes passent sous la couverture, sa tête reste sur l'oreiller.
  stage.cast.sister.root.rotation.x = 0.46;
  stage.cast.sister.sleep(true);
}
