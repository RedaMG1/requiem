import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { EARLY } from '../../data/mission';
import { FENCE, GATE, PORCH, WELL, YARD } from '../house/layout';
import { pathAt } from '../house/yard';
import { ASHES, NOTES } from '../script';
import { frameOf } from '../shots';
import type { Stage } from '../stage';
import { at, crouch, NORTH, overShoulder, road, SOUTH, spotAt } from './common';

/** La poutre, devant la porte, et l'épée dessous. */
const BEAM = { x: 3.7, z: -5.75 } as const;
/** Le temps que la poignée refroidisse dans sa main. */
const BURN = 3200;

/** Le fil de leur mère : noué au portail, à la clôture, au puits. Après, il traîne par terre. */
function threadPath(): Vector3[] {
  const tied = [at(GATE.x - GATE.half + 0.1, YARD.north - 0.32, 1.42), at(FENCE.x + 0.05, FENCE.south - 0.1, 1.15), at(FENCE.x + 0.05, FENCE.panel[1], 1.1), at(WELL.x, WELL.z + 1.05, 1.5), at(WELL.x, WELL.z - 1.05, 1.1)];
  const loose = Array.from({ length: 13 }, (_, i) => { const z = WELL.z - 3.2 - i * 2.9; return at(pathAt(z) + Math.sin(i * 1.7) * 0.75, z, 0.035); });
  return [...tied, ...loose, at(PORCH.x - 0.3, PORCH.z + 1.4, 0.2), at(PORCH.x - 0.25, PORCH.z - 0.4, 0.2)];
}

/** L'aube. Il retrouve son épée sous la maison, puis le fil de sa mère au portail. Il le suit. */
export async function ashes(stage: Stage): Promise<void> {
  const { cast: { brother }, ui, sound, props, house } = stage;
  stage.set({ mood: 'dawn', people: ['brother'] });
  house.setFire('ashes', 1);
  house.setFire('street', 0.7);
  stage.place('brother', spotAt(2.55, -18.4, SOUTH), 'Idle');
  brother.feel('grief', 0);
  const beam = props.at('beam'), under = at(BEAM.x + 0.1, BEAM.z - 0.2, 0.05);
  const low = at(BEAM.x, BEAM.z, 0.3), high = at(BEAM.x, BEAM.z, 1.15), aside = at(BEAM.x + 1.5, BEAM.z + 0.75, 0.32);
  props.show('blade', under, { tilt: Math.PI / 2, turn: Math.PI / 2 + 0.35 });
  props.show('beam', low, { turn: 0.22, roll: 0.05 });
  props.show('candlestick', at(1.7, -7.1, 0.05), { roll: Math.PI / 2 - 0.1, turn: 1.1 });
  props.lay(threadPath());
  sound.loop('p-wind', 0.35, 2000);
  sound.loop('p-hearth', 0.16, 2000);
  stage.free('ruins', { ms: 0, north: -19.6 });
  ui.curtain(0, 2200);
  ui.place('L’aube');
  await stage.wait(1500);
  ui.goal(EARLY.sword, true);
  sound.play('p-dawn', { volume: 0.7 });
  // Ce qui a mis le feu.
  stage.notice(props.at('candlestick').position, 2.3, NOTES.candlestick, 3400);
  const spot = at(BEAM.x - 0.1, BEAM.z - 1.3);
  await stage.arrive(spot, 1.6, 'Soulever la poutre');
  stage.take();
  ui.goal(EARLY.sword);
  await stage.walk('brother', spot, { speed: 0.8, facing: SOUTH });
  overShoulder(stage, low, 1000, { far: 2.9, up: 2.35, lift: 0.7, side: 1 });
  const grips = [0.62, -0.62].map(x => new Vector3(x, 0.02, -0.14)), holds = [new Vector3(), new Vector3()];
  /** Ses deux mains, là où est la poutre. */
  const grasp = () => (['left', 'right'] as const).forEach((side, i) => stage.reach('brother', side, holds[i]!.copyFrom(beam.position).addInPlace(grips[i]!), 1));
  for (const [i, side] of (['left', 'right'] as const).entries()) stage.reach('brother', side, low.add(grips[i]!), 500);
  await stage.kneel('brother', 0.75, 600);
  brother.feel('anger', 400);
  let groan = 0;
  await stage.hold('Soulever la poutre', 2100, (share, held) => {
    const k = share * share * (3 - 2 * share);
    Vector3.LerpToRef(low, high, k * 0.55, beam.position);
    beam.position.y += held ? 0.012 * Math.sin(share * 90) : 0;
    grasp();
    stage.stroll.kneel('brother', 0.75 - 0.3 * k, 0.1);
    if (held && share > groan + 0.34) { groan = share; sound.play('p-creak', { volume: 0.45, rate: 0.75 }); }
  });
  void stage.kneel('brother', 0, 700);
  const from = beam.position.clone();
  await stage.over(620, k => {
    Vector3.LerpToRef(from, aside, k, beam.position);
    beam.position.y = from.y + (aside.y - from.y) * k * k + 0.35 * Math.sin(Math.PI * k);
    beam.rotation.y = 0.22 - 0.5 * k;
    if (k < 0.55) grasp();
  });
  sound.play('p-fall', { volume: 0.7, rate: 0.8 });
  for (const side of ['left', 'right'] as const) stage.reach('brother', side, null, 500);
  await stage.wait(700);

  // La poignée brûle encore.
  await stage.act('Prendre ton épée');
  let up = await crouch(stage, under);
  props.show('blade', null);
  brother.give('sword');
  sound.play('p-ember', { volume: 0.8 });
  await stage.wait(260);
  sound.play('p-gasp', { volume: 0.9, rate: 0.85 });
  brother.give(null);
  brother.feel('fear', 120);
  props.show('blade', under, { tilt: Math.PI / 2, turn: Math.PI / 2 + 0.1 });
  sound.play('parry', { volume: 0.22, rate: 1.4 });
  await up();
  // Il regarde sa main. C'est celle que Lisa tenait.
  const palm = () => brother.root.position.add(new Vector3(-0.22, 1.72, 0.62));
  stage.reach('brother', 'right', palm(), 500);
  stage.slump('brother', 0.3, 500);
  await stage.wait(1500);
  stage.slump('brother', 0, 500);
  await stage.act('La reprendre');
  up = await crouch(stage, under);
  props.show('blade', null);
  brother.give('sword');
  brother.feel('anger', 200);
  sound.play('p-ember', { volume: 0.9 });
  const tense = palm().addInPlaceFromFloats(0, -0.75, 0.1), shaking = new Vector3();
  stage.reach('brother', 'right', tense, 300);
  let hiss = 0;
  await stage.hold('Tenir', BURN, (share, held) => {
    const strain = held ? 1 - share : 0.25;
    shaking.set(tense.x + Math.sin(share * 410) * 0.02 * strain, tense.y + Math.cos(share * 530) * 0.024 * strain - (held ? 0 : 0.12), tense.z);
    stage.reach('brother', 'right', shaking, 60);
    if (held && share > hiss + 0.3) { hiss = share; sound.play('p-ember', { volume: 0.6 * (1 - share) }); }
  });
  sound.play('p-sigh', { volume: 0.6 });
  brother.feel('calm', 900);
  await up();
  stage.reach('brother', 'right', palm(), 700);
  stage.slump('brother', 0.24, 700);
  await stage.talk(ASHES.hand, { gaze: false });
  // Personne ne lui dit de montrer.
  await stage.wait(1900);
  stage.slump('brother', 0, 600);
  stage.reach('brother', 'right', null, 700);
  await stage.wait(400);
  stage.sheathe(true);
  sound.play('p-cloth2', { volume: 0.6 });
  sound.play('confirm', { volume: 0.6 });
  await follow(stage);
}

/** Quelque chose brille au portail. C'est le même fil. */
async function follow(stage: Stage): Promise<void> {
  const { cast: { brother }, ui, sound, props, house, lens, flow } = stage;
  const knot = threadPath()[0]!;
  stage.free('ruins', { ms: 1000, north: -19.6 });
  await stage.wait(700);
  ui.goal(EARLY.family, true);
  const post = at(GATE.x - 0.35, YARD.north + 1.25);
  await stage.arrive(post, 1.5, 'Toucher le fil');
  stage.take();
  await stage.walk('brother', post, { speed: 0.7 });
  await stage.turn('brother', knot, 320);
  overShoulder(stage, knot, 1000, { far: 2.5, up: 2.15, lift: 1.35 });
  brother.look(knot);
  stage.reach('brother', 'right', knot, 700);
  await stage.wait(1200);
  // Il regarde ses bottes.
  brother.look(brother.root.position.add(new Vector3(Math.sin(brother.root.rotation.y) * 0.5, 0, Math.cos(brother.root.rotation.y) * 0.5)));
  stage.slump('brother', 0.35, 700);
  await stage.wait(900);
  ui.note(NOTES.thread);
  await stage.wait(2900);
  ui.note(null);
  stage.slump('brother', 0, 600);
  brother.look(null);
  props.hand('wrap', brother.rightHand);
  sound.play('p-cloth1', { volume: 0.5 });
  stage.reach('brother', 'right', null, 700);

  // En marchant, il l'enroule autour de sa main.
  const door = stage.mark('porch').position, start = brother.root.position.z, tail = PORCH.z + 1.2, wound = new Vector3();
  let most = 0, following = true;
  void flow.until(() => {
    most = Math.max(most, Math.min(1, (start - brother.root.position.z) / (start - tail)));
    props.wind(most, wound.copyFrom(brother.rightHand.getAbsolutePosition()));
    return !following;
  }).catch(() => {});
  stage.free('ruins', { ms: 900, south: -19 });
  ui.goal(EARLY.family);
  sound.loop('p-hearth', 0, 4000);
  // Le feu qu'il a laissé court de toit en toit. Il arrive avant lui.
  void flow.until(() => brother.root.position.z < -52).then(() => { house.setFire('porch', 0.5); sound.loop('p-hearth', 0.3, 5000); }).catch(() => {});
  await stage.arrive(door.add(new Vector3(0, 0, 0.8)), 1.7);
  stage.take();
  const { x, y, z } = brother.root.position;
  lens.glide(frameOf([x - 1.4, y + 1.5, z + 4.2], [PORCH.x, y + 4.4, PORCH.z], 0.98), 1600);
  void stage.turn('brother', NORTH, 500);
  await stage.wait(1000);
  ui.note(NOTES.ajar);
  await stage.wait(3300);
  ui.note(null);
  sound.play('p-creak', { volume: 0.7, rate: 0.8 });
  void stage.walk('brother', road(PORCH.x, PORCH.z - 2.4), { speed: 0.8 }).catch(() => {});
  await stage.wait(900);
  ui.curtain(1, 1500);
  await stage.wait(1700);
  following = false;
  sound.loop('p-wind', 0, 1200);
  sound.loop('p-hearth', 0, 1200);
  await stage.wait(700);
}
