import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { DefenseKind } from '../../core/types';
import type { Move } from '../../scene/choreography';
import type { Assault } from '../duel';
import { DAY } from '../script';
import { behind, profile, spot } from '../shots';
import { ahead, type Stage } from '../stage';
import { floorAt } from '../stroll';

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

/** Le jour tombe. On rejoint la petite, elle donne sa leçon, puis on la suit jusqu'à la maison. La caméra ne quitte pas le dos du frère. */
export async function day(stage: Stage): Promise<void> {
  const { cast: { brother, sister }, ui, sound, lens, duel, flow } = stage;
  stage.set({ mood: 'day', people: ['brother', 'sister'] });
  const guard = stage.mark('lessonBrother'), hers = stage.mark('lessonSister');
  // Il sort de la maison, sa lanterne à la main. Elle l'attend au milieu de la cour.
  stage.place('brother', { position: new Vector3(4.3, floorAt(4.3, -8.7), -8.7), facing: Math.PI + 0.5 }, 'Idle');
  stage.place('sister', hers, 'Attente');
  sister.give('stick');
  sister.feel('smile', 0);
  stage.lantern('hand');

  sound.loop('p-day', 0.5, 2400);
  sound.loop('p-crickets', 0.1, 2400);
  stage.free('court', { ms: 0 });
  await stage.wait(500);
  ui.curtain(0, 1500);
  ui.place('La cour');
  ui.goal('Rejoins ta sœur');
  brother.look(sister.eyes.getAbsolutePosition());
  sister.look(brother.eyes.getAbsolutePosition());
  const practice = practise(stage);
  await stage.arrive(hers.position, 4.6, 'Te mettre en garde');

  // Il pose sa lanterne, et prend son bâton. Elle finit son geste pendant ce temps.
  stage.take();
  const rested = practice.stop();
  stage.lantern(ahead(guard, 0.5, 1.2));
  sound.play('p-pick', { volume: 0.5 });
  brother.give('stick');
  stage.rustle(0.5);
  lens.glide(duelFrame(guard.position, hers.position, stage), 1100);
  await stage.walk('brother', guard.position, { then: 'Garde' });
  await stage.turn('brother', hers.position, 220);
  await rested;
  sound.play('p-stick1', { volume: 0.7 });
  const his = stage.corner('brother', guard.position, 'Garde');
  const her = stage.corner('sister', hers.position, 'Attente');
  const wide = duelFrame(guard.position, hers.position, stage);
  lens.glide(wide, 500);
  sound.loop('p-day', 0.75, 1200);
  await stage.wait(620);
  // Le premier coup porte toujours.
  duel.start(her, his, { ...strike(CUT, 760, ['parry']), sure: true });
  await flow.until(() => duel.idle);
  await stage.talk(DAY.tooSlow, { gaze: false });

  ui.pads(true);
  await stage.wait(320);
  let teased = false;
  for (const { key, text, assault, times } of LESSONS) {
    ui.prompt(key, text);
    let good = 0;
    for (let turn = 0; turn < PATIENCE && good < times; turn++) {
      const { results } = duel.start(her, his, assault);
      await flow.until(() => duel.idle);
      if (results[0]?.outcome !== 'hit') good++;
      sister.feel(good > 0 ? 'smile' : 'calm', 200);
      await stage.wait(280);
      // Elle l'a vu fermer les yeux.
      if (key === 'parry' && good === 1 && !teased) {
        teased = true;
        ui.prompt(null);
        await stage.talk(DAY.parried, { gaze: false });
        ui.prompt(key, text);
      }
    }
  }
  ui.prompt(null);
  duel.start(her, his, ALL);
  await flow.until(() => duel.idle);
  ui.pads(false);
  await stage.wait(300);

  // Ils reprennent leur souffle. On reste derrière lui : c'est elle qu'on regarde.
  sound.loop('p-day', 0.45, 1400);
  sound.loop('p-panting', 0.7, 300);
  for (const one of [brother, sister]) one.play('Idle', { loop: true, fadeMs: 380 });
  void stage.turn('brother', spot(sister.root), 300);
  lens.glide(behind(brother, sister), 1500);
  sound.loop('p-panting', 0, 1800);
  await stage.talk(DAY.after);
  sister.feel('smile', 500);
  sound.play('p-leaves', { volume: 0.8 });
  await stage.wait(500);

  // Il reprend sa lanterne. Elle part devant, en faisant le tour de la cour, et l'attend s'il traîne.
  brother.give(null);
  sound.play('p-pick', { volume: 0.6 });
  stage.rustle(0.6);
  stage.lantern('hand');
  brother.feel('calm', 600);
  brother.look(null);
  sister.look(null);
  sound.loop('p-day', 0, 1600);
  let hum = (_ms?: number) => {};
  const step = stage.mark('door');
  const way = stage.lead('sister', [new Vector3(-2.2, 0, -13.1), new Vector3(-4.4, 0, -11.2), new Vector3(-3.9, 0, -8.4), new Vector3(-0.4, 0, -7.2), ahead(step, 0.2, 1.05)], { speed: 1.55, gap: 4.2 });
  const chat = stage.talk(DAY.walk).then(() => {
    // Il ne répond pas. Elle se met à fredonner.
    hum = sound.play('p-humGirl', { volume: 0.34 });
    return stage.talk(DAY.hum);
  });
  stage.free('court', { ms: 1100 });
  ui.goal('Suis-la jusqu’à la maison');
  await Promise.all([way, chat]);
  await stage.turn('sister', brother.root.position, 420);
  sister.look(brother.eyes.getAbsolutePosition());
  await stage.arrive(step.position, 1.7, 'Rentrer');
  stage.take();
  ui.curtain(1, 1000);
  sound.play('p-shutter', { volume: 0.6 });
  sound.loop('p-crickets', 0, 1000);
  hum(900);
  await stage.wait(1200);
}

/** En l'attendant, elle s'entraîne contre l'air. */
function practise(stage: Stage): { stop(): Promise<void> } {
  const { sister } = stage.cast;
  let on = true;
  const loop = (async () => {
    while (on) {
      await stage.wait(1500);
      if (!on) break;
      const move = [CUT, CHOP, POKE][Math.floor(stage.flow.now / 1000) % 3]!;
      sister.play(move.clip, { fadeMs: 160 });
      void stage.wait(move.contact * 1000).then(() => stage.sound.play('p-whip', { volume: 0.4 }), () => {});
      await stage.wait(sister.duration(move.clip) * 1000);
      sister.play('Attente', { loop: true, fadeMs: 260 });
    }
  })();
  loop.catch(() => {});
  return {
    stop() {
      on = false;
      return loop;
    },
  };
}

/** De trois quarts derrière lui : on voit venir chaque geste de la petite, les deux bâtons se croiser, et la ville au loin. */
function duelFrame(a: Vector3, b: Vector3, stage: Stage) {
  const { cast: { brother, sister } } = stage;
  const way = b.subtract(a).normalize();
  const right = new Vector3(-way.z, 0, way.x);
  const { fov } = profile(brother, sister);
  // Téléphone debout : l'image est étroite, on se cale entre eux deux.
  const narrow = stage.lens.camera.getEngine().getScreenAspectRatio() < 1;
  return { eye: a.subtract(way.scale(2.35)).addInPlace(right.scale(2.25)).addInPlaceFromFloats(0, 2.2, 0), at: Vector3.Lerp(a, b, 0.55).addInPlace(right.scale(narrow ? -0.25 : 0.45)).addInPlaceFromFloats(0, 1.4, 0), fov: fov * 1.1 };
}
