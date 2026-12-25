import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { DAWN } from '../script';
import { heading, portrait, spot } from '../shots';
import { ahead, type Stage } from '../stage';

/** L'aube : il ramasse le bâton de sa sœur, et il part. */
export async function dawn(stage: Stage): Promise<void> {
  const { cast: { brother, mother }, ui, sound, lens, props, answers } = stage;
  const saved = answers.night === 'mother';
  stage.set({ mood: 'dawn', roof: 1, shutters: 1, grave: !saved, people: saved ? ['brother', 'mother'] : ['brother'] });
  const start = stage.mark('dawnBrother');
  const stick = stage.mark('stick');
  props.stick(stick);
  stage.place('brother', start, 'Idle');
  brother.feel('grief', 0);
  ui.setCinema(true);
  ui.curtain(1, 0);
  sound.loop('p-wind', 0.3, 2200);
  await stage.wait(1400);
  const music = sound.play('p-dawn', { volume: 0.7 });
  // La maison ouverte, tout entière, et lui au milieu.
  const way = heading(Math.atan2(stick.position.x - start.position.x, stick.position.z - start.position.z));
  const right = new Vector3(-way.z, 0, way.x);
  lens.cut({ eye: start.position.subtract(way.scale(4.6)).addInPlace(right.scale(2.2)).addInPlaceFromFloats(0, 2.9, 0), at: start.position.add(way.scale(2)).addInPlaceFromFloats(0, 1.3, 0), fov: 0.9 }, 0.12);
  ui.curtain(0, 2200);
  await stage.wait(4200);
  brother.look(stick.position);
  lens.cut(portrait(brother, { yaw: 0.45, far: 1.8, fov: 0.58 }), 0.04);
  await stage.wait(2300);

  lens.cut({ eye: stick.position.add(way.scale(1.7)).addInPlace(right.scale(0.7)).addInPlaceFromFloats(0, 0.42, 0), at: stick.position.add(way.scale(-0.8)).addInPlaceFromFloats(0, 0.75, 0), fov: 0.78 });
  const near = stick.position.subtract(way.scale(0.62));
  await stage.walk('brother', new Vector3(near.x, start.position.y, near.z), { speed: 0.72 });
  await stage.act('Ramasser son bâton');
  brother.look(null);
  brother.play('PickUp', { fadeMs: 260 });
  await stage.wait(brother.duration('PickUp') * 480);
  props.stick(null);
  brother.give('stick');
  sound.play('p-stick2', { volume: 0.25, rate: 0.8 });
  await stage.wait(brother.duration('PickUp') * 520);
  brother.play('Idle', { loop: true, fadeMs: 320 });
  brother.look(spot(brother.rightHand).addInPlaceFromFloats(0, 0.5, 0));
  lens.cut(portrait(brother, { yaw: -0.4, far: 1.6, fov: 0.56, low: 0.08 }), 0.04);
  await stage.wait(2600);

  if (saved) {
    // Elle tient la bougie éteinte, sans le regarder.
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
    const grave = stage.mark('grave');
    const before = ahead(grave, 1.5);
    await stage.walk('brother', before, { speed: 0.72 });
    await stage.turn('brother', grave.position, 420);
    brother.look(grave.position);
    const gaze = grave.position.subtract(before).normalize();
    lens.cut({ eye: before.subtract(gaze.scale(2.4)).addInPlace(new Vector3(-gaze.z, 0, gaze.x).scale(1.1)).addInPlaceFromFloats(0, 1.8, 0), at: grave.position.add(new Vector3(0, 0.7, 0)), fov: 0.78 }, 0.08);
    await stage.wait(3600);
    lens.cut({ eye: grave.position.add(gaze.scale(-1.3)).addInPlaceFromFloats(0.4, 0.75, 0), at: grave.position.add(new Vector3(0, 0.42, 0)), fov: 0.6 }, 0.04);
    await stage.wait(2700);
    lens.cut(portrait(brother, { yaw: 0.35, far: 1.5, fov: 0.54 }), 0.04);
    await stage.wait(2400);
  }

  // Il part, en fredonnant l'air de sa sœur.
  const road = stage.mark('road');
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
  void stage.walk('brother', road.position.add(along.scale(17)), { speed: 0.85 });
  await stage.wait(1500);
  sound.play('p-humBrother', { volume: 0.95 });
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
