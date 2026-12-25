import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { BOSS_CLIPS } from '../../scene/bossMoves';
import { NIGHT, question, verdict, type NightChoice } from '../script';
import { heading, portrait, shoulder, spot } from '../shots';
import { ahead, type Stage } from '../stage';

/** Vitesse des corps quand le temps s'arrête, le temps de répondre. */
const STILL = 0.1;
/** Temps que ses doigts mettent à glisser. Chaque appui le retient un peu, mais jamais assez. */
const GRIP = { ms: 4200, perPress: 150, most: 1500 };

/** Le Veilleur repose la question du repas. Cette fois, il faut répondre. */
export async function choice(stage: Stage): Promise<void> {
  const { cast: { brother, sister, mother }, ui, sound, lens, giant, answers } = stage;
  stage.set({ mood: 'night', shutters: 1, roof: 1, people: ['brother', 'sister', 'mother'], giant: true });
  const post = stage.mark('nightWatcher');
  const hers = stage.mark('nightSister');
  const theirs = stage.mark('nightMother');
  // Le combat l'a poussé vers le mur tombé : il les voit toutes les deux d'un seul regard.
  const his = { ...stage.mark('nightBrother'), position: stage.mark('nightBrother').position.add(new Vector3(0, 0, -1.9)) };
  // Il s'est retourné vers elles. Le géant est dans son dos.
  const middle = Vector3.Center(hers.position, theirs.position);
  const back = Math.atan2(middle.x - his.position.x, middle.z - his.position.z);
  stage.place('brother', { position: his.position, facing: back }, 'Idle');
  stage.place('sister', hers, 'Idle');
  stage.place('mother', theirs, 'Idle');
  brother.give('broken');
  for (const one of [brother, sister, mother]) one.feel('fear', 0);
  const way = heading(back);
  const near = his.position.subtract(way.scale(3.3));
  giant.root.position.copyFrom(near);
  giant.root.rotation.set(0, back, 0);
  giant.play(BOSS_CLIPS.idle, { loop: true, fadeMs: 0 });
  giant.crack(0.25);
  // Mains nues : une sur chacune.
  giant.arm(false);
  giant.update(0, 0);
  const mask = spot(giant.eyes);
  sister.look(mask);
  mother.look(mask);
  sound.loop('p-wind', 0.4, 400);
  ui.setCinema(true);

  // Un bras sur chacune.
  const apart = hers.position.subtract(theirs.position).normalize().scaleInPlace(1.5);
  const overSister = hers.position.add(apart).addInPlaceFromFloats(0, 6.4, 0);
  const overMother = theirs.position.subtract(apart).addInPlaceFromFloats(0, 6.6, 0);
  const across = heading(back + Math.PI / 2);
  /** 1 si leur mère est du côté de la main gauche du géant. */
  const motherLeft = Vector3.Dot(theirs.position.subtract(hers.position), across) > 0;
  const armOf = { mother: motherLeft ? 'left' : 'right', sister: motherLeft ? 'right' : 'left' } as const;
  const over = { mother: overMother, sister: overSister };
  giant.look(Vector3.Lerp(mask, middle, 0.5));
  void stage.over(1500, k => {
    const amount = k * k * (3 - 2 * k) * 0.92;
    giant.reach(armOf.mother, over.mother, amount);
    giant.reach(armOf.sister, over.sister, amount);
  });
  // Du haut du géant : lui de dos, elles deux au fond, et les deux mains au-dessus.
  const all = { eye: his.position.subtract(way.scale(0.95)).addInPlaceFromFloats(0, 2.95, 0), at: middle.add(new Vector3(0, 1.25, 0)), fov: 0.98 };
  // D'abord d'en bas : le géant au-dessus d'elles. L'œil est au ras du mur du fond, qu'on retire.
  stage.house.setCut(['south']);
  lens.cut({ eye: middle.add(way.scale(0.9)).addInPlaceFromFloats(-1.05, 0.62, 0), at: near.add(new Vector3(0, 4.25, 0)), fov: 1.02 }, 0.08);
  ui.curtain(0, 300);
  sound.play('p-grab', { volume: 0.7, rate: 0.8 });
  sound.play('p-crown');
  sound.loop('p-hearth', 0.4, 300);
  await stage.wait(2000);
  stage.house.setCut([]);
  brother.look(spot(mother.eyes));
  lens.cut(portrait(mother, { yaw: motherLeft ? 0.4 : -0.4, far: 1.7, fov: 0.56 }), 0.05);
  await stage.say(NIGHT.mother);
  brother.look(spot(sister.eyes));
  lens.cut(portrait(sister, { yaw: motherLeft ? -0.4 : 0.4, far: 1.5, fov: 0.56 }), 0.05);
  await stage.say(NIGHT.sister);

  // Le son se coupe. Tout ralentit.
  sound.play('p-hush');
  await stage.wait(620);
  sound.silence(30);
  stage.pace = STILL;
  await stage.wait(420);
  sound.loop('p-heart', 0.75, 200);
  brother.look(null);
  const [known, told, again] = question(answers.meal) as [ReturnType<typeof verdict>, ReturnType<typeof verdict>, ReturnType<typeof verdict>];
  lens.cut({ eye: mask.add(way.scale(2.6)).addInPlace(across.scale(0.5)).addInPlaceFromFloats(0, -0.75, 0), at: mask.add(new Vector3(0, -0.12, 0)), fov: 0.6 }, 0.05);
  await stage.say(known);
  await stage.say(told);
  lens.cut(portrait(brother, { yaw: 0.25, far: 1.4, fov: 0.5 }), 0.03);
  await stage.say(again);
  lens.cut(all);
  lens.glide({ eye: all.eye.add(way.scale(0.25)), at: all.at, fov: 0.98 }, 9000);
  const order: readonly NightChoice[] = motherLeft ? ['mother', 'sister'] : ['sister', 'mother'];
  const eyes = { mother: spot(mother.eyes), sister: spot(sister.eyes) };
  const night = await stage.ask(order.map(id => ({ id, label: NIGHT.choices[id] })), 'sides', 'Qui sauves-tu ?', leaning => {
    const toward = order[leaning];
    if (!toward) return;
    // Il se tourne vers elle, et la main au-dessus de l'autre descend.
    brother.look(eyes[toward]);
    lens.glide({ eye: all.eye.add(way.scale(0.25)), at: Vector3.Lerp(all.at, eyes[toward], 0.34), fov: 0.92 }, 900);
    sound.play('move', { volume: 0.6, rate: 0.7 });
  });
  answers.night = night;
  brother.look(eyes[night]);
  await stage.wait(420);
  sound.loop('p-heart', 0, 200);
  stage.pace = 1;
  sound.loop('p-wind', 0.5, 300);
  // Il fait un pas dans la pièce : ses bras y vont partout.
  void stage.over(700, k => Vector3.LerpToRef(near, near.add(way.scale(2.1)), k * k * (3 - 2 * k), giant.root.position));
  if (night === 'mother') await saveMother(stage, armOf, over);
  else await saveSister(stage, armOf, over);

  // Son dernier mot.
  await stage.wait(500);
  stage.house.setCut([]);
  giant.look(null);
  const last = spot(giant.eyes);
  const facing = heading(giant.root.rotation.y);
  lens.cut({ eye: last.add(facing.scale(2.7)).addInPlaceFromFloats(0, -0.7, 0), at: last.add(new Vector3(0, -0.12, 0)), fov: 0.6 }, 0.04);
  await stage.wait(500);
  await stage.say(verdict(answers.meal, night));
  await stage.wait(400);
  sound.play('p-crown', { volume: 0.9 });
  // Il s'en va dans la nuit, et on ne voit plus que lui, puis plus rien.
  const gone = post.position.subtract(way.scale(9));
  const start = giant.root.position.clone();
  sister.setEnabled(false);
  void stage.over(5200, k => {
    Vector3.LerpToRef(start, gone, k, giant.root.position);
    giant.root.rotation.y = back + Math.PI * Math.min(1, k * 5);
  });
  lens.cut({ eye: his.position.add(way.scale(2.3)).addInPlaceFromFloats(0, 1.1, 0), at: his.position.subtract(way.scale(3)).addInPlaceFromFloats(0, 2.4, 0), fov: 0.92 });
  for (let i = 0; i < 3; i++) {
    sound.play('p-step', { volume: 0.8 - i * 0.22 });
    lens.shake(0.3 - i * 0.09);
    if (i === 1) ui.curtain(1, 2600);
    await stage.wait(1300);
  }
  sound.silence(1200);
  await stage.wait(1400);
}

type Arms = Record<NightChoice, 'left' | 'right'>;
type Points = Record<NightChoice, Vector3>;

/** Il pare le coup qui tombait sur leur mère. Derrière lui, le géant tient déjà la petite. */
async function saveMother(stage: Stage, arms: Arms, over: Points): Promise<void> {
  const { cast: { brother, sister, mother }, sound, lens, giant, impacts, tempo } = stage;
  const theirs = stage.mark('nightMother');
  const his = stage.mark('nightBrother');
  const guard = Vector3.Lerp(theirs.position, his.position, 0.26);
  const away = Math.atan2(his.position.x - theirs.position.x, his.position.z - theirs.position.z);
  lens.cut({ eye: Vector3.Lerp(theirs.position, his.position, -0.9).addInPlaceFromFloats(0, 1.5, 0), at: guard.add(new Vector3(0, 1.9, 0)), fov: 0.85 });
  await stage.walk('brother', guard, { clip: 'Running_A', speed: 1.35, then: 'Garde' });
  await stage.turn('brother', away, 120);
  const blade = guard.add(new Vector3(0, 2.55, 0));
  giant.arm(true);
  brother.hold('Parade', 0, 60);
  const from = over.mother.clone();
  await stage.over(300, k => giant.reach(arms.mother, Vector3.Lerp(from, blade, k * k), 1));
  sound.play('parry');
  sound.play('perfect', { volume: 0.7 });
  impacts.burst('steel', blade);
  tempo.hitStop(140);
  lens.shake(0.7);
  lens.punch(1);
  await stage.over(420, k => brother.hold('Parade', k * 0.42));
  brother.play('Garde', { loop: true, fadeMs: 260 });
  brother.feel('anger', 100);
  mother.feel('fear', 0);
  await stage.over(700, k => giant.reach(arms.mother, Vector3.Lerp(blade, from, k), 1 - k * 0.6));

  // Il se retourne trop tard.
  const palm = lifted(stage);
  sister.play('Jump_Idle', { loop: true, fadeMs: 200 });
  sister.feel('fear', 0);
  sister.root.position.copyFrom(palm);
  sister.root.rotation.y = giant.root.rotation.y;
  giant.reach(arms.sister, palm.add(new Vector3(0, 1.1, 0)), 1);
  sound.play('p-grab');
  await stage.turn('brother', palm, 260);
  brother.feel('fear', 200);
  brother.look(spot(sister.eyes));
  mother.look(spot(sister.eyes));
  sister.look(spot(brother.eyes));
  lens.cut(shoulder(brother, sister, { side: 0.75, back: 1.7, up: 0.1, fov: 0.78 }), 0.06);
  await stage.wait(1500);
  lens.cut(portrait(sister, { yaw: 0.2, far: 1.5, fov: 0.54, up: -0.12 }), 0.04);
  sister.feel('grief', 500);
  await stage.wait(700);
  await stage.say(NIGHT.asked);
  sister.feel('smile', 900);
  await stage.wait(1300);
}

/** Il serre sa sœur contre lui et lui cache les yeux. On ne voit rien, on entend. Puis on la lui prend. */
async function saveSister(stage: Stage, arms: Arms, over: Points): Promise<void> {
  const { cast: { brother, sister, mother }, ui, sound, lens, giant, flow } = stage;
  const hers = stage.mark('nightSister');
  const his = stage.mark('nightBrother');
  const theirs = stage.mark('nightMother');
  const to = his.position.subtract(hers.position);
  to.y = 0;
  to.normalize();
  const beside = hers.position.add(to.scale(0.5));
  lens.cut({ eye: hers.position.subtract(to.scale(2.2)).addInPlaceFromFloats(0, 1.35, 0), at: hers.position.add(new Vector3(0, 1.4, 0)), fov: 0.8 });
  await stage.walk('brother', beside, { clip: 'Running_A', speed: 1.35, then: 'Idle' });
  brother.give(null);
  sister.look(null);
  brother.look(spot(sister.head));
  sister.root.rotation.y = Math.atan2(to.x, to.z);
  brother.root.rotation.y = Math.atan2(-to.x, -to.z);
  sister.sleep(true);
  stage.rustle(1);
  stage.house.setCut(['south']);
  brother.feel('grief', 300);
  // Une main dans son dos, l'autre sur ses yeux.
  const chest = spot(sister.chest);
  const eyes = spot(sister.eyes);
  stage.reach('brother', 'left', chest.subtract(to.scale(0.2)), 320);
  stage.reach('brother', 'right', eyes.add(to.scale(0.1)), 320);
  stage.reach('sister', 'left', spot(brother.chest), 360);
  stage.reach('sister', 'right', spot(brother.chest).addInPlaceFromFloats(0, -0.3, 0), 360);
  const side = new Vector3(-to.z, 0, to.x);
  // On se met de son côté à elle : leur mère est dans notre dos, hors du cadre, et elle y reste.
  const clear = Vector3.Dot(theirs.position.subtract(hers.position), side) > 0 ? 1 : -1;
  lens.cut({ eye: eyes.add(side.scale(1.75 * clear)).addInPlace(to.scale(0.25)).addInPlaceFromFloats(0, 0.28, 0), at: eyes.add(to.scale(0.22)).addInPlaceFromFloats(0, 0.16, 0), fov: 0.62 }, 0.05);
  await stage.wait(1500);
  const from = over.mother.clone();
  void stage.over(380, k => giant.reach(arms.mother, Vector3.Lerp(from, theirs.position, k * k), 1));
  await stage.wait(340);
  sound.play('p-fall');
  lens.shake(1);
  ui.curtain(1, 0);
  sound.loop('p-wind', 0, 60);
  mother.setEnabled(false);
  await stage.wait(1500);
  giant.reach(arms.mother, from, 0);
  sister.sleep(false);
  sister.feel('fear', 0);
  sister.look(spot(brother.eyes));
  sound.loop('p-wind', 0.35, 900);
  ui.curtain(0, 700);
  await stage.wait(1100);

  // Une main énorme se referme sur la petite.
  const palm = hers.position.clone();
  giant.reach(arms.sister, palm.add(new Vector3(0, 2.2, 0)).subtractInPlace(to.scale(0.35)), 1);
  sound.play('p-grab');
  lens.shake(0.5);
  sister.play('Jump_Idle', { loop: true, fadeMs: 160 });
  brother.play('Interact', { fadeMs: 200 });
  brother.feel('fear', 100);
  stage.reach('brother', 'left', null, 160);
  stage.reach('sister', 'right', null, 160);
  const hands = new Vector3();
  const start = sister.root.position.clone();
  const high = start.add(new Vector3(0, 1.5, 0)).subtractInPlace(to.scale(1.1));
  const meet = (k: number) => {
    Vector3.LerpToRef(start, high, 0.34 + 0.36 * k, sister.root.position);
    // Leurs mains se tiennent à mi-chemin.
    Vector3.LerpToRef(spot(brother.chest), spot(sister.chest), 0.56, hands);
    hands.y += 0.16;
    giant.reach(arms.sister, sister.root.position.add(new Vector3(0, 1.75, 0)).subtractInPlace(to.scale(0.3)), 1);
    stage.reach('brother', 'right', hands, 0);
    stage.reach('sister', 'left', hands, 0);
  };
  await stage.over(420, () => meet(0));
  stage.house.setCut([]);
  lens.cut(shoulder(brother, sister, { side: 0.5 * clear, back: 0.62, up: 0.08, fov: 0.7 }), 0.03);
  let waiting = true;
  void flow.until(() => {
    if (waiting) meet(0);
    return !waiting;
  });
  await stage.say(NIGHT.held);
  ui.prompt('act', 'Tenir bon');
  stage.house.setCut(['south']);
  lens.cut({ eye: Vector3.Lerp(spot(brother.eyes), spot(sister.eyes), 0.5).addInPlace(side.scale(2.1 * clear)), at: Vector3.Lerp(spot(brother.eyes), spot(sister.eyes), 0.5).addInPlaceFromFloats(0, -0.1, 0), fov: 0.74 }, 0.05);
  const stop = sound.play('p-slip', { volume: 0.8 });
  const began = flow.now;
  const before = stage.presses;
  waiting = false;
  await flow.until(() => {
    const kept = Math.min(GRIP.most, (stage.presses - before) * GRIP.perPress);
    const k = Math.min(1, (flow.now - began) / (GRIP.ms + kept));
    meet(k);
    return k >= 1;
  });
  ui.prompt(null);
  stop(60);
  // Ses doigts glissent.
  sound.play('p-tap', { volume: 0.5, rate: 0.7 });
  stage.reach('brother', 'right', spot(brother.chest).subtractInPlace(to.scale(0.75)).addInPlaceFromFloats(0, 0.45, 0), 1);
  stage.reach('sister', 'left', spot(brother.eyes), 1);
  const slip = sister.root.position.clone();
  await stage.over(1300, k => {
    Vector3.LerpToRef(slip, lifted(stage), k * k * (3 - 2 * k), sister.root.position);
    giant.reach(arms.sister, sister.root.position.add(new Vector3(0, 1.6, 0)), 1);
  });
  lens.cut(portrait(brother, { yaw: 0.3 * clear, far: 1.6, fov: 0.56 }), 0.04);
  brother.feel('grief', 400);
  await stage.wait(1700);
  stage.reach('brother', 'right', null, 700);
}

/** Contre lui, à hauteur de poitrine : là où il l'emporte. */
function lifted(stage: Stage): Vector3 {
  const { root } = stage.giant;
  const at = ahead({ position: root.position, facing: root.rotation.y }, 1.95, 0.25);
  at.y = 2.35;
  return at;
}
