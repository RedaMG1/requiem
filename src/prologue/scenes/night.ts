import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { BOSS_ATTACKS } from '../../data/boss';
import { BOSS_CLIPS, BOSS_MOVES, COUPERET } from '../../scene/bossMoves';
import { WAVE_TRAVEL_MS } from '../../scene/clipSync';
import type { Assault, Corner, Fighter } from '../duel';
import { wrap } from '../../map/smooth';
import { DOOR, ROOM } from '../house/layout';
import type { Frame } from '../lens';
import { frameOf, spot } from '../shots';
import { NIGHT } from '../script';
import { BEDSIDE, layDown } from './evening';
import { ahead, type Stage } from '../stage';

const CLASH = ['parry'] as const;
const at = (id: 'slash' | 'chain' | 'wave', i = 0) => BOSS_ATTACKS[id].hits[i]!.at;
const EDGE: Pick<Assault, 'clash' | 'dust' | 'whip' | 'reach'> = { clash: CLASH, dust: 'steel', whip: 'swingHeavy', reach: 5.2 };
/** Les vrais coups du Veilleur, au même rythme que dans la nef : ce qu'on apprend ici servira là-bas. */
export const ROUNDS: readonly Assault[] = [
  { ...EDGE, windup: 'windupSlash', whole: BOSS_MOVES.slash, blows: [{ at: at('slash') + 200, accepts: ['parry', 'dodge'] }] },
  { ...EDGE, reach: 6.5, windup: 'windupWave', whole: BOSS_MOVES.wave, blows: [{ at: at('wave') + 150, accepts: ['jump'], travel: WAVE_TRAVEL_MS }] },
  {
    ...EDGE, windup: 'windupChain', whole: BOSS_MOVES.chain,
    blows: [0, 1, 2].map(i => ({ at: at('chain', i) + 120, accepts: ['parry', 'dodge'] as const })),
  },
];
/** Le dernier : il vient de très haut, et il est long à venir. */
export const LAST: Assault = { ...EDGE, windup: 'enrage', whole: COUPERET, blows: [{ at: 1750, accepts: ['parry', 'dodge'] }] };
/** Il encaisse, mais ne tombe pas : c'est le choix qui doit l'arrêter, pas ce combat. */
const WOUND = 0.2;
const LEFT = 0.14;
/** Ce que ses coups font au Veilleur : presque rien. */
const SCRATCH = 0.018;

/** Endormi à table, vu de derrière son épaule : la bougie devant lui. */
const DOZE = frameOf([-3.3, 2.2, 0.85], [0.35, 1.32, -0.95], 0.8);

/** La nuit : il se lève dans le noir, le toit s'arrache, puis un combat que l'on ne gagne pas. */
export async function night(stage: Stage): Promise<void> {
  const { cast: { brother, sister, mother }, ui, sound, lens, house, giant } = stage;
  stage.set({ mood: 'evening', shutters: 1, candle: 0.75, people: ['brother', 'sister', 'mother'] });
  // Il s'est endormi à table, en veillant.
  stage.place('brother', 'tableBrother', 'Sit_Chair_Idle', { seated: true });
  layDown(stage);
  mother.setEnabled(false);
  stage.lantern(BEDSIDE, false);
  brother.sleep(true);
  doze(stage);

  sound.loop('p-hearth', 0.16, 900);
  sound.loop('p-crickets', 0.5, 900);
  lens.cut(DOZE, 0.05);
  ui.curtain(0, 1300);
  ui.place('La nuit');
  await stage.wait(3000);
  sound.play('snuff', { volume: 0.8 });
  await stage.over(420, k => house.setCandle(0.75 * (1 - k)));
  await stage.wait(900);
  // Les grillons se taisent.
  sound.loop('p-crickets', 0, 60);
  sound.loop('p-hearth', 0, 500);
  await stage.wait(700);
  ui.curtain(1, 500);
  await stage.wait(1500);

  // Plus tard. Le noir, et trois lames de lune.
  stage.set({ mood: 'night', shutters: 1, people: ['brother', 'sister', 'mother'] });
  stage.place('brother', 'tableBrother', 'Sit_Chair_Idle', { seated: true });
  layDown(stage);
  stage.place('mother', 'nightMother', 'Idle');
  brother.sleep(true);
  doze(stage);
  lens.cut(DOZE, 0.04);
  ui.curtain(0, 500);
  await stage.wait(1300);
  // Quelque chose a craqué. Il se réveille d'un coup.
  sound.play('p-creak', { volume: 0.7 });
  await stage.wait(260);
  brother.sleep(false);
  sound.play('p-gasp');
  stage.slump('brother', 0, 380);
  for (const hand of ['left', 'right'] as const) stage.reach('brother', hand, null, 420);
  brother.feel('fear', 260);
  await stage.wait(1500);

  // Il se lève, et va voir.
  sound.play('p-chair', { volume: 0.6 });
  await stage.rise(ahead(stage.mark('tableBrother'), -0.35, -0.95));
  brother.look(null);
  stage.free('house', { ms: 900, pace: 0.75 });
  ui.goal('Va jusqu’à la porte');
  const door = { position: new Vector3(DOOR.x, 0, -ROOM.z + 0.62), facing: Math.PI };
  sister.sleep(false);
  await Promise.all([stage.talk(NIGHT.awake), stage.arrive(door.position, 1.15, 'Vérifier la porte')]);
  stage.take();
  const eye = stage.orbit(brother, { yaw: door.facing - 0.35, far: 2.1, side: 0.75, up: 2.05, ahead: 1.6, lift: 1.7, fov: 0.86 }, 800);
  await stage.walk('brother', door.position, { speed: 0.6, facing: door.facing });
  brother.play('Interact', { fadeMs: 260 });
  sound.play('p-shutter', { volume: 0.35, rate: 1.2 });
  await stage.wait(700);
  await stage.talk(NIGHT.door, { gaze: false });

  // Un pas, puis un autre. Ça ne vient pas de la porte.
  const above = ahead(stage.mark('nightBrother'), 0.6).addInPlaceFromFloats(0, 6.5, 0);
  for (const near of [0.5, 0.75]) {
    sound.play('p-step', { volume: near, rate: 0.93 });
    lens.shake(near * 0.6);
    dust(stage, 3);
    await stage.wait(near < 0.6 ? 700 : 300);
    for (const one of [brother, sister, mother]) one.look(above);
  }
  // Il se retourne vers la pièce : leur mère est debout, dans le noir.
  void stage.turn('brother', Math.atan2(-door.position.x * 0.4, 2.6), 700);
  void eye.to({ yaw: 0.12, far: 1.0, side: 0.55, up: 2.35, ahead: 2.6, lift: 1.9 }, 1100);
  await stage.wait(900);
  await stage.talk(NIGHT.candle);
  sound.play('p-creak', { volume: 0.9 });
  const post = stage.mark('nightWatcher');
  await stage.wait(500);

  // Le toit part avec le mur, et lui recule jusqu'au milieu de la pièce.
  const his = stage.mark('nightBrother');
  giant.setEnabled(true);
  giant.root.position.copyFrom(post.position);
  giant.root.rotation.set(0, post.facing, 0);
  giant.play(BOSS_CLIPS.idle, { loop: true, fadeMs: 0 });
  giant.update(0, 0);
  const mask = spot(giant.eyes);
  for (const one of [brother, sister, mother]) one.look(mask);
  sound.play('p-roof');
  sound.loop('p-wind', 0.55, 2600);
  brother.play('Running_A', { loop: true, fadeMs: 90 });
  stage.rustle(1);
  const from = brother.root.position.clone(), turned = brother.root.rotation.y;
  void stage.over(950, k => {
    const t = 1 - (1 - k) ** 2;
    Vector3.LerpToRef(from, his.position, t, brother.root.position);
    brother.root.rotation.y = turned + wrap(his.facing - turned) * t;
  }).then(() => brother.play('Idle', { loop: true, fadeMs: 320 }), () => {});
  // D'en bas, dans son dos : ce qui s'ouvre au-dessus de lui.
  const heart = Vector3.Lerp(his.position, post.position, 0.3);
  lens.glide({ eye: ahead(his, -1.9, 0.6).addInPlaceFromFloats(0, 1.05, 0), at: heart.add(new Vector3(0, 5.2, 0)), fov: 1.02 }, 900);
  // Elle a sauté du lit.
  void stage.wait(1000).then(() => {
    stage.place('sister', 'nightSister', 'Idle');
    for (const one of [sister, mother]) { one.feel('fear', 0); one.look(mask); }
  }, () => {});
  void stage.over(3100, k => {
    if (k < 0.85) lens.shake(0.055);
  });
  for (const share of [0.12, 0.3, 0.55]) void stage.wait(3300 * share).then(() => dust(stage, 6), () => {});
  await stage.over(3300, k => house.tearRoof(k));
  // Le silence retombe. Puis le masque, les yeux clos, très haut au-dessus de lui.
  await stage.wait(500);
  lens.glide({ eye: ahead(his, -2.5, -0.85).addInPlaceFromFloats(0, 1.5, 0), at: Vector3.Lerp(his.position, mask, 0.75).addInPlaceFromFloats(0, 0.55, 0), fov: 0.84 }, 2600);
  await stage.wait(2900);
  sound.play('p-whisper', { volume: 0.5, rate: 0.8 });
  await stage.wait(1700);

  await fight(stage);
}

async function fight(stage: Stage): Promise<void> {
  const { cast: { brother, sister, mother }, ui, sound, lens, giant, duel, flow, tempo, impacts, props } = stage;
  const home = stage.mark('nightBrother');
  const post = stage.mark('nightWatcher');
  const his = stage.corner('brother', home.position, 'Garde');
  const its = watcherCorner(stage);
  const way = post.position.subtract(home.position).normalize();
  const right = new Vector3(-way.z, 0, way.x);
  /** Bas, derrière lui : la silhouette entière du Veilleur, et assez de lui pour lire ses gestes. */
  const wide = { eye: home.position.subtract(way.scale(4.1)).addInPlace(right.scale(1.5)).addInPlaceFromFloats(0, 2.1, 0), at: home.position.add(way.scale(3.4)).addInPlaceFromFloats(0, 2.75, 0), fov: 0.95 };
  /** Il lève sa lame : le cadre se renverse pour la suivre, sans perdre le frère. */
  const tall = { eye: home.position.subtract(way.scale(4.3)).addInPlace(right.scale(1.5)).addInPlaceFromFloats(0, 1.45, 0), at: home.position.add(way.scale(3.4)).addInPlaceFromFloats(0, 3.75, 0), fov: 1.08 };
  const lookUp = ({ whole }: Assault, late = 0) => {
    if (whole?.high !== undefined) void stage.wait(whole.high + late).then(() => lens.glide(tall, 520), () => {});
  };

  brother.give('sword');
  sound.play('p-draw');
  brother.play('Garde', { loop: true, fadeMs: 260 });
  brother.feel('anger', 400);
  void stage.turn('brother', post.position, 200);
  lens.glide(wide, 1100);
  sound.loop('music1', 0.42, 1600);
  sound.loop('p-hearth', 0.45, 1200);
  let own = 1, foe = 1;
  ui.vitals(own, foe);
  ui.pads(true);
  const watch = () => {
    const eyes = spot(giant.eyes);
    for (const one of [brother, sister, mother]) one.look(eyes);
    giant.look(spot(brother.eyes));
  };
  watch();
  await stage.wait(900);

  for (const [i, round] of ROUNDS.entries()) {
    // Elle lui crie de garder les yeux ouverts, juste avant le plus dur.
    if (i === ROUNDS.length - 1) {
      void stage.talk(NIGHT.fight, { gaze: false }).catch(() => {});
      await stage.wait(700);
    }
    duel.start(its, his, round, result => {
      if (round.blows[result.id]!.travel) impacts.burst('dust', home.position, 1);
      if (result.outcome !== 'hit') return;
      own = Math.max(LEFT, own - WOUND);
      ui.vitals(own, foe);
    });
    lookUp(round, 120);
    if (round.blows[0]!.travel) void stage.wait(round.blows[0]!.at - WAVE_TRAVEL_MS).then(() => {
      sound.play('slam');
      lens.shake(0.7);
      impacts.burst('ash', post.position.subtract(way.scale(5)), 0.9);
    }, () => {});
    await flow.until(() => duel.idle);
    watch();
    lens.glide(wide, 600);
    await stage.wait(180);

    // À lui de frapper.
    await stage.act('Frapper');
    await strike(stage, his, post.position, last => {
      // Il le sent à peine : un frisson, et sa lame qui bouge.
      if (last) giant.play(BOSS_CLIPS.hit, { fadeMs: 70 });
      giant.shove(way.x * 3 + right.x * (last ? -3 : 3), way.z * 3 + right.z * (last ? -3 : 3));
      foe -= SCRATCH / 2;
      ui.vitals(own, foe);
    });
    if (i === ROUNDS.length - 1) giant.crack(0.25);
    giant.play(BOSS_CLIPS.idle, { loop: true, fadeMs: 300 });
    lens.glide(wide, 520);
    await stage.wait(420);
  }

  // Le dernier coup. Bien paré ou non, c'est l'épée qui cède.
  sound.loop('music1', 0.6, 500);
  ui.prompt('parry', 'Parer');
  let met = false;
  for (let turn = 0; turn < 3 && !met; turn++) {
    const sure = turn === 2;
    lens.glide(wide, 300);
    lookUp(LAST, 300);
    duel.start(its, his, { ...LAST, sure }, result => {
      if (result.outcome === 'dodged') return;
      met = true;
      if (result.outcome === 'parried') return;
      own = LEFT;
      ui.vitals(own, foe);
    });
    await flow.until(() => met || duel.idle);
  }
  ui.prompt(null);
  sound.silence(80);
  sound.play('p-break');
  const guard = spot(brother.rightHand).add(new Vector3(0, 0.45, 0));
  impacts.burst('steel', guard);
  brother.give('broken');
  props.shard(guard, way.scale(-1));
  tempo.slowMo(0.16, 850);
  lens.shake(0.8);
  lens.punch(1);
  // Par-dessus son épaule : la lame part en deux, et le masque au-dessus ne bouge pas.
  const face = spot(brother.eyes);
  const over: Frame = { eye: face.subtract(way.scale(1.5)).addInPlace(right.scale(1.05)).addInPlaceFromFloats(0, -0.35, 0), at: Vector3.Lerp(guard, face, 0.35).addInPlace(way.scale(1.2)).addInPlaceFromFloats(0, 0.5, 0), fov: 0.95 };
  lens.cut(over);
  await stage.wait(420);
  duel.stop();
  its.fighter.play(BOSS_CLIPS.idle, { loop: true, fadeMs: 700 });
  brother.play('Hit_B', { fadeMs: 60 });
  brother.feel('fear', 200);
  const fall = home.position.subtract(way.scale(1.5));
  // Elle recule avec lui.
  lens.glide({ eye: over.eye.subtract(way.scale(1.35)).addInPlace(right.scale(0.35)), at: over.at.subtract(way.scale(1.1)).addInPlace(right.scale(-0.3)), fov: 0.95 }, 620);
  void stage.over(620, k => Vector3.LerpToRef(home.position, fall, 1 - (1 - k) ** 2, brother.root.position));
  ui.pads(false);
  ui.vitals(null);
  await stage.wait(900);
  brother.play('Idle', { loop: true, fadeMs: 420 });
  sound.loop('p-wind', 0.4, 900);
  sound.loop('p-panting', 0.9, 300);
  brother.look(spot(brother.rightHand).add(new Vector3(0, 0.3, 0)));
  // Il regarde ce qui lui reste dans la main. Le Veilleur n'a pas bougé.
  stage.slump('brother', 0.25, 900);
  await stage.wait(1300);
  brother.look(spot(giant.eyes));
  await stage.wait(1100);
}

/** Il s'est endormi sur la table, en veillant. */
function doze(stage: Stage): void {
  const seat = stage.mark('tableBrother');
  stage.slump('brother', 0.9, 0);
  for (const [side, left] of [['left', -0.12], ['right', 0.16]] as const) {
    const hand = ahead(seat, 0.74, left);
    hand.y = 1.18;
    stage.reach('brother', side, hand, 0);
  }
}

/** On le suit dans son dos quand il attaque : un pas à droite, deux et demi en arrière. */
const SIDE = 1.55, BACK = 2.55;

/** Il court, frappe deux fois, et recule en trébuchant. */
async function strike(stage: Stage, { fighter, home, idle }: Corner, foe: Vector3, onHit: (last: boolean) => void): Promise<void> {
  const { sound, impacts, lens, tempo } = stage;
  const { root } = fighter;
  const way = foe.subtract(home).normalize();
  const right = new Vector3(-way.z, 0, way.x);
  // Elle court derrière lui, et le laisse filer d'un pas : on voit la lame, et le géant au-dessus.
  const ground = home.clone();
  lens.follow(out => {
    out.eye.set(ground.x + right.x * SIDE - way.x * BACK, ground.y + 1.75, ground.z + right.z * SIDE - way.z * BACK);
    out.at.set(ground.x + way.x * 1.7, ground.y + 2.15, ground.z + way.z * 1.7);
    out.fov = 0.92;
  }, 260);
  const goal = Vector3.Lerp(foe, home, 3.85 / Vector3.Distance(foe, home));
  const HITS = [560, 800];
  let landed = 0, drawn = 0, before = 0;
  stage.rustle(0.7);
  let steps = 0;
  await stage.over(1650, k => {
    const t = k * 1650;
    fighter.hold('Assaut', t / 1000, 90);
    if (t < 520 && t > steps * 170) sound.play(steps++ % 2 ? 'p-stone1' : 'p-stone3', { volume: 1.6 });
    const go = Math.min(1, t / 520), back = Math.max(0, Math.min(1, (t - 1080) / 470));
    Vector3.LerpToRef(home, goal, go * go * (3 - 2 * go) * (1 - back * back * (3 - 2 * back)), root.position);
    Vector3.LerpToRef(ground, root.position, 1 - Math.exp((before - t) / 95), ground);
    before = t;
    ground.y = home.y;
    if (back > 0 && back < 1) root.position.y += 0.28 * Math.sin(Math.PI * back);
    if (drawn < HITS.length && t >= HITS[drawn]! - 150) {
      drawn++;
      fighter.streak?.(300);
    }
    if (landed < HITS.length && t >= HITS[landed]!) {
      landed++;
      // Là où la lame touche la robe, du côté de la caméra.
      const point = root.position.add(way.scale(1.3)).addInPlace(right.scale(0.55));
      point.y = 1.45 + 0.35 * landed;
      impacts.burst('steel', point, 0.8);
      impacts.burst('flash', point);
      sound.play(landed === 1 ? 'slash' : 'strike', { volume: 0.75 });
      tempo.hitStop(55);
      lens.shake(0.22);
      onHit(landed === HITS.length);
    }
  });
  root.position.copyFrom(home);
  sound.play('p-stone2', { volume: 1.8, rate: 0.85 });
  fighter.play(idle, { loop: true, fadeMs: 220 });
}

/** Le Veilleur, à sa place derrière le mur tombé. */
export function watcherCorner(stage: Stage): Corner {
  const { giant } = stage;
  const fighter: Fighter = {
    root: giant.root, chest: giant.chest,
    play: (clip, options) => giant.play(clip, options),
    hold: (clip, seconds, fadeMs) => giant.hold(clip, seconds, fadeMs),
    bend: (weight, lean, torso) => giant.bend(weight, lean, torso),
    streak: ms => stage.streaks.start('watcher', ms),
  };
  return { fighter, home: stage.mark('nightWatcher').position.clone(), idle: BOSS_CLIPS.idle };
}

/** La poussière tombe des poutres. */
function dust(stage: Stage, count: number): void {
  const { position } = stage.mark('nightBrother');
  const point = new Vector3();
  for (let i = 0; i < count; i++) {
    const turn = i * 2.4;
    point.set(position.x + Math.cos(turn) * (0.8 + i * 0.35), 3.6, position.z + Math.sin(turn) * (0.8 + i * 0.35));
    stage.impacts.burst('dust', point, 0.7);
  }
}
