import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { FENCE as FIELD } from '../house/layout';
import { pathAt } from '../house/yard';
import { FENCE, NOTES } from '../script';
import { spot } from '../shots';
import type { Stage } from '../stage';
import { at, face, NORTH, overShoulder, road, spotAt, WEST } from './common';

/** Trois clous. */
const NAILS = 3;

/** Plus tard dans la matinée : on descend la rue avec Lisa, et on recloue la clôture du vieux voisin. */
export async function fence(stage: Stage): Promise<void> {
  const { cast: { brother, sister }, ui, sound, house, props } = stage;
  stage.set({ mood: 'morning', door: 1, fence: 0, people: ['brother', 'sister'] });
  stage.place('brother', spotAt(2.5, -16.6, NORTH), 'Idle');
  stage.place('sister', spotAt(2.55, -19.2, NORTH), 'Idle');
  props.hand('hammer', brother.rightHand, new Vector3(0, 0, 0), { tilt: 0 });
  sister.feel('smile', 0);
  sound.loop('p-birds', 0.7, 2000);
  sound.loop('p-day', 0.5, 2000);
  stage.free('open', { ms: 0, north: -46, south: -14 });
  ui.curtain(0, 1400);
  ui.place('Le village');
  ui.goal('Suis Lisa jusque chez le vieux voisin');

  // Elle saute un pavé sur deux.
  const hops = Array.from({ length: 8 }, (_, i) => { const z = -21.4 - i * 1.35; return road(pathAt(z) + (i % 2 ? 0.34 : -0.34), z); }), mark = stage.mark('fence');
  const there = road(1.25, -34.2);
  const way = stage.lead('sister', [...hops, there], { speed: 2.3, gap: 4.6 }).then(() => stage.turn('sister', mark.position, 500));
  void way.catch(() => {});
  const chat = stage.talk(FENCE.stones, { gaze: false }).then(() => stage.talk(FENCE.closed, { gaze: false }));
  await Promise.all([stage.arrive(mark.position, 1.5, 'Redresser la clôture'), chat]);

  stage.take();
  const middle = new Vector3(FIELD.x, mark.position.y, (FIELD.panel[0] + FIELD.panel[1]) / 2);
  await stage.walk('brother', at(FIELD.x + 0.78, middle.z), { speed: 0.8, facing: WEST });
  overShoulder(stage, middle, 1100, { far: 3, up: 2.35, lift: 0.95 });
  stage.slump('brother', 0.3, 600);
  sister.look(spot(brother.eyes));
  const [left, right] = [new Vector3(), new Vector3()];
  await stage.hold('Redresser la clôture', 1700, k => {
    house.setFence(k);
    // Ses mains suivent la lisse, du sol à la hauteur de sa taille.
    for (const [hand, side, z] of [[left, 'left', 0.5], [right, 'right', -0.5]] as const) stage.reach('brother', side, hand.set(FIELD.x + 0.12 + 0.75 * (1 - k), mark.position.y + 0.35 + 0.75 * k, middle.z + z), 90);
  });
  sound.play('p-stick2', { volume: 0.6, rate: 0.6 });
  stage.slump('brother', 0.12, 500);
  stage.reach('brother', 'right', null, 400);
  for (let i = 0; i < NAILS; i++) {
    await stage.act('Clouer');
    const nail = new Vector3(FIELD.x + 0.16, mark.position.y + 1.02, middle.z - 0.35 + i * 0.16), lifted = nail.add(new Vector3(0.42, 0.62, -0.05));
    stage.reach('brother', 'right', lifted, 170);
    await stage.wait(230);
    stage.reach('brother', 'right', nail, 80);
    await stage.wait(85);
    sound.play('p-stick1', { volume: 0.9, rate: 0.7 + i * 0.05 });
    stage.lens.shake(0.12);
    await stage.wait(240);
  }
  for (const side of ['left', 'right'] as const) stage.reach('brother', side, null, 500);
  stage.slump('brother', 0, 600);
  await stage.wait(500);
  // Quelqu'un regardait. Une porte, puis plus rien.
  const pane = new Vector3(-3.4, mark.position.y + 1.8, -33);
  overShoulder(stage, pane, 1200, { far: 3, lift: 1.7 });
  brother.look(pane);
  sister.look(pane);
  sound.play('p-creak', { volume: 0.3, rate: 1.1 });
  ui.note(NOTES.neighbour);
  await stage.wait(3300);
  ui.note(null);
  sound.play('p-shutter', { volume: 0.35 });
  await stage.wait(800);
  void stage.turn('brother', sister.root.position, 700);
  overShoulder(stage, sister.root.position, 1200, { far: 2.8, lift: 1.3 });
  face(stage, 'brother', 'sister');
  await stage.talk(FENCE.thanks);
  brother.feel('smile', 300);
  await stage.wait(1300);
  sound.loop('p-birds', 0, 1500);
  sound.loop('p-day', 0, 1500);
  ui.curtain(1, 1400);
  await stage.wait(1700);
}
