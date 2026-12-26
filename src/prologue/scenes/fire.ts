import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { BED, CHEST, INNER, NEIGHBOUR, WELL } from '../house/layout';
import { inNeighbour } from '../house/yard';
import { FIRE, NOTES } from '../script';
import { frameOf } from '../shots';
import type { Stage } from '../stage';
import { at, EAST, overShoulder, road, SOUTH, spotAt } from './common';

/** D'où vient la grande lumière du feu, selon l'endroit où l'on est. */
const GLOWS = {
  room: { x: 2.7, y: 1.7, z: 3.1, power: 44 },
  court: { x: 1, y: 5, z: -8.5, power: 520 },
  street: { x: 7.4, y: 4.5, z: -29, power: 480 },
  neighbour: { x: -8.6, y: 0, z: -31, power: 26 },
} as const;
const glowAt = ({ x, z }: Vector3): keyof typeof GLOWS => (z > -4.4 ? 'room' : inNeighbour(x, z) ? 'neighbour' : z > -21.5 ? 'court' : 'street');
/** Il hésite devant le seau, puis renonce. */
const HESITATE = 4200;

/** La lumière suit celui qui court : elle baisse, change de place, et remonte. */
export function glowing(stage: Stage, where: (at: Vector3) => { x: number; y: number; z: number; power: number }): () => void {
  const { flow, house, cast: { brother } } = stage, now = { ...where(brother.root.position) };
  let last = flow.now, on = true, dim = 1;
  house.setGlow(now);
  void flow.until(() => {
    const dt = (flow.now - last) / 1000, next = where(brother.root.position), same = next.x === now.x && next.z === now.z;
    last = flow.now;
    dim = Math.min(1, Math.max(0, dim + (same ? dt : -dt) * 2.4));
    if (dim === 0) { now.x = next.x; now.y = next.y; now.z = next.z; }
    now.power = (same ? next.power : now.power) * (same ? dim : Math.min(1, dim + 0.4));
    if (!same) now.power *= 0.92;
    return !on;
  }).catch(() => {});
  return () => {
    on = false;
    house.setGlow(null);
  };
}

/** La maison brûle, et ils ne sont plus là. Le village non plus. */
export async function fire(stage: Stage): Promise<void> {
  const { cast: { brother }, ui, sound, lens, props, house } = stage;
  stage.set({ mood: 'fire', door: 1, chamber: 1, people: ['brother'] });
  house.setFire('room', 1);
  house.setFire('house', 0);
  const dark = glowing(stage, where => GLOWS[glowAt(where)]);
  // Il s'est écroulé au pied du lit. La place de Lisa est vide.
  stage.place('brother', spotAt(-2.35, 0.95, SOUTH + 0.5), 'Lie_Idle');
  brother.sleep(true);
  props.show('horse', at(-2.95, 1.75, 0.045), { roll: Math.PI / 2, turn: 0.8 });
  props.show('square', new Vector3(CHEST.x, 0, CHEST.z));
  props.show('bowl', new Vector3(-1.6, 0, -2.5), { roll: 0.9, turn: 1 });
  sound.loop('p-hearth', 1, 600);
  sound.loop('p-wind', 0.5, 900);
  lens.cut(frameOf([-0.35, 1.55, -0.35], [-2.9, 0.65, 1.75], 0.86), 0.05);
  await stage.wait(500);
  sound.play('p-gasp', { rate: 0.8 });
  await stage.wait(900);
  ui.curtain(0, 1700);
  await stage.wait(600);
  sound.play('p-gasp', { rate: 0.72 });
  lens.shake(0.15);
  brother.sleep(false);
  await stage.wait(700);
  brother.feel('fear', 200);
  brother.play('Lie_StandUp', { fadeMs: 160 });
  await stage.wait(1500);
  sound.play('p-gasp', { rate: 0.76 });
  await stage.wait(800);
  brother.play('Idle', { loop: true, fadeMs: 260 });
  sound.loop('p-panting', 0.45, 800);
  // Le lit, le cheval par terre. Puis la porte de leur mère, et ce qu'il y a derrière.
  const bed = new Vector3(BED.x, 0.7, BED.z);
  brother.look(bed);
  await stage.turn('brother', bed, 420);
  overShoulder(stage, bed, 700, { far: 2.6, up: 2.2, lift: 0.95 });
  await stage.wait(1500);
  brother.look(null);
  stage.free('open', { ms: 700, north: -3.05 });
  ui.goal('Trouve ta mère');
  const inner = stage.mark('inner');
  stage.notice(new Vector3(CHEST.x, 0, 2.3), 1.9, NOTES.chest, 2800);
  await stage.arrive(new Vector3(INNER.x, 0, 1.55), 1.35);
  stage.take();
  await stage.turn('brother', inner.position.add(new Vector3(0, 0, 1.5)), 240);
  overShoulder(stage, inner.position.add(new Vector3(0, 0, 1)), 700, { far: 2.6 });
  // La chaleur l'arrête.
  stage.reach('brother', 'left', brother.root.position.add(new Vector3(0.12, 2.15, 0.62)), 260);
  stage.slump('brother', 0.12, 260);
  await stage.talk(FIRE.mother, { gaze: false });
  await stage.wait(1300);
  sound.play('p-break', { volume: 0.6 });
  lens.shake(0.4);
  await stage.walk('brother', new Vector3(1.95, 0, 0.55), { speed: 1.1 });
  stage.reach('brother', 'left', null, 500);
  stage.slump('brother', 0, 500);

  stage.free('open', { ms: 600 });
  ui.goal('Sors de là');
  stage.notice(new Vector3(2.6, 0, -2.6), 1.7, NOTES.door, 2800);
  await stage.arrive(at(2.7, -6.6), 1.7);
  house.setFire('house', 1);
  house.setFire('street', 0.55);
  await stage.arrive(at(2.3, -12.6), 1.8);
  await collapse(stage);
  await empty(stage);
  dark();
}

/** Derrière lui, le toit s'effondre. Pour la première fois, il ne sourit pas. */
async function collapse(stage: Stage): Promise<void> {
  const { cast: { brother }, sound, lens, house } = stage, home = new Vector3(0.6, 0, -4);
  stage.take();
  sound.play('p-creak', { volume: 1, rate: 0.7 });
  overShoulder(stage, home, 900, { far: 3.6, up: 2.1, lift: 2.1 });
  await stage.turn('brother', home, 420);
  await stage.wait(350);
  sound.play('p-roof');
  lens.shake(0.5);
  let shaken = 0;
  await stage.over(2700, k => {
    house.tearRoof(k);
    if (k - shaken > 0.3) {
      shaken = k;
      lens.shake(0.4);
    }
  });
  sound.play('p-fall', { volume: 0.9, rate: 0.7 });
  lens.shake(0.7);
  house.setFire('house', 0.7);
  brother.feel('grief', 1200);
  await stage.wait(1900);
}

/** La soupe fume encore. Il n'y a personne nulle part. */
async function empty(stage: Stage): Promise<void> {
  const { cast: { brother }, ui, sound, lens, props, house, flow } = stage;
  const pail = at(WELL.x - 1.55, WELL.z - 0.75);
  props.show('pail', pail);
  props.show('horse', null);
  stage.free('open', { ms: 900, south: -8, north: -46 });
  sound.loop('p-panting', 0.3, 600);
  ui.goal('Va chez le vieux voisin');
  const mark = stage.mark('neighbour');
  await stage.arrive(mark.position, 1.7);
  brother.feel('fear', 200);
  house.setFire('soup', 1);
  await stage.talk(FIRE.anyone, { gaze: false });
  ui.goal('Entre');
  const soup = at(-5.35, -30.3);
  stage.notice(soup, 1.6, NOTES.soup, 3200);
  await stage.arrive(soup, 1.4);
  brother.look(new Vector3(-6, NEIGHBOUR.y + 1.1, -31.5));
  await stage.wait(2200);
  brother.look(null);
  ui.goal('Cherche dans la maison d’après');
  await stage.arrive(road(3.2, -34.5), 2.2);
  await stage.talk(FIRE.anyone, { gaze: false });
  ui.goal('Cherche de l’eau, au puits');
  const well = at(WELL.x - 2.1, WELL.z - 0.35);
  await stage.arrive(well, 1.7);

  // Un seau, à ses pieds. Et le feu qui passe sur le toit d'à côté.
  stage.take();
  await stage.walk('brother', well, { speed: 0.9, facing: EAST });
  const { x, y, z } = brother.root.position;
  // D'en bas : lui, le puits, et les toits.
  lens.glide(frameOf([x - 2.5, y + 1.75, z - 2.7], [x + 3.2, y + 3.4, z + 4.6], 0.98), 1400);
  brother.look(pail);
  await stage.wait(900);
  const before = stage.presses, asked = flow.now;
  ui.prompt('act', 'Prendre le seau');
  await flow.until(() => stage.presses > before || flow.now - asked > HESITATE);
  ui.prompt(null);
  const took = stage.presses > before;
  if (took) {
    stage.reach('brother', 'right', pail.add(new Vector3(0, 0.45, 0)), 420);
    await stage.kneel('brother', 0.8, 520);
    props.hand('pail', brother.rightHand, new Vector3(0, -0.02, -0.42), { tilt: Math.PI / 2 });
    stage.reach('brother', 'right', null, 400);
    await stage.kneel('brother', 0, 520);
  }
  const roof = new Vector3(13, 6.5, -29.4);
  brother.look(roof);
  await stage.turn('brother', roof, 500);
  sound.play('p-break', { volume: 0.8, rate: 0.8 });
  sound.loop('p-hearth', 1, 300);
  await stage.over(1500, k => house.setFire('street', 0.55 + 0.45 * k));
  lens.shake(0.25);
  await stage.wait(700);
  if (took) {
    // Il l'ouvre, et le laisse tomber.
    const from = props.at('pail').getAbsolutePosition().clone(), bucket = props.at('pail'), down = brother.root.position.add(new Vector3(0.4, 0.17, 0.6));
    props.show('pail', from);
    await stage.over(380, k => { Vector3.LerpToRef(from, down, k * k, bucket.position); bucket.rotation.set(0, 0.6, (Math.PI / 2) * k); });
    sound.play('p-stick1', { volume: 0.8, rate: 0.7 });
  }
  await stage.talk(FIRE.well, { gaze: false });
  await stage.wait(400);
  brother.look(null);
  sound.loop('p-panting', 0.6, 300);
  void stage.walk('brother', road(7.6, -52), { clip: 'Running_A', speed: 1 }).catch(() => {});
  await stage.wait(1200);
  ui.curtain(1, 1300);
  sound.loop('p-hearth', 0, 2600);
  sound.loop('p-wind', 0.18, 2600);
  await stage.wait(1400);
  // Dans le noir, on n'entend plus que ses bottes.
  sound.loop('p-panting', 0, 1500);
  for (let i = 0; i < 9; i++) {
    sound.play((['p-stone1', 'p-stone2', 'p-stone3'] as const)[i % 3]!, { volume: 0.9 * (1 - i * 0.09), rate: 0.95 + 0.04 * (i % 2) });
    await stage.wait(330 + i * 26);
  }
  await stage.wait(500);
  sound.play('p-title');
  ui.title('REQUIEM');
  await stage.wait(5200);
  ui.title(null);
  sound.loop('p-wind', 0, 900);
  await stage.wait(1500);
}
