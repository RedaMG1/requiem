import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { BOSS_CLIPS } from '../../scene/bossMoves';
import { CHOICE, question, SIDES, verdict, type NightChoice } from '../script';
import { heading, spot } from '../shots';
import { BEDSIDE } from './evening';
import { ahead, type Orbit, type Stage, type Turning } from '../stage';

/** Vitesse des corps quand tout ralentit, et ce qu'il faut au frère pour courir quand même. */
const STILL = 0.2, THROUGH = 2.1;
/** Assez près pour la prendre par le bras : c'est là que le choix est fait. */
const REACHED = 1.55;
/** Temps que ses doigts mettent à glisser. Chaque appui le retient un peu, mais jamais assez. */
const GRIP = { ms: 4200, perPress: 150, most: 1500 };

/** Le Veilleur repose la question du repas. Cette fois, il faut courir vers l'une ou vers l'autre. */
export async function choice(stage: Stage): Promise<void> {
  const { cast: { brother, sister, mother }, ui, sound, lens, giant, answers } = stage;
  stage.set({ mood: 'night', shutters: 1, roof: 1, people: ['brother', 'sister', 'mother'], giant: true });
  const post = stage.mark('nightWatcher');
  const hers = stage.mark('nightSister');
  const theirs = stage.mark('nightMother');
  // Le combat l'a poussé vers le mur tombé, entre elles et le géant.
  const his = { ...stage.mark('nightBrother'), position: stage.mark('nightBrother').position.add(new Vector3(0, 0, -0.9)) };
  const middle = Vector3.Center(hers.position, theirs.position);
  /** Vers elles, le géant dans son dos. */
  const back = Math.atan2(middle.x - his.position.x, middle.z - his.position.z);
  stage.place('brother', { position: his.position, facing: back + Math.PI }, 'Idle');
  stage.place('sister', hers, 'Idle');
  stage.place('mother', theirs, 'Idle');
  brother.give('broken');
  for (const one of [brother, sister, mother]) one.feel('fear', 0);
  const way = heading(back);
  const near = his.position.subtract(way.scale(4.4));
  giant.root.position.copyFrom(near);
  giant.root.rotation.set(0, back, 0);
  giant.play(BOSS_CLIPS.idle, { loop: true, fadeMs: 0 });
  giant.crack(0.25);
  // Mains nues : une sur chacune.
  giant.arm(false);
  giant.update(0, 0);
  const mask = spot(giant.eyes);
  for (const one of [brother, sister, mother]) one.look(mask);
  sound.loop('p-wind', 0.4, 400);
  stage.lantern(BEDSIDE, false);

  // Un bras sur chacune.
  const apart = hers.position.subtract(theirs.position).normalize().scaleInPlace(1.5);
  const over = { mother: theirs.position.subtract(apart).addInPlaceFromFloats(0, 6.6, 0), sister: hers.position.add(apart).addInPlaceFromFloats(0, 6.4, 0) };
  const across = heading(back + Math.PI / 2);
  /** Leur mère est du côté de la main gauche du géant, donc à gauche de l'image. */
  const motherLeft = Vector3.Dot(theirs.position.subtract(hers.position), across) > 0;
  const armOf = { mother: motherLeft ? 'left' : 'right', sister: motherLeft ? 'right' : 'left' } as const;
  giant.look(Vector3.Lerp(mask, middle, 0.5));
  void stage.wait(700).then(() => stage.over(1700, k => {
    const amount = k * k * (3 - 2 * k) * 0.92;
    giant.reach(armOf.mother, over.mother, amount);
    giant.reach(armOf.sister, over.sister, amount);
  })).catch(() => {});

  // Dans son dos : le géant devant lui, et ses deux bras qui passent au-dessus.
  const eye = stage.orbit(brother, { yaw: back + Math.PI, far: 2.7, side: 0.9, up: 1.35, ahead: 2.6, lift: 4.1, fov: 1 });
  ui.curtain(0, 300);
  sound.play('p-grab', { volume: 0.7, rate: 0.8 });
  sound.play('p-crown');
  sound.loop('p-hearth', 0.4, 300);
  await stage.wait(1700);
  // Il se retourne, et la caméra tourne avec lui : elles sont là, chacune sous une main.
  brother.look(null);
  stage.rustle(0.7);
  void stage.turn('brother', back, 900);
  await eye.to({ yaw: back, far: 2, side: 0.35, up: 2.65, ahead: 3.2, lift: 1.7, fov: 0.98 }, 1300);
  const toward = (who: typeof mother) => back + 0.45 * Math.sign(Vector3.Dot(who.root.position.subtract(his.position), across));
  brother.look(spot(mother.eyes));
  mother.look(spot(brother.eyes));
  void eye.to({ yaw: toward(mother), fov: 0.86 }, 700);
  await stage.talk(CHOICE.mother, { gaze: false });
  brother.look(spot(sister.eyes));
  sister.look(spot(brother.eyes));
  void eye.to({ yaw: toward(sister) }, 800);
  await stage.talk(CHOICE.sister, { gaze: false });

  // Le son se coupe. Tout ralentit.
  sound.play('p-hush');
  await stage.wait(620);
  sound.silence(30);
  stage.pace = STILL;
  for (const one of [sister, mother]) one.look(mask);
  brother.look(null);
  void eye.to({ yaw: back, fov: 0.98 }, 1600);
  await stage.wait(420);
  sound.loop('p-heart', 0.75, 200);
  // Il lui parle dans le dos.
  for (const asked of question(answers.meal)) {
    lens.shake(0.12);
    await stage.say(asked);
  }

  // À lui de courir.
  stage.free('torn', { ms: 700, yaw: back - Math.PI, pitch: 0.16, far: 2.1, pace: THROUGH, shun: { x: near.x, z: near.z, radius: 2 } });
  const places = { mother: theirs.position, sister: hers.position };
  const order: readonly NightChoice[] = motherLeft ? ['mother', 'sister'] : ['sister', 'mother'];
  const lowered = new Vector3();
  let chosen = false;
  void stage.wait(9000).then(() => (chosen ? undefined : stage.talk(CHOICE.slow))).catch(() => {});
  const night = await stage.choose(order.map(id => ({ id, label: SIDES[id], where: places[id] })), 'Vers qui cours-tu ?', REACHED, (leaning, share) => {
    // La main au-dessus de l'autre descend à mesure qu'il s'éloigne d'elle.
    for (const [i, id] of order.entries()) {
      Vector3.LerpToRef(over[id], places[id], leaning >= 0 && i !== leaning ? share * 0.34 : 0, lowered);
      giant.reach(armOf[id], lowered, 0.92);
    }
    sound.loop('p-heart', 0.75 + 0.25 * share, 120);
  });
  chosen = true;
  // S'il parlait encore, il se tait.
  stage.nudge();
  answers.night = night;
  stage.take();
  sound.loop('p-heart', 0, 200);
  stage.pace = 1;
  sound.loop('p-wind', 0.5, 300);
  // Il fait un pas dans la pièce : ses bras y vont partout.
  void stage.over(700, k => Vector3.LerpToRef(near, near.add(way.scale(2.5)), k * k * (3 - 2 * k), giant.root.position));
  if (night === 'mother') await saveMother(stage, armOf, over);
  else await saveSister(stage, armOf, over);

  // Son dernier mot, de tout en haut.
  const { root } = brother, facing = Math.atan2(giant.root.position.x - root.position.x, giant.root.position.z - root.position.z);
  giant.look(spot(brother.eyes));
  brother.look(spot(giant.eyes));
  void stage.turn('brother', facing, 500);
  // Du côté où ni l'âtre ni la poutre tombée ne cachent le masque.
  const last = stage.orbit(brother, { yaw: facing, far: 2.5, side: night === 'mother' ? -0.95 : 0.95, up: 1.3, ahead: 2.4, lift: 3.7, fov: 0.92 }, 900);
  await stage.wait(1100);
  await stage.say(verdict(answers.meal, night));
  await stage.wait(400);
  sound.play('p-crown', { volume: 0.9 });
  // Il s'en va dans la nuit avec elle, et on ne voit plus que lui, puis plus rien.
  const gone = post.position.subtract(way.scale(9));
  const start = giant.root.position.clone();
  giant.look(null);
  void stage.over(5200, k => {
    Vector3.LerpToRef(start, gone, k, giant.root.position);
    giant.root.rotation.y = back + Math.PI * Math.min(1, k * 5);
    sister.root.position.copyFrom(lifted(stage));
    sister.root.rotation.y = giant.root.rotation.y;
  });
  void last.to({ lift: 2.3, far: 2.9 }, 3000);
  stage.slump('brother', 0.55, 2600);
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
/** Vers où regarder pour voir ce point depuis lui. */
const course = (from: Vector3, to: Vector3) => Math.atan2(to.x - from.x, to.z - from.z);
/** Dans son dos pendant qu'il court. */
const CHASE: Omit<Orbit, 'yaw'> = { far: 2.6, side: 0.7, up: 2.3, ahead: 2.6, lift: 1.7, fov: 0.95 };

/** Il pare le coup qui tombait sur leur mère. Derrière lui, le géant tient déjà la petite. */
async function saveMother(stage: Stage, arms: Arms, over: Points): Promise<void> {
  const { cast: { brother, sister, mother }, sound, lens, giant, impacts, tempo } = stage;
  const theirs = stage.mark('nightMother');
  const away = course(theirs.position, giant.root.position);
  const guard = theirs.position.add(heading(away).scaleInPlace(1.15));
  const eye: Turning = stage.orbit(brother, { yaw: course(brother.root.position, theirs.position), ...CHASE }, 300);
  await stage.walk('brother', guard, { clip: 'Running_A', speed: 1.35, then: 'Garde' });
  // Il se met entre elle et lui, et la caméra passe derrière eux deux.
  void eye.to({ yaw: away, far: 2.7, side: -1.6, up: 1.75, lift: 2.8, ahead: 2.6 }, 420);
  // Il la repousse derrière lui.
  const stood = mother.root.position.clone(), behind = new Vector3(3.1, 0, 2.75);
  mother.play('Hit_A', { fadeMs: 90 });
  void stage.over(420, k => Vector3.LerpToRef(stood, behind, 1 - (1 - k) ** 2, mother.root.position)).then(() => mother.play('Idle', { loop: true, fadeMs: 300 }), () => {});
  await stage.turn('brother', away, 200);
  const blade = guard.add(heading(away).scaleInPlace(0.25)).addInPlaceFromFloats(0, 2.55, 0);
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
  void stage.over(700, k => giant.reach(arms.mother, Vector3.Lerp(blade, from, k), 1 - k * 0.6));
  await stage.talk(CHOICE.notMe, { gaze: false });

  // Il lève les yeux trop tard.
  const palm = lifted(stage);
  sister.play('Jump_Idle', { loop: true, fadeMs: 200 });
  sister.feel('fear', 0);
  const start = sister.root.position.clone();
  sound.play('p-grab');
  const seen = course(brother.root.position, palm);
  void eye.to({ yaw: seen, far: 2.5, side: -1.5, up: 1.8, ahead: 2.4, lift: 2.5, fov: 0.8 }, 1000);
  void stage.turn('brother', seen, 420);
  await stage.over(620, k => {
    const t = k * k * (3 - 2 * k);
    Vector3.LerpToRef(start, palm, t, sister.root.position);
    sister.root.rotation.y = giant.root.rotation.y;
    giant.reach(arms.sister, sister.root.position.add(new Vector3(0, 1.1, 0)), 1);
  });
  brother.feel('fear', 200);
  brother.look(spot(sister.eyes));
  mother.look(spot(sister.eyes));
  sister.look(spot(brother.eyes));
  await stage.wait(1300);
  sister.feel('grief', 500);
  void eye.to({ far: 2.2, fov: 0.68 }, 4200);
  await stage.talk(CHOICE.asked, { gaze: false });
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
  // Dans son dos : leur mère est derrière la caméra, et elle y reste.
  const inward = Math.atan2(-to.x, -to.z);
  const eye: Turning = stage.orbit(brother, { yaw: course(brother.root.position, hers.position), ...CHASE }, 300);
  void eye.to({ yaw: inward + 0.7, far: 2.2, side: 0.4, up: 2.1, ahead: 1.6, lift: 1.55, fov: 0.8 }, 900);
  await stage.walk('brother', beside, { clip: 'Running_A', speed: 1.35, then: 'Idle' });
  brother.give(null);
  sister.look(null);
  brother.look(spot(sister.head));
  sister.root.rotation.y = Math.atan2(to.x, to.z);
  brother.root.rotation.y = inward;
  sister.sleep(true);
  stage.rustle(1);
  brother.feel('grief', 300);
  stage.slump('brother', 0.3, 500);
  // Une main dans son dos, l'autre sur ses yeux.
  const chest = spot(sister.chest);
  const eyes = spot(sister.eyes);
  stage.reach('brother', 'left', chest.subtract(to.scale(0.2)), 320);
  stage.reach('brother', 'right', eyes.add(to.scale(0.1)), 320);
  stage.reach('sister', 'left', spot(brother.chest), 360);
  stage.reach('sister', 'right', spot(brother.chest).addInPlaceFromFloats(0, -0.3, 0), 360);
  void eye.to({ far: 1.9 }, 3700);
  await stage.wait(500);
  await stage.talk(CHOICE.eyes, { gaze: false });
  await stage.wait(300);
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
  stage.slump('brother', 0, 1);
  sound.loop('p-wind', 0.35, 900);
  ui.curtain(0, 700);
  await stage.wait(700);
  await stage.talk(CHOICE.silent, { gaze: false });
  await stage.wait(700);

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
  void eye.to({ yaw: inward + 0.6, far: 2, side: 0.5, up: 1.75, ahead: 1.5, lift: 2.35, fov: 0.86 }, 700);
  await stage.over(420, () => meet(0));
  let waiting = true;
  void flow.until(() => {
    if (waiting) meet(0);
    return !waiting;
  });
  await stage.talk(CHOICE.held, { gaze: false });
  ui.prompt('act', 'Tenir bon');
  void eye.to({ far: 2.3, lift: 2.5 }, 3800);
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
  // Ses doigts glissent, et il se retourne vers là où on l'emporte.
  sound.play('p-tap', { volume: 0.5, rate: 0.7 });
  const slip = sister.root.position.clone(), end = lifted(stage), seen = course(brother.root.position, end);
  stage.reach('brother', 'right', end.add(new Vector3(0, 0.6, 0)), 700);
  stage.reach('sister', 'left', spot(brother.eyes), 1);
  void stage.turn('brother', seen, 1200);
  void eye.to({ yaw: seen, far: 2.4, side: 0.9, up: 1.9, ahead: 2.4, lift: 2.3, fov: 0.86 }, 1300);
  await stage.over(1300, k => {
    Vector3.LerpToRef(slip, end, k * k * (3 - 2 * k), sister.root.position);
    giant.reach(arms.sister, sister.root.position.add(new Vector3(0, 1.6, 0)), 1);
  });
  brother.feel('grief', 400);
  brother.look(spot(sister.eyes));
  await stage.wait(1500);
  stage.reach('brother', 'right', null, 900);
}

/** Contre lui, à hauteur de poitrine : là où il l'emporte. */
function lifted(stage: Stage): Vector3 {
  const { root } = stage.giant;
  const at = ahead({ position: root.position, facing: root.rotation.y }, 1.95, 0.25);
  at.y = 2.35;
  return at;
}
