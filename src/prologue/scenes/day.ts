import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { DefenseKind } from '../../core/types';
import type { Move } from '../../scene/choreography';
import type { Assault } from '../duel';
import { DAY } from '../script';
import { portrait, profile, shoulder, spot } from '../shots';
import { ahead, type Stage } from '../stage';

/** Les coups de bâton de la petite, forgés d'un seul tenant par `scripts/gestes`. `contact` : l'instant où le bâton passe devant elle. */
export const CHOP: Move = { clip: 'CoupHaut', contact: 0.62, whole: true };
export const CUT: Move = { clip: 'CoupTravers', contact: 0.6, whole: true };
export const POKE: Move = { clip: 'CoupPointe', contact: 0.6, whole: true };
export const LOW: Move = { clip: 'CoupBas', contact: 0.9, whole: true };

const STICKS = ['p-stick1', 'p-stick2', 'p-stick3'] as const;
/** `reach` : assez loin pour que les bâtons se croisent entre eux, et non dans son frère. */
const strike = (move: Move, at: number, accepts: readonly DefenseKind[], reach = 2.35): Assault => ({ blows: [{ move, at, accepts }], reach, clash: STICKS, whip: 'p-whip', dust: 'wood' });

/** On apprend un geste à la fois, puis les trois ensemble. */
const LESSONS: readonly { key: DefenseKind; text: string; assault: Assault; times: number }[] = [
  { key: 'parry', text: 'Parer, quand le cercle se referme', assault: strike(CHOP, 1150, ['parry']), times: 2 },
  { key: 'dodge', text: 'Esquiver', assault: strike(POKE, 1150, ['dodge']), times: 1 },
  { key: 'jump', text: 'Sauter', assault: strike(LOW, 1250, ['jump'], 1.95), times: 1 },
];
const ALL: Assault = {
  reach: 2.2, clash: STICKS, whip: 'p-whip', dust: 'wood',
  blows: [{ move: CUT, at: 950, accepts: ['parry', 'dodge'] }, { move: CHOP, at: 1650, accepts: ['parry', 'dodge'] }, { move: LOW, at: 2750, accepts: ['jump'] }],
};
/** Au-delà, elle passe à la suite : on n'est jamais bloqué ici. */
const PATIENCE = 4;

export async function day(stage: Stage): Promise<void> {
  const { cast: { brother, sister }, ui, sound, lens, duel, flow } = stage;
  stage.set({ mood: 'day', people: ['brother', 'sister'] });
  stage.place('brother', 'lessonBrother', 'Garde');
  stage.place('sister', 'lessonSister', 'Attente');
  for (const one of [brother, sister]) one.give('stick');
  sister.feel('smile', 0);
  brother.look(sister.eyes.getAbsolutePosition());
  sister.look(brother.eyes.getAbsolutePosition());
  const his = stage.corner('brother', stage.mark('lessonBrother').position, 'Garde');
  const hers = stage.corner('sister', stage.mark('lessonSister').position, 'Attente');
  const wide = duelFrame(stage);

  // Dans le noir : deux bâtons.
  sound.loop('p-birds', 0.5, 1800);
  await stage.wait(700);
  sound.play('p-stick1', { volume: 0.8 });
  await stage.wait(460);
  sound.play('p-stick3', { volume: 0.8 });
  await stage.wait(380);
  sound.play('p-stick2');
  sound.loop('p-day', 0.55, 1200);
  lens.cut(wide);
  ui.curtain(0, 700);
  await stage.wait(500);
  // Le premier coup porte toujours.
  duel.start(hers, his, { ...strike(CUT, 760, ['parry']), sure: true });
  await flow.until(() => duel.idle);
  ui.setCinema(true);
  lens.cut(portrait(sister, { yaw: 0.42, far: 1.9, fov: 0.56 }), 0.04);
  await stage.say(DAY.tooSlow);

  ui.setCinema(false);
  lens.cut(wide);
  lens.glide(wide, 1);
  ui.pads(true);
  await stage.wait(420);
  for (const { key, text, assault, times } of LESSONS) {
    ui.prompt(key, text);
    let good = 0;
    for (let turn = 0; turn < PATIENCE && good < times; turn++) {
      const { results } = duel.start(hers, his, assault);
      await flow.until(() => duel.idle);
      if (results[0]?.outcome !== 'hit') good++;
      sister.feel(good > 0 ? 'smile' : 'calm', 200);
      await stage.wait(280);
    }
  }
  ui.prompt(null);
  duel.start(hers, his, ALL);
  await flow.until(() => duel.idle);
  ui.pads(false);
  await stage.wait(300);

  // Ils reprennent leur souffle.
  ui.setCinema(true);
  sound.loop('p-day', 0.32, 1400);
  sound.loop('p-panting', 0.7, 300);
  for (const one of [brother, sister]) one.play('Idle', { loop: true, fadeMs: 380 });
  void stage.turn('brother', spot(sister.root), 300);
  const [why, protect, tall, nobody] = DAY.after;
  lens.cut(shoulder(sister, brother, { side: -0.6, back: 1.3, up: 0.1 }), 0.03);
  sound.loop('p-panting', 0, 1800);
  await stage.say(why);
  lens.cut(portrait(sister, { yaw: 0.35, far: 1.75 }), 0.03);
  await stage.say(protect);
  lens.cut(portrait(brother, { yaw: -0.45, far: 1.75, fov: 0.56 }), 0.03);
  brother.feel('smile', 260);
  await stage.say(tall);
  sister.feel('calm', 320);
  lens.cut(portrait(sister, { yaw: 0.18, far: 1.3, fov: 0.55 }), 0.05);
  await stage.wait(280);
  await stage.say(nobody);
  sister.feel('smile', 500);
  sound.play('p-leaves', { volume: 0.8 });
  await stage.wait(700);

  // Elle repart en fredonnant. Il la regarde s'en aller.
  sound.loop('p-day', 0, 900);
  const hum = sound.play('p-humGirl', { volume: 0.85 });
  const door = ahead(stage.mark('lessonSister'), 0.6, 0).add(stage.mark('window').position.subtract(stage.mark('lessonSister').position).scale(0.62));
  door.y = 0;
  sister.look(null);
  brother.feel('calm', 600);
  lens.cut(shoulder(brother, sister, { side: 0.9, back: 1.7, up: 0.16, fov: 0.78 }), 0.05);
  void stage.walk('sister', door, { clip: 'Walking_A', speed: 1.15 });
  await stage.wait(2100);
  const leaving = new Vector3();
  for (let i = 0; i < 5; i++) {
    brother.look(spot(sister.eyes, leaving));
    await stage.wait(320);
  }
  lens.cut(portrait(brother, { yaw: 0.5, far: 1.5, fov: 0.52 }), 0.05);
  await stage.wait(2600);
  ui.curtain(1, 1300);
  sound.loop('p-birds', 0, 1300);
  hum(1700);
  await stage.wait(1600);
}

/** De trois quarts derrière lui : on voit venir chaque geste de la petite, les deux bâtons se croiser, et la ville au loin. */
function duelFrame(stage: Stage) {
  const { cast: { brother, sister } } = stage;
  const a = spot(brother.root), b = spot(sister.root);
  const way = b.subtract(a).normalize();
  const right = new Vector3(-way.z, 0, way.x);
  const { fov } = profile(brother, sister);
  // Téléphone debout : l'image est étroite, on se cale entre eux deux.
  const narrow = stage.lens.camera.getEngine().getScreenAspectRatio() < 1;
  return { eye: a.subtract(way.scale(2.35)).addInPlace(right.scale(2.25)).addInPlaceFromFloats(0, 2.2, 0), at: Vector3.Lerp(a, b, 0.55).addInPlace(right.scale(narrow ? -0.25 : 0.45)).addInPlaceFromFloats(0, 1.4, 0), fov: fov * 1.1 };
}
