import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { DefenseKind } from '../../core/types';
import { GATE, YARD } from '../house/layout';
import { STRANGER } from '../script';
import { spot } from '../shots';
import type { Stage } from '../stage';
import { at, face, NORTH, overShoulder, SOUTH, spotAt } from './common';
import { duelFrame, fall, rush, square, swing } from './fight';

/** On apprend un geste à la fois. `times` : combien de fois il faut le réussir. */
const LESSONS: readonly { key: DefenseKind; text: string; times: number }[] = [
  { key: 'parry', text: 'Parer, quand le cercle se referme', times: 2 },
  { key: 'dodge', text: 'Esquiver, quand il se jette sur toi', times: 1 },
];
/** Au-delà, on passe à la suite : on n'est jamais bloqué ici. */
const PATIENCE = 4;
/** Il attend ce temps-là qu'on frappe, puis renonce. */
const DOUBT = 5200;

/** Le soir, derrière la maison. Un inconnu a pris le pain. Arthas se met entre lui et Lisa. Le premier combat du jeu. */
export async function stranger(stage: Stage): Promise<void> {
  const { cast: { brother, sister, stranger: him }, ui, sound, lens, duel, flow, props } = stage;
  const guard = stage.mark('duelBrother'), post = stage.mark('duelStranger'), peg = stage.mark('peg');
  stage.set({ mood: 'dusk', people: ['brother', 'sister', 'stranger'] });
  stage.place('brother', spotAt(1.75, -6.6, NORTH + 0.1), 'Idle');
  stage.place('sister', spotAt(GATE.x - 0.3, YARD.north + 2.2, SOUTH - 0.1), 'Idle');
  // Il sort de la remise, un pain sous le bras, un couteau à la main. Lisa est entre lui et le portail.
  stage.place('stranger', spotAt(-3.4, -9.4, 2.4), 'Garde');
  him.give('broken');
  him.feel('fear', 0);
  loaf(stage);
  // L'épée pend à son clou, à côté de la porte.
  const nail = new Vector3(peg.position.x, 2.35, -4.42);
  props.show('blade', nail, { tilt: Math.PI, turn: 0.05 });
  sound.loop('p-crickets', 0.3, 1500);
  sound.loop('p-day', 0.35, 2400);
  stage.free('court', { ms: 0, yaw: 0 });
  await stage.wait(300);
  ui.curtain(0, 1500);
  ui.place('Le soir');
  ui.goal('Appelle Lisa pour le dîner');
  await Promise.race([stage.arrive(sister.root.position, 9.4), stage.wait(9000)]);

  // Un bruit, à gauche. Elle l'a vu avant lui.
  sound.loop('p-day', 0, 500);
  sound.loop('p-heart', 0.5, 900);
  sound.play('p-creak', { volume: 0.8 });
  sister.feel('fear', 200);
  sister.look(spot(him.eyes));
  him.look(spot(sister.eyes));
  ui.goal(null);
  const nearer = at(-0.6, -11.2);
  void stage.walk('stranger', nearer, { speed: 0.8, then: 'Garde' }).then(() => stage.turn('stranger', sister.root.position, 300)).catch(() => {});
  brother.look(spot(him.eyes));
  await stage.talk(STRANGER.call, { gaze: false });
  ui.goal('Prends ton épée, à côté de la porte');
  await stage.arrive(peg.position, 1.5, 'Prendre ton épée');
  stage.take();
  await stage.turn('brother', nail, 220);
  stage.reach('brother', 'right', nail, 260);
  await stage.wait(280);
  props.show('blade', null);
  brother.give('sword');
  sound.play('p-draw');
  stage.reach('brother', 'right', null, 360);
  brother.feel('anger', 400);
  stage.free('court', { ms: 500 });
  ui.goal('Mets-toi entre elle et lui');
  await stage.arrive(guard.position, 1.9);
  stage.take();
  void stage.walk('stranger', post.position, { speed: 1.1, then: 'Garde' }).then(() => stage.turn('stranger', guard.position, 200)).catch(() => {});
  brother.look(null);
  sound.play('p-cloth2');
  lens.glide(duelFrame(stage, guard.position, post.position), 1000);
  await stage.walk('brother', guard.position, { speed: 1.3, then: 'Garde' });
  await stage.turn('brother', post.position, 220);
  him.look(spot(brother.eyes));
  await stage.wait(520);

  // Le premier coup porte toujours : sa main saigne.
  him.root.position.copyFrom(post.position);
  const { his, other } = square(stage, guard.position, post.position);
  duel.start(other, his, { ...swing(820), sure: true });
  await flow.until(() => duel.idle);
  brother.feel('grief', 200);
  stage.rustle();
  await stage.wait(700);
  brother.feel('anger', 500);
  ui.pads(true);
  for (const { key, text, times } of LESSONS) {
    ui.prompt(key, text);
    let good = 0;
    for (let turn = 0; turn < PATIENCE && good < times; turn++) {
      const { results } = duel.start(other, his, key === 'parry' ? swing() : rush());
      await flow.until(() => duel.idle);
      if (results[0]?.outcome !== 'hit') good++;
      await stage.wait(300);
    }
  }
  // La dernière parade lui fait lâcher sa lame.
  ui.prompt('parry', 'Parer, pour le désarmer');
  let struck = false;
  for (let turn = 0; turn < PATIENCE && !struck; turn++) {
    duel.start(other, his, swing(1050), ({ outcome }) => {
      if (outcome === 'parried') struck = true;
    });
    await flow.until(() => duel.idle || struck);
    if (struck) await stage.wait(110);
  }
  await flow.until(() => duel.idle || struck);
  duel.stop();
  ui.prompt(null);
  ui.pads(false);
  him.root.rotation.x = 0;
  brother.play('Garde', { loop: true, fadeMs: 200 });
  await fall(stage, at(1.75, -11.1));
  props.show('loaf', at(0.45, -10.35, 0.04), { turn: 0.5 });
  him.feel('fear', 300);
  await stage.wait(500);

  // Son épée contre sa gorge.
  await threaten(stage, him.root.position);
  him.look(null);
  await stage.talk(STRANGER.kneel, { gaze: false });
  // Si l'on frappe, il lève l'épée. Elle ne descend pas.
  const before = stage.presses, asked = flow.now;
  ui.prompt('act', 'Frapper');
  await flow.until(() => stage.presses > before || flow.now - asked > DOUBT);
  ui.prompt(null);
  if (stage.presses > before) {
    sound.play('p-cloth3', { volume: 0.7 });
    await stage.over(420, k => brother.hold('Taille', 0.2 + 0.22 * k, 260));
    him.sleep(true);
    await stage.wait(1500);
    // Il serre le pain contre lui, les yeux fermés.
  } else him.sleep(true);
  const arm = spot(him.chest).addInPlaceFromFloats(0, -0.3, 0);
  loaf(stage);
  stage.reach('stranger', 'right', arm, 700);
  brother.look(props.at('loaf').getAbsolutePosition());
  await stage.wait(1100);
  brother.feel('calm', 900);
  await stage.talk(STRANGER.hungry, { gaze: false });
  him.sleep(false);
  him.look(spot(brother.eyes));
  sound.loop('p-heart', 0, 1500);
  await stage.wait(1300);
  // Il baisse son épée. Et il lui sourit.
  brother.play('Idle', { loop: true, fadeMs: 900 });
  await stage.talk(STRANGER.keep, { gaze: false });
  him.feel('grief', 700);
  await stage.wait(700);

  // Il regarde la maison, puis Lisa. Il s'en va.
  stage.slump('stranger', 0.1, 700);
  stage.reach('stranger', 'right', null, 700);
  await stage.kneel('stranger', 0, 800);
  await stage.turn('stranger', at(2.7, -4), 700);
  await stage.wait(700);
  him.look(spot(sister.eyes));
  await stage.turn('stranger', sister.root.position, 700);
  await stage.wait(600);
  him.look(null);
  sister.look(spot(him.eyes));
  props.show('knife', null);
  const gone = (async () => {
    await stage.walk('stranger', at(3.35, -13.4), { clip: 'Running_A', speed: 0.72 });
    await stage.walk('stranger', at(3.35, -18.2), { clip: 'Running_A', speed: 0.85 });
    await stage.walk('stranger', at(GATE.x + 0.2, -23.6), { clip: 'Running_A', speed: 0.95 });
    await stage.walk('stranger', at(1.2, -31), { clip: 'Running_A', speed: 0.95 });
    him.setEnabled(false);
    props.show('loaf', null);
  })();
  gone.catch(() => {});
  await stage.wait(900);
  overShoulder(stage, at(2.6, -18.6), 1500, { far: 3.6, side: -1 });
  void stage.turn('brother', at(2.6, -18.6), 900);
  await stage.wait(1500);
  const beside = brother.root.position.add(new Vector3(0.95, 0, -1.25));
  sister.look(null);
  await stage.walk('sister', at(beside.x, beside.z), { speed: 1.35 });
  void stage.turn('brother', sister.root.position, 500);
  await stage.turn('sister', brother.root.position, 350);
  face(stage, 'brother', 'sister');
  overShoulder(stage, sister.root.position, 1300, { far: 2.8, lift: 1.3 });
  sound.loop('p-day', 0.35, 2500);
  await stage.talk(STRANGER.after);
  brother.feel('smile', 600);
  await stage.wait(1200);
  sound.loop('p-day', 0, 1500);
  sound.loop('p-crickets', 0, 1500);
  ui.curtain(1, 1400);
  await stage.wait(1700);
}

/** Il avance, et pose sa lame contre la gorge de celui qui est à genoux. */
export async function threaten(stage: Stage, foe: Vector3): Promise<void> {
  const { brother } = stage.cast, { position } = brother.root, way = position.subtract(foe);
  way.y = 0;
  const near = foe.add(way.normalize().scale(2.4));
  await stage.walk('brother', at(near.x, near.z), { speed: 0.7, then: 'Garde' });
  await stage.turn('brother', foe, 200);
  overShoulder(stage, foe, 1200, { far: 3.3, up: 2.3, lift: 1.05, wide: 1.05 });
  await stage.over(520, k => brother.hold('Estocade', 0.6 + 0.38 * k, 220));
}

/** Le pain, sous son bras gauche. */
export function loaf(stage: Stage): void {
  const { cast: { stranger: him }, props } = stage;
  props.hand('loaf', him.chest, new Vector3(0.34, -0.12, 0.2), { tilt: 0.3, turn: 0.35 });
  stage.reach('stranger', 'left', props.at('loaf'), 200);
}
