import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { GRAVE } from '../house/layout';
import { pathAt } from '../house/yard';
import { DAWN } from '../script';
import { frameOf, heading, portrait, spot } from '../shots';
import { ahead, type Stage } from '../stage';

/** L'aube : il ramasse le bâton de sa sœur, et il part. */
export async function dawn(stage: Stage): Promise<void> {
  const { cast: { brother, mother }, ui, sound, lens, house, props, answers } = stage;
  const saved = answers.night === 'mother';
  stage.set({ mood: 'dawn', roof: 1, shutters: 1, grave: !saved, people: ['brother'] });
  const start = stage.mark('dawnBrother');
  const stick = stage.mark('stick');
  props.stick(stick);
  stage.place('brother', start, 'Idle');
  brother.feel('grief', 0);
  ui.setCinema(true);
  ui.curtain(1, 0);
  sound.loop('p-wind', 0.3, 2200);
  await stage.wait(1400);
  const music = sound.play('p-dawn', { volume: 0.85 });
  // La maison ouverte, tout entière, et lui au milieu. Au fond, par le mur tombé, la ville.
  const way = heading(Math.atan2(stick.position.x - start.position.x, stick.position.z - start.position.z));
  const right = new Vector3(-way.z, 0, way.x);
  house.setCut(['south']);
  lens.cut(frameOf([3.1, 2.7, 6.1], [-0.2, 1.25, -4], 0.86), 0.12);
  ui.curtain(0, 2200);
  await stage.wait(4600);
  house.setCut([]);
  brother.look(stick.position);
  sound.play('p-ember', { volume: 0.6 });
  lens.cut(portrait(brother, { yaw: 0.45, far: 1.8, fov: 0.58 }), 0.04);
  await stage.wait(2300);

  // Au ras des dalles : son bâton d'abord, puis ses bottes qui approchent.
  lens.cut({ eye: stick.position.add(way.scale(1.15)).addInPlace(right.scale(0.75)).addInPlaceFromFloats(0, 0.34, 0), at: stick.position.add(way.scale(-0.55)).addInPlaceFromFloats(0, 0.4, 0), fov: 0.86 });
  const near = stick.position.subtract(way.scale(0.62));
  await stage.walk('brother', new Vector3(near.x, start.position.y, near.z), { speed: 0.72 });
  await stage.act('Ramasser son bâton');
  brother.look(null);
  brother.play('PickUp', { fadeMs: 260 });
  await stage.wait(brother.duration('PickUp') * 480);
  props.stick(null);
  brother.give('stick');
  sound.play('p-pick');
  stage.rustle(0.5);
  await stage.wait(brother.duration('PickUp') * 520);
  brother.play('Idle', { loop: true, fadeMs: 320 });
  brother.look(spot(brother.rightHand).addInPlaceFromFloats(0, 0.5, 0));
  lens.cut(portrait(brother, { yaw: -0.4, far: 1.6, fov: 0.56, low: 0.08 }), 0.04);
  await stage.wait(2600);

  if (saved) {
    // Elle tient la bougie éteinte, sans le regarder.
    mother.setEnabled(true);
    stage.place('mother', 'dawnMother', 'Idle');
    const { position, facing } = stage.mark('dawnMother');
    mother.feel('grief', 0);
    props.candle(mother.leftHand);
    const held = ahead({ position, facing }, 0.42, 0.1);
    held.y = spot(mother.chest).y - 0.12;
    stage.reach('mother', 'left', held, 0);
    stage.reach('mother', 'right', held.add(new Vector3(0, -0.05, 0)), 0);
    mother.look(held);
    brother.look(null);
    await stage.turn('brother', position, 500);
    brother.look(spot(mother.eyes));
    lens.cut(portrait(mother, { yaw: 0.55, far: 2.1, fov: 0.6, low: 0.22 }), 0.05);
    await stage.wait(2900);
    lens.cut(portrait(mother, { yaw: 0.3, far: 1.4, fov: 0.52 }), 0.03);
    await stage.wait(900);
    await stage.say(DAWN.bring);
    await stage.wait(900);
  } else {
    // Une ellipse : il est déjà dans la cour, et il fait les derniers pas.
    ui.curtain(1, 700);
    await stage.wait(900);
    const { position: before, facing } = stage.mark('grave');
    const mound = new Vector3(GRAVE.x, before.y, GRAVE.z);
    const gaze = heading(facing);
    const aside = new Vector3(-gaze.z, 0, gaze.x);
    stage.place('brother', { position: before.subtract(gaze.scale(1.7)), facing }, 'Idle');
    brother.give('stick');
    brother.look(mound);
    // De l'autre côté de la pierre : elle au premier plan, lui qui s'approche.
    lens.cut({ eye: mound.add(gaze.scale(1.9)).addInPlace(aside.scale(1.25)).addInPlaceFromFloats(0, 1.15, 0), at: before.add(new Vector3(0, 1.05, 0)), fov: 0.8 }, 0.05);
    ui.curtain(0, 1000);
    await stage.walk('brother', before, { speed: 0.7 });
    await stage.wait(1900);
    lens.cut({ eye: before.add(aside.scale(0.5)).addInPlaceFromFloats(0, 1.7, 0), at: mound.add(gaze.scale(0.7)).addInPlaceFromFloats(0, 0.55, 0), fov: 0.62 }, 0.1);
    await stage.wait(3000);
    stage.slump('brother', 0.35, 1600);
    lens.cut(portrait(brother, { yaw: 0.35, far: 1.5, fov: 0.54 }), 0.04);
    await stage.wait(2600);
  }

  // Il part, en fredonnant l'air de sa sœur.
  const road = stage.mark('road');
  stage.slump('brother', 0, 1);
  ui.curtain(1, 1100);
  await stage.wait(1300);
  stage.place('brother', road, 'Idle');
  brother.give('stick');
  brother.feel('grief', 0);
  const along = heading(road.facing);
  const edge = new Vector3(-along.z, 0, along.x);
  const eye = road.position.subtract(along.scale(3.4)).addInPlace(edge.scale(0.8)).addInPlaceFromFloats(0, 1.7, 0);
  lens.cut({ eye, at: road.position.add(along.scale(9)).addInPlaceFromFloats(0, 1.9, 0), fov: 0.82 });
  music(2600);
  ui.curtain(0, 1500);
  void stage.walk('brother', road.position.add(along.scale(17)), { speed: 0.85, along: pathAt });
  await stage.wait(1500);
  sound.play('p-humBrother', { volume: 0.38 });
  await stage.wait(8900);
  // Sa voix se casse.
  sound.loop('p-wind', 0, 2200);
  ui.curtain(1, 1700);
  await stage.wait(3600);
  sound.play('p-title', { volume: 0.95 });
  await stage.wait(2550);
  ui.title('Requiem');
  await stage.wait(5200);
}
