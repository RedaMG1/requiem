import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TABLE } from '../house/layout';
import { HORSE } from '../script';
import { frameOf, spot } from '../shots';
import { ahead, type Stage } from '../stage';
import { BED_NARROW, BED_VIEW, layDown } from './common';

/** Par-dessus son épaule : la bougie, le cheval, et ses mains. */
const WORK_VIEW = frameOf([-2.7, 2.62, 0.5], [-0.35, 1.02, -0.7], 0.74);
/** Le cheval, sur la table, devant lui. */
const TOY = new Vector3(-0.62, TABLE.top + 0.005, -0.66);
/** Au-dessus de cette allure, le plancher grince. */
const HUSH = 2.25;

/** La nuit, à la bougie. Il recolle la patte du cheval, et le pose contre elle sans la réveiller. */
export async function horse(stage: Stage): Promise<void> {
  const { cast: { brother, sister }, ui, sound, lens, props, stroll, flow } = stage;
  stage.set({ mood: 'evening', shutters: 1, candle: 1, people: ['brother', 'sister'] });
  layDown(stage);
  stage.place('brother', 'tableBrother', 'Sit_Chair_Idle', { seated: true });
  stage.slump('brother', 0.3, 0);
  props.show('cripple', TOY, { turn: 1.2 });
  const loose = TOY.add(new Vector3(-0.1, 0.03, 0.34)), socket = TOY.add(new Vector3(0.05, 0.08, 0.09));
  props.show('leg', loose, { roll: Math.PI / 2, turn: 0.4 });
  brother.look(TOY);
  sound.loop('p-hearth', 0.45, 1500);
  sound.loop('p-crickets', 0.3, 1500);
  sound.loop('p-evening', 0.4, 3000);
  lens.cut(WORK_VIEW, 0.02);
  ui.curtain(0, 1800);
  ui.place('La nuit');
  await stage.wait(2600);

  // Il la tient en place. S'il lâche, elle retombe.
  const leg = props.at('leg');
  stage.reach('brother', 'left', TOY.add(new Vector3(-0.16, 0.12, 0.02)), 700);
  let near = 0;
  await stage.hold('Tenir la patte sans bouger', 3400, (_, held) => {
    near += ((held ? 1 : 0) - near) * 0.14;
    Vector3.LerpToRef(loose, socket, near, leg.position);
    leg.rotation.set(0, 0.4 + 0.8 * near, (Math.PI / 2) * (1 - near));
    stage.reach('brother', 'right', leg.position.add(new Vector3(-0.1, 0.03, 0.05)), 220);
  });
  sound.play('p-tap', { volume: 0.35 });
  props.show('cripple', null);
  props.show('leg', null);
  props.show('horse', TOY, { turn: 1.2 });
  for (const side of ['left', 'right'] as const) stage.reach('brother', side, null, 700);
  brother.feel('smile', 700);
  await stage.wait(1300);

  stage.slump('brother', 0, 600);
  await stage.rise(ahead(stage.mark('tableBrother'), -0.35, -0.95));
  props.hand('horse', brother.rightHand, new Vector3(0, 0.02, -0.12), { tilt: 0.2, turn: Math.PI / 2 });
  brother.look(null);
  stage.free('house', { ms: 1000, shut: true, pace: 0.9 });
  ui.goal('Pose le cheval contre Lisa, sans courir');
  // Le plancher grince si l'on va trop vite, et elle remue.
  let creaked = -9999, over = false;
  void flow.until(() => {
    if (stroll.speed > HUSH && flow.now - creaked > 1500) {
      creaked = flow.now;
      sound.play('p-creak', { volume: 0.55, rate: 1.25 });
      stage.rustle(0.25);
      sister.look(spot(brother.eyes));
      void stage.wait(1200).then(() => sister.look(null), () => {});
    }
    return over;
  }).catch(() => {});
  const beside = stage.mark('bed');
  await stage.arrive(beside.position, 1.3, 'Poser le cheval');
  over = true;
  stage.take();
  lens.glide(stage.narrow ? BED_NARROW : BED_VIEW, 1500);
  await stage.walk('brother', beside.position, { speed: 0.6, facing: beside.facing });
  const rest = new Vector3(-3.72, 0.84, 1.95);
  brother.look(rest);
  stage.slump('brother', 0.45, 900);
  stage.reach('brother', 'right', rest.add(new Vector3(0.12, 0.2, 0)), 900);
  await stage.wait(950);
  props.show('horse', rest, { turn: 0.5, roll: 0.25 });
  sound.play('p-cloth1', { volume: 0.3 });
  stage.reach('brother', 'right', null, 900);
  await stage.wait(900);
  // Elle bouge. Il s'arrête.
  stage.rustle(0.4);
  stage.reach('sister', 'left', rest.add(new Vector3(-0.05, 0.12, 0.02)), 900);
  await stage.talk(HORSE.asleep, { gaze: false });
  await stage.wait(1200);
  sound.loop('p-evening', 0, 1800);
  sound.loop('p-hearth', 0, 1800);
  sound.loop('p-crickets', 0, 1800);
  ui.curtain(1, 1600);
  await stage.wait(2000);
}
