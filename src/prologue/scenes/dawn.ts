import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { GATE, GRAVE, YARD } from '../house/layout';
import { pathAt } from '../house/yard';
import { DAWN } from '../script';
import { spot } from '../shots';
import { ahead, type Stage } from '../stage';
import { BEDSIDE } from './evening';
import { floorAt } from '../stroll';

/** Un point du chemin, après le portail. */
const road = (z: number) => new Vector3(pathAt(z), floorAt(pathAt(z), z), z);

/** L'aube. Il se relève, ramasse le bâton de sa sœur, reprend sa lanterne, et il part. On marche soi-même jusqu'au bout. */
export async function dawn(stage: Stage): Promise<void> {
  const { cast: { brother, mother }, ui, sound, props, answers } = stage;
  const saved = answers.night === 'mother';
  stage.set({ mood: 'dawn', roof: 1, shutters: 1, grave: !saved, people: saved ? ['brother', 'mother'] : ['brother'] });
  const start = stage.mark('dawnBrother');
  const stick = stage.mark('stick');
  props.stick(stick);
  // Il a dormi là où il est tombé.
  stage.place('brother', start, 'Lie_Idle');
  brother.feel('grief', 0);
  brother.sleep(true);
  // Sa lanterne est restée au pied du lit vide, éteinte.
  stage.lantern(BEDSIDE, false);
  if (saved) holdCandle(stage);
  ui.curtain(1, 0);
  sound.loop('p-wind', 0.3, 2200);
  await stage.wait(1400);
  const music = sound.play('p-dawn', { volume: 0.85 });
  const eye = stage.orbit(brother, { yaw: start.facing, far: 3.2, side: 0.9, up: 1.15, ahead: 3.5, lift: 1.1, fov: 0.92 });
  ui.curtain(0, 2200);
  ui.place('L’aube');
  void eye.to({ far: 3.4, up: 2.2, lift: 1.9 }, 5200);
  await stage.wait(2600);
  brother.sleep(false);
  sound.play('p-ember', { volume: 0.6 });
  brother.play('Lie_StandUp', { fadeMs: 200 });
  stage.rustle(0.8);
  await stage.wait(brother.duration('Lie_StandUp') * 1000);
  brother.play('Idle', { loop: true, fadeMs: 320 });
  brother.look(stick.position);
  stage.slump('brother', 0.12, 900);
  await stage.wait(600);

  stage.free('ruins', { ms: 1000, pace: 0.8 });
  ui.goal('Ramasse son bâton');
  await stage.arrive(stick.position, 1.25, 'Ramasser son bâton');
  await pick(stage, stick.position, () => {
    props.stick(null);
    brother.give('stick');
    sound.play('p-pick');
  });
  brother.look(spot(brother.rightHand).addInPlaceFromFloats(0, 0.5, 0));
  await stage.wait(1500);
  brother.look(null);

  // Il rallume sa lanterne : c'est elle qui éclaire la suite.
  stage.free('ruins', { ms: 900, pace: 0.8 });
  ui.goal('Reprends ta lanterne');
  await stage.arrive(BEDSIDE, 1.45, 'Rallumer la lanterne');
  await pick(stage, BEDSIDE, () => {
    stage.lantern('hand');
    sound.play('p-light');
  });
  stage.free('ruins', { ms: 700, pace: 0.9 });
  if (saved) {
    const hers = stage.mark('dawnMother');
    ui.goal('Va voir ta mère');
    await stage.arrive(hers.position, 1.9, 'Lui parler');
    stage.take();
    brother.look(spot(mother.eyes));
    // Dans son dos, sur le côté : elle tient sa bougie éteinte, et ne le regarde pas.
    const near = ahead(hers, -1.25, 0.55), facing = Math.atan2(hers.position.x - near.x, hers.position.z - near.z);
    const talk = stage.orbit(brother, { yaw: facing + 0.5, far: 2.6, side: 0.35, up: 2.2, ahead: 1.7, lift: 1.65, fov: 0.84 }, 1300);
    await stage.walk('brother', near, { speed: 0.7, facing });
    void talk.to({ far: 2.2 }, 9000);
    await stage.wait(900);
    await stage.talk(DAWN.bring, { gaze: false });
    await stage.wait(900);
    brother.look(null);
    stage.free('ruins', { ms: 1100, pace: 0.9 });
  } else {
    const before = stage.mark('grave'), mound = new Vector3(GRAVE.x, before.position.y, GRAVE.z);
    ui.goal('Va jusqu’à la tombe');
    await stage.arrive(before.position, 1.6, 'Te recueillir');
    stage.take();
    const stone = mound.add(new Vector3(0, 0.5, 0));
    const grief = stage.orbit(brother, { yaw: before.facing, far: 3, side: 0.95, up: 2.1, ahead: 2.2, lift: 0.95, fov: 0.84 }, 1300);
    await stage.walk('brother', before.position, { speed: 0.7, facing: before.facing });
    brother.look(stone);
    stage.slump('brother', 0.4, 1600);
    void grief.to({ far: 2.4, lift: 0.8 }, 7000);
    await stage.wait(2600);
    await stage.talk(DAWN.grave, { gaze: false });
    await stage.wait(2200);
    brother.look(null);
    stage.slump('brother', 0.08, 1200);
    await stage.wait(500);
    stage.free('ruins', { ms: 1100, pace: 0.9 });
  }

  // Il part. Passé le portail, il fredonne l'air de sa sœur.
  ui.goal('Pars la chercher');
  await stage.arrive(new Vector3(GATE.x, 0, YARD.north - 1.2), 2);
  ui.goal(null);
  stage.slump('brother', 0, 1500);
  music(2600);
  sound.play('p-humBrother', { volume: 0.38 });
  await Promise.all([stage.arrive(road(-34), 5), stage.wait(8600)]);
  // Sa voix se casse.
  sound.loop('p-wind', 0, 2200);
  ui.curtain(1, 1700);
  await stage.wait(1800);
  stage.take();
  await stage.wait(1800);
  sound.play('p-title', { volume: 0.95 });
  await stage.wait(2550);
  ui.title('Requiem');
  await stage.wait(5200);
}

/** Il se penche et ramasse ce qui est là. `taken` : l'instant où il l'a dans la main. */
async function pick(stage: Stage, where: Vector3, taken: () => void): Promise<void> {
  const { brother } = stage.cast;
  stage.take();
  stage.lens.stay();
  await stage.turn('brother', where, 260);
  brother.look(null);
  brother.play('PickUp', { fadeMs: 260 });
  await stage.wait(brother.duration('PickUp') * 480);
  taken();
  stage.rustle(0.5);
  await stage.wait(brother.duration('PickUp') * 520);
  brother.play('Idle', { loop: true, fadeMs: 320 });
}

/** Leur mère, la bougie éteinte dans les mains. */
function holdCandle(stage: Stage): void {
  const { mother } = stage.cast, mark = stage.mark('dawnMother');
  stage.place('mother', 'dawnMother', 'Idle');
  mother.feel('grief', 0);
  stage.props.candle(mother.leftHand);
  const held = ahead(mark, 0.42, 0.1);
  held.y = spot(mother.chest).y - 0.12;
  stage.reach('mother', 'left', held, 0);
  stage.reach('mother', 'right', held.add(new Vector3(0, -0.05, 0)), 0);
  mother.look(held);
}
