import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Combat, CombatEvent, Command } from '../core/combat';
import { HERO_IDS, type ActorId, type DefenseKind, type HeroId } from '../core/types';
import { BOSS_ATTACKS, HITS_EVERYONE, type BossAttackId } from '../data/boss';
import { candlesLit } from './candles';
import { BOSS_CLIPS, BOSS_MOVES, LUNGE, REBOUND_SEC, wholeSecond } from './bossMoves';
import { actAt, blowsOf, CHOP, clipSecond, counterOf, counterTogether, roughly, SHORT_BLADE, strikeOf, swingsOf, torsoAt, track, WHOLE, wholeSwings, type Choreography, type Move, type Swing, type Torso } from './choreography';
import { burstAt, reboundAt, strikeAt, WAVE_TRAVEL_MS, weightAt, weightOver } from './clipSync';
import type { SceneRig } from './engine';

export interface Director {
  /** À appeler après avoir fait avancer le combat, avec le temps de jeu écoulé. */
  update(dtMs: number): void;
  dispose(): void;
}

/** Danse des lames : place autour du boss pour chaque coup. */
const DANCE: readonly { x: number; z: number }[] = [{ x: -0.5, z: 3.9 }, { x: 2.5, z: 3 }, { x: 0.3, z: 3.9 }, { x: 1.3, z: 3.5 }];
/** Elle fait un tour sur elle-même avant ce coup-là. */
const DANCE_SPIN = 2;
const DANCE_PROFILE_MS = 330;
/** Elle quitte le boss d'un bond : départ et retombée, en ms après le dernier coup. */
const DANCE_LEAVE = { from: 430, to: 830, high: 0.75 };

const DEFENSE: Record<DefenseKind, { clip: string; ms: number; speed: number }> = {
  parry: { clip: 'Block_Hit', ms: 420, speed: 1.6 },
  dodge: { clip: 'Dodge_Backward', ms: 480, speed: 0.95 },
  jump: { clip: 'Jump_Full_Short', ms: 640, speed: 1.75 },
};

/** Les gestes que la Duelliste emprunte tiennent l'épée tout autrement : son bras a besoin d'un peu plus de temps pour y passer. */
const BORROWED_FADE_MS = 85;
/** Ses gestes à elle portent déjà leur flexion et leur cambrure. */
const PARRY = { clip: 'Parade', ms: 420 };
const DODGE = { clip: 'Esquive', ms: 480, speed: 1 };

/** Distance entre un héros et le boss. */
const HERO_REACH = 3.35;
/** Un adversaire plus petit se frappe de plus près : mètres gagnés pour une taille réduite à rien. */
const SMALL_CLOSER = 2.2;
/** Le bélier repousse le boss de cette distance, en mètres. */
const RAM_PUSH = 0.9;
/** Une lame parée repousse le boss. */
const REBOUND_PUSH = 0.55;
/** Vitesses les plus vives d'un corps qui se fléchit ou se penche, par ms. */
const CROUCH_RATE = 0.012;
const LEAN_RATE = 0.008;
/** Et d'un buste qui se tourne. */
const TWIST_RATE = 0.014;
/** Montée d'un bond, puis d'un recul sous un coup. */
const DODGE_RISE_MS = 130;
const RECOIL_RISE_MS = 110;
/** On regarde le boss tomber avant de changer de plan. */
const FINALE_MS = 950;

const ease = (t: number) => t * t * (3 - 2 * t);
const clamp = (t: number) => Math.min(1, Math.max(0, t));

interface Script {
  startedAt: number;
  ms: number;
  frame(tMs: number): void;
}

interface Volley {
  target: HeroId;
  slams: number[];
  /** Poids du corps à chaque impact. */
  full: number[];
  isGroup: boolean[];
  /** Sa proie est tombée : il lâche son geste à cet instant, et n'achève que l'onde qui restait à venir. */
  quitAt: number;
  slamAlone: number;
  startedAt: number;
  parriedAt: number;
}

/** Traduit les événements du combat en gestes, déplacements et cadrages. */
export function createDirector(rig: SceneRig, combat: Combat, reduced: () => boolean): Director {
  const scripts = new Map<ActorId, Script>();
  const teamMax = HERO_IDS.reduce((sum, id) => sum + combat.state.heroes[id].maxHp, 0);
  /** Attaque du boss en cours : ses coups restants peuvent être annulés. */
  let volley: Volley | null = null;
  let steps = 0;
  /** Le temps du combat s'arrête au coup fatal. Les gestes, eux, doivent finir. */
  let overtime = 0;
  const now = () => combat.now + overtime;
  /** Coups du héros en train de frapper, pour savoir de quel côté le boss les prend. */
  const swings = new Map<HeroId, { startedAt: number; blows: readonly Swing[] }>();
  /** Dernier plan, une fois le boss tombé. */
  let finaleAt = Infinity;

  const actor = (id: ActorId) => rig.actors[id];
  /** Distance en moins face à un adversaire plus petit que le Veilleur. */
  const closer = () => (1 - rig.stature) * SMALL_CLOSER;
  const run = (id: ActorId, ms: number, frame: Script['frame']) => {
    scripts.set(id, { startedAt: now(), ms, frame });
    // Même geste que le précédent, une seconde parade par exemple : il repart en fondu.
    actor(id).renew();
  };
  const standing = (id: ActorId) => id === 'boss' || combat.state.heroes[id].hp > 0;
  const shake = (power: number) => reduced() || rig.camera.shake(power);

  const idleOf = (id: ActorId) => {
    if (id === 'boss') return BOSS_CLIPS.idle;
    if (id === 'colossus') return combat.state.guarding ? 'Blocking' : '2H_Melee_Idle';
    return id === 'duelist' ? 'Garde' : 'Idle';
  };
  const kneeling = (id: ActorId) => id === 'boss' && combat.state.boss.broken;
  const rest = (id: ActorId) => {
    if (!standing(id) || kneeling(id)) return;
    if (actor(id).clip !== idleOf(id)) actor(id).play(idleOf(id), { loop: true, fadeMs: 220 });
  };
  const place = (id: ActorId, position: Vector3) => actor(id).root.position.copyFrom(position);
  /** Posture voulue. Le corps la rejoint à une vitesse humaine : aucun geste ne le redresse d'un coup. */
  const postures = Object.fromEntries((['boss', ...HERO_IDS] as const).map(id => [id, { crouch: 0, lean: 0, roll: 0, twist: 0, arch: 0 }])) as Record<ActorId, { crouch: number; lean: number; roll: number } & Torso>;
  const torso: Torso = { twist: 0, arch: 0 };
  const STRAIGHT: Readonly<Torso> = { twist: 0, arch: 0 };
  /** Fléchit et incline le corps, et tourne le buste. */
  const bend = (id: ActorId, crouch: number, lean: number, roll = 0, { twist, arch } = STRAIGHT) => {
    const posture = postures[id];
    posture.crouch = crouch;
    posture.lean = lean;
    posture.roll = roll;
    posture.twist = twist;
    posture.arch = arch;
  };
  const settlePostures = (dtMs: number) => {
    const reach = (from: number, to: number, rate: number) => from + Math.min(rate * dtMs, Math.max(-rate * dtMs, to - from));
    for (const id of Object.keys(postures) as ActorId[]) {
      const { crouch, lean, roll, twist, arch } = postures[id];
      const body = actor(id);
      const { rotation } = body.root;
      body.crouch = reach(body.crouch, crouch, CROUCH_RATE);
      body.twist = reach(body.twist, twist, TWIST_RATE);
      body.arch = reach(body.arch, arch, TWIST_RATE);
      rotation.x = reach(rotation.x, lean, LEAN_RATE);
      rotation.z = reach(rotation.z, roll, LEAN_RATE);
    }
  };
  /** Écart avec sa place au début d'un geste, qui s'efface pendant ses premiers instants. */
  const driftOf = (id: ActorId) => {
    const offset = actor(id).root.position.subtract(rig.homes[id]);
    return (tMs: number) => offset.scale(1 - ease(clamp(tMs / 140)));
  };
  const face = (id: ActorId, turn: number) => {
    actor(id).root.rotation.y = rig.facing(id) + turn;
  };
  const settle = (id: ActorId) => {
    // Il s'est relevé pour laisser éclater sa colère : brisé, il retombe.
    if (kneeling(id) && actor(id).clip !== BOSS_CLIPS.break && actor(id).clip !== BOSS_CLIPS.broken) return kneel(1900);
    place(id, rig.homes[id]);
    face(id, 0);
    bend(id, 0, 0);
    if (kneeling(id) && actor(id).clip === BOSS_CLIPS.break) actor(id).play(BOSS_CLIPS.broken, { loop: true, fadeMs: 400 });
    rest(id);
  };
  /** Le boss s'effondre, en revenant à sa place s'il s'en était éloigné. */
  const kneel = (ms: number) => {
    const from = actor('boss').root.position.clone();
    actor('boss').play(BOSS_CLIPS.break, { fadeMs: 160 });
    bend('boss', 0, 0);
    run('boss', ms, t => place('boss', Vector3.Lerp(from, rig.homes.boss, ease(clamp(t / 620)))));
  };
  /** Ramène un personnage à sa place en douceur, d'où qu'il soit. */
  const goHome = (id: ActorId, ms: number) => {
    const { root } = actor(id);
    const from = root.position.clone();
    // Au plus court, même au milieu d'une pirouette.
    const turn = Math.atan2(Math.sin(root.rotation.y - rig.facing(id)), Math.cos(root.rotation.y - rig.facing(id)));
    bend(id, 0, 0);
    run(id, ms, t => {
      const p = ease(clamp(t / ms));
      place(id, Vector3.Lerp(from, rig.homes[id], p));
      face(id, turn * (1 - p));
    });
  };

  const gesture = (id: ActorId, move: Move, elapsed: number, impact: number, back = 0) => {
    actor(id).setClipTime(move.clip, clipSecond(move, elapsed, impact, back));
    return weightAt(elapsed, impact);
  };

  /** Le frère n'est pas la Duelliste : les mêmes attaques, sans la danse. */
  const rough = rig.lead === 'brother';
  /** Joue une mise en scène, face au boss là où il se trouve, ou là où il recule de `knocked`. */
  const perform = (id: HeroId, written: Choreography, end: number, knocked = 0) => {
    const scene = rough && id === 'duelist' ? roughly(written) : written;
    const home = rig.homes[id];
    const drift = driftOf(id);
    const goal = actor('boss').root.position.add(new Vector3(scene.offset, 0, scene.range - knocked - closer()));
    const blows = scene.acts.filter(act => 'move' in act);
    swings.set(id, { startedAt: now(), blows: blowsOf(scene) });
    let shown = 0;
    let act = 0;
    run(id, end, t => {
      for (let next = scene.shots[shown]; next && next.at <= t; next = scene.shots[++shown]) {
        if (next.ms > 0) rig.camera.blend(next.shot, id, next.ms);
        else rig.camera.cut(next.shot, id);
      }
      const { clip, seconds, from } = actAt(t, scene.acts);
      if (from !== act) actor(id).renew();
      act = from;
      actor(id).setClipTime(clip, seconds);
      const position = Vector3.Lerp(home, goal, track(t, scene.reach)).addInPlace(drift(t));
      position.x += track(t, scene.side);
      position.z += track(t, scene.recoil);
      // S'il était encore en l'air, il finit de retomber.
      position.y += track(t, scene.high);
      place(id, position);
      face(id, track(t, scene.turn));
      bend(id, track(t, scene.crouch), track(t, scene.lean), 0, torsoAt(t, blows, torso));
    });
  };

  const dance = (impacts: readonly number[], end: number) => {
    const home = rig.homes.duelist;
    const center = actor('boss').root.position.clone();
    const spots = DANCE.map(({ x, z }) => center.add(new Vector3(x * (1 - closer() * 0.2), 0, z * (1 - closer() * 0.2) - (rough ? SHORT_BLADE * 0.8 : 0))));
    const last = impacts.at(-1)!;
    const [spinFrom, spinTo] = [impacts[DANCE_SPIN - 1]! + 90, impacts[DANCE_SPIN]!];
    swings.set('duelist', { startedAt: now(), blows: wholeSwings('ultimate', impacts) });
    let profile = false;
    run('duelist', end, t => {
      // Elle part de sa place : de profil seulement quand elle entre dans ce plan.
      if (!profile && t >= DANCE_PROFILE_MS) {
        profile = true;
        rig.camera.cut('ultimate', 'duelist');
      }
      actor('duelist').setClipTime(WHOLE.ultimate.clip, t / 1000);
      const { index, elapsed, impact } = strikeAt(t, impacts);
      const from = index === 0 ? home : spots[index - 1]!;
      const dash = ease(clamp(elapsed / (impact * 0.72)));
      const position = Vector3.Lerp(from, spots[index]!, dash);
      // Le dernier coup tombe d'un bond, et un autre la ramène.
      if (index === DANCE.length - 1) position.y = (rough ? 1.3 : 2.3) * Math.sin(Math.PI * clamp(elapsed / impact));
      const flight = clamp((t - last - DANCE_LEAVE.from) / (DANCE_LEAVE.to - DANCE_LEAVE.from));
      const leave = ease(flight);
      if (flight > 0) {
        Vector3.LerpToRef(position, home, leave, position);
        position.y += DANCE_LEAVE.high * Math.sin(Math.PI * flight);
      }
      place('duelist', position);
      const turnAt = (i: number) => (i < 0 ? 0 : -Math.atan2(center.x - spots[i]!.x, spots[i]!.z - center.z));
      const spin = rough ? 0 : Math.PI * 2 * ease(clamp((t - spinFrom) / (spinTo - spinFrom)));
      face('duelist', (turnAt(index - 1) + (turnAt(index) - turnAt(index - 1)) * dash) * (1 - leave) + spin);
      bend('duelist', 0, 0);
    });
  };

  const quake = (impact: number, end: number) => {
    const home = rig.homes.colossus;
    const goal = actor('boss').root.position.add(new Vector3(0.6, 0, HERO_REACH + 0.5 - closer()));
    const takeoff = impact * 0.5;
    let landing = false;
    const blows = [{ move: { ...CHOP, whip: 0.45, wind: 620 }, impact }];
    swings.set('colossus', { startedAt: now(), blows: swingsOf(blows) });
    rig.camera.cut('ultimate', 'colossus');
    run('colossus', end, t => {
      const weight = gesture('colossus', { ...CHOP, follow: 0.3 }, t, impact);
      const flight = clamp((t - takeoff) / (impact - takeoff));
      if (!landing && t > takeoff + 60) {
        landing = true;
        rig.camera.cut('impact', 'boss');
      }
      const leave = ease(clamp((t - impact - 500) / (end - impact - 500)));
      const position = Vector3.Lerp(home, goal, ease(flight) * (1 - leave));
      position.y = 3.1 * Math.sin(Math.PI * flight);
      place('colossus', position);
      // Il se ramasse avant de sauter, et s'écrase à l'arrivée.
      const gather = Math.sin(Math.PI * clamp(t / takeoff)) * 0.4;
      bend('colossus', Math.max(gather, weight * 0.9), weight * 0.3 - 0.12 * Math.sin(Math.PI * flight), 0, torsoAt(t, blows, torso));
    });
  };

  const requiem = (impact: number, end: number) => {
    const home = rig.homes.mage;
    let wide = false;
    const blows = [{ move: { clip: 'Spellcast_Raise', contact: 1.25, whip: 0.4, wind: 900 }, impact }];
    swings.set('mage', { startedAt: now(), blows: swingsOf(blows) });
    rig.camera.cut('ultimate', 'mage');
    run('mage', end, t => {
      gesture('mage', { clip: 'Spellcast_Raise', contact: 1.25, follow: 0.6 }, t, impact);
      const float = ease(clamp(t / 700)) * (1 - ease(clamp((t - impact - 250) / 700)));
      place('mage', home.add(new Vector3(0, 1.05 * float, 0)));
      bend('mage', 0, 0, 0, torsoAt(t, blows, torso));
      if (wide || t < impact * 0.36) return;
      wide = true;
      rig.camera.cut('requiem', 'boss');
    });
  };

  /** Dernier ordre donné, pour doser la réaction du boss. */
  let lastCommand: Command['type'] = 'attack';
  const heroAction = (id: HeroId, command: Command, impacts: readonly number[], end: number) => {
    const impact = impacts[0]!;
    lastCommand = command.type;
    if (command.type === 'ultimate') {
      if (id === 'duelist') return dance(impacts, end);
      return id === 'colossus' ? quake(impact, end) : requiem(impact, end);
    }
    if (command.type === 'attack' || command.type === 'skill') return perform(id, strikeOf(id, command.type, impacts, end), end);
    actor(id).play(command.type === 'guard' ? 'Blocking' : 'Use_Item', { fadeMs: 160, speed: command.type === 'guard' ? 1 : 1.4, loop: command.type === 'guard' });
    run(id, end, () => {});
  };

  const bossAttack = (attack: BossAttackId, targets: readonly HeroId[]) => {
    const { hits } = BOSS_ATTACKS[attack];
    const everyone = hits.every(h => HITS_EVERYONE[h.kind]);
    const target = everyone ? 'duelist' : targets[0]!;
    rig.gaze.boss = everyone ? null : target;
    const current: Volley = {
      target,
      // La lame s'abat avant que l'onde n'atteigne les héros.
      slams: hits.map(h => (h.kind === 'wave' ? h.at - WAVE_TRAVEL_MS : h.at)),
      full: hits.map(() => 1),
      isGroup: hits.map(h => HITS_EVERYONE[h.kind]),
      quitAt: Infinity,
      slamAlone: Infinity,
      startedAt: combat.now,
      parriedAt: Infinity,
    };
    volley = current;
    rig.camera.blend('bossTurn', target, 480);

    const move = BOSS_MOVES[attack];
    /** Les coups tels que prévus : annulés, ils ne changent rien à ceux qui restent. */
    const planned = [...current.slams];
    const home = rig.homes.boss;
    // Il joue parfois deux fois de suite, avant d'avoir regagné sa place.
    const from = actor('boss').root.position.clone();
    const prey = rig.homes[target];
    const goal = attack === 'wave' ? home : new Vector3(prey.x * 0.95, 0, prey.z - move.reach * rig.stature);
    let left = false, high = move.high ?? Infinity;
    bend('boss', 0, 0);
    run('boss', planned.at(-1)! + 900, t => {
      const rebound = reboundAt(now() - current.parriedAt);
      const alone = t - (current.slamAlone - BOSS_MOVES.wave.contacts[0]! * 1000);
      if ((t >= high && t < current.quitAt) || (alone >= 0 && high < Infinity)) {
        high = Infinity;
        rig.camera.blend('bossHigh', target, 420);
      }
      if (alone >= 0) actor('boss').setClipTime(BOSS_MOVES.wave.clip, alone / 1000, 180);
      else if (t < current.quitAt) actor('boss').setClipTime(move.clip, Math.max(0, wholeSecond(t, planned, move) - rebound * REBOUND_SEC), 140);
      else if (!left) {
        left = true;
        actor('boss').play(BOSS_CLIPS.idle, { loop: true, fadeMs: 420 });
      }
      const weight = weightOver(t, current.slams, current.full) * (1 - rebound);
      const last = current.slams.at(-1)!;
      const arrive = Math.min(1, t / (planned[0]! * 0.7));
      const leave = Math.min(1, Math.max(0, (t - last - 260) / 600));
      const position = leave > 0 ? Vector3.Lerp(goal, home, ease(leave)) : Vector3.Lerp(from, goal, ease(arrive));
      // Il se jette dans chaque coup, et une parade le renvoie en arrière.
      position.z += (weight * LUNGE - rebound * REBOUND_PUSH) * rig.stature;
      place('boss', position);
      torso.twist = 0;
      torso.arch = -rebound * 0.14;
      bend('boss', 0, -rebound * 0.06, 0, torso);
    });
  };

  /** Cible à terre : les coups d'arme restants n'auront pas lieu, on ne les joue pas. */
  const cancelStrikes = (current: Volley) => {
    const elapsed = combat.now - current.startedAt;
    const keep = current.slams.map((at, i) => at <= elapsed || current.isGroup[i]!);
    if (keep.every(Boolean)) return;
    const landed = current.slams.filter(at => at <= elapsed).at(-1) ?? 0;
    current.slams.splice(0, current.slams.length, ...current.slams.filter((_, i) => keep[i]));
    current.full = current.full.filter((_, i) => keep[i]);
    current.isGroup = current.isGroup.filter((_, i) => keep[i]);
    // La lame finit sa course, puis il revient en garde. S'il lui reste une onde, il la lève à temps.
    current.quitAt = Math.max(elapsed, landed + 260);
    const next = current.slams.find(at => at > elapsed);
    if (next !== undefined) current.slamAlone = next;
  };

  /** La lame en travers, elle attend le choc ; il descend ensuite dans son bras et dans ses jambes. */
  const parry = (struck: boolean) => {
    const drift = driftOf('duelist');
    run('duelist', PARRY.ms, t => {
      actor('duelist').setClipTime(PARRY.clip, struck ? t / 1000 : 0, 60);
      place('duelist', rig.homes.duelist.add(drift(t)).add(new Vector3(0, 0, struck ? 0.22 * burstAt(t, 70, PARRY.ms) : 0)));
      bend('duelist', 0, 0);
    });
  };

  const defend = (id: HeroId, kind: DefenseKind, group: boolean) => {
    if (id === 'duelist' && kind === 'parry') return parry(false);
    const own = id === 'duelist' && kind === 'dodge';
    const { clip, ms, speed } = own ? DODGE : DEFENSE[kind];
    const home = rig.homes[id];
    // On esquive tantôt à gauche, tantôt à droite, sauf face à un coup qui balaie toute la nef.
    const side = kind === 'dodge' && !group ? (steps++ % 2 ? 1 : -1) : 0;
    actor(id).play(clip, { fadeMs: id === 'duelist' && !own ? BORROWED_FADE_MS : 45, speed });
    const drift = driftOf(id);
    run(id, ms, t => {
      const arc = Math.sin(Math.PI * Math.min(1, t / ms));
      const start = home.add(drift(t));
      if (kind === 'dodge') {
        // Départ vif, retour plus lent.
        const burst = burstAt(t, DODGE_RISE_MS, ms);
        place(id, start.add(new Vector3(1.35 * side * burst, 0, (side ? 0.5 : 1.5) * burst)));
        if (own) bend(id, 0, 0, 0.1 * side * burst);
        else bend(id, 0.35 * burst, -0.18 * burst, 0.2 * side * burst);
      } else if (kind === 'jump') {
        place(id, start.add(new Vector3(0, 1.4 * arc, 0)));
        bend(id, 0, 0);
      } else {
        place(id, start.add(new Vector3(0, 0, 0.16 * arc)));
        bend(id, 0.3 * arc, 0.08 * arc);
      }
    });
  };

  /** Côté vers lequel ce coup tourne le boss : 1 vers sa gauche, −1 vers sa droite. Il fait face au héros, donc à l'envers de lui. */
  const sideOf = (by: HeroId) => {
    const swing = swings.get(by);
    const landed = swing?.blows.filter(({ impact }) => impact <= now() - swing.startedAt + 40).at(-1);
    return landed?.side ? -landed.side : 0;
  };
  /** Buste du boss sous le choc : il part avec la lame, puis revient. */
  const reel = (t: number, power: number, side: number): Torso => {
    const jolt = burstAt(t, 70, 480);
    torso.twist = 0.62 * power * side * jolt;
    torso.arch = -0.34 * power * jolt;
    return torso;
  };

  /** Sa robe et ses manches prennent le choc avec lui, dans le sens de la lame. */
  const ruffle = (power: number, side = 0) => rig.costumes.boss.shove?.(side * 5 * power, -6 * power);
  /** Coup au milieu d'une série : il encaisse sur place, et reste à portée du suivant. */
  const flinch = (amount: number, push: number, side: number) => {
    const from = actor('boss').root.position.clone();
    const power = Math.min(0.7, 0.18 + amount / 320);
    actor('boss').play(amount >= 60 ? BOSS_CLIPS.heavy : BOSS_CLIPS.hit, { fadeMs: 60 });
    run('boss', 4000, t => {
      place('boss', from.add(new Vector3(0, 0, -push * ease(clamp(t / 240)) - power * burstAt(t, 60, 360))));
      bend('boss', 0, -0.2 * power * burstAt(t, 70, 420), 0, reel(t, power, side));
    });
  };

  const stagger = (amount: number, counter: boolean, side: number) => {
    // Il recule sous le choc, puis reprend sa place s'il s'était avancé.
    const from = actor('boss').root.position.clone();
    const back = counter ? 680 : 560;
    const power = Math.min(1.1, 0.25 + amount / 260);
    if (kneeling('boss')) {
      return run('boss', 520, t => {
        const p = clamp(t / 320);
        place('boss', rig.homes.boss.add(new Vector3(0, 0, -0.4 * power * Math.sin(Math.PI * p))));
        bend('boss', 0, 0, 0, reel(t, power * 0.6, side));
      });
    }
    actor('boss').play(amount >= 100 ? BOSS_CLIPS.heavy : BOSS_CLIPS.hit, { fadeMs: 60 });
    run('boss', back, t => {
      const p = clamp(t / back);
      place('boss', Vector3.Lerp(from, rig.homes.boss, ease(p)).add(new Vector3(0, 0, -power * Math.sin(Math.PI * p))));
      bend('boss', 0, -0.16 * power * Math.sin(Math.PI * Math.sqrt(p)), 0, reel(t, power, side));
    });
  };

  const react = (event: CombatEvent) => {
    switch (event.type) {
      case 'turn':
        volley = null;
        if (event.actor === 'boss') return;
        if (!combat.state.boss.broken) rig.gaze.boss = event.actor;
        return rig.camera.blend('heroMenu', event.actor, 750);
      case 'heroAction':
        return heroAction(event.hero, event.command, event.impactsMs, event.endMs);
      case 'bossAttack':
        lastCommand = 'attack';
        rest('colossus');
        return bossAttack(event.attack, event.targets);
      case 'press': {
        if (event.result === 'locked' || event.result === 'late') return;
        for (const id of event.heroes) defend(id, event.kind, event.heroes.length > 1);
        return;
      }
      case 'hitResolved': {
        if (event.result.outcome === 'parried') {
          if (volley && volley.parriedAt !== now()) {
            volley.parriedAt = now();
            ruffle(0.7);
          }
          if (event.hero === 'duelist') parry(true);
        }
        if (event.damage === 0) return;
        const home = rig.homes[event.hero];
        shake(0.7);
        if (standing(event.hero)) {
          actor(event.hero).play('Hit_A', { fadeMs: event.hero === 'duelist' ? BORROWED_FADE_MS : 40, speed: 1.3 });
          const drift = driftOf(event.hero);
          run(event.hero, 480, t => {
            const arc = burstAt(t, RECOIL_RISE_MS, 480);
            place(event.hero, home.add(drift(t)).add(new Vector3(0, 0, 0.65 * arc)));
            bend(event.hero, 0.4 * arc, -0.22 * arc);
          });
        }
        return;
      }
      case 'down':
        rig.gaze[event.hero] = null;
        goHome(event.hero, 220);
        actor(event.hero).play('Death_A', { fadeMs: 60 });
        if (volley?.target === event.hero) cancelStrikes(volley);
        return;
      case 'revived':
        rig.gaze[event.hero] = 'boss';
        actor(event.hero).play('Lie_StandUp', { fadeMs: 80, speed: 2 });
        return void run(event.hero, 1150, () => {});
      case 'counter': {
        const { heroes, by, impactsMs, endMs } = event;
        rig.gaze.boss = heroes.length > 1 ? null : heroes[0]!;
        // Sa lame repart en arrière, et il reste déséquilibré, à portée, jusqu'aux coups.
        const from = actor('boss').root.position.clone();
        actor('boss').play(BOSS_CLIPS.thrown, { fadeMs: 90 });
        bend('boss', 0, 0);
        run('boss', 4000, t => place('boss', from.add(new Vector3(0, 0, -REBOUND_PUSH * burstAt(Math.min(t, 160), 160, 320)))));
        if (heroes.length === 1) return perform(heroes[0]!, counterOf(heroes[0]!, impactsMs, endMs), endMs, REBOUND_PUSH);
        rig.camera.blend('together', 'boss', 300);
        return by.forEach((id, i) => perform(id, counterTogether(id, impactsMs[i]!, endMs), endMs, REBOUND_PUSH));
      }
      case 'bossDamaged':
        if (combat.state.boss.hp === 0) return;
        ruffle(Math.min(1, 0.35 + event.amount / 260), sideOf(event.by));
        if (event.last || kneeling('boss')) return stagger(event.amount, event.counter, sideOf(event.by));
        return flinch(event.amount, event.by === 'colossus' && lastCommand === 'skill' && !event.counter ? RAM_PUSH : 0, sideOf(event.by));
      case 'enrage':
        rig.gaze.boss = null;
        rig.camera.blend('enrage', 'boss', 700);
        actor('boss').play(BOSS_CLIPS.rage, { fadeMs: 260 });
        return void run('boss', event.endMs, t => {
          rig.costumes.boss.setCracks(Math.min(1, Math.max(0, (t - 900) / 700)));
        });
      case 'broken':
        rig.gaze.boss = null;
        rig.camera.blend('broken', 'boss', 640);
        return kneel(event.endMs);
      case 'recovered':
        rig.gaze.boss = 'duelist';
        rig.camera.blend('bossTurn', 'duelist', 700);
        actor('boss').play(BOSS_CLIPS.rise, { fadeMs: 120, speed: 1.1 });
        return void run('boss', event.endMs, () => {});
      case 'victory':
        rig.gaze.boss = null;
        rig.crown.snuff();
        rig.setDawn(1);
        scripts.delete('boss');
        for (const id of HERO_IDS) {
          if (!standing(id)) continue;
          actor(id).play(idleOf(id), { loop: true, fadeMs: 520 });
          goHome(id, 760);
        }
        bend('boss', 0, 0);
        actor('boss').play(BOSS_CLIPS.death, { fadeMs: 120 });
        finaleAt = now() + FINALE_MS;
        return;
      case 'defeat':
        rig.gaze.boss = null;
        goHome('boss', 1100);
        return rig.camera.blend('title', 'boss', 1800);
    }
  };

  const refreshCandles = () => {
    const hp = HERO_IDS.reduce((sum, id) => sum + combat.state.heroes[id].hp, 0);
    rig.candles.setLit(candlesLit(hp, teamMax));
  };

  rig.costumes.boss.setCracks(combat.state.boss.enraged ? 1 : 0);
  const off = combat.on(event => {
    react(event);
    refreshCandles();
  });

  return {
    update(dtMs) {
      const { status } = combat.state;
      if (status === 'victory' || status === 'defeat') overtime += dtMs;
      if (now() >= finaleAt) {
        finaleAt = Infinity;
        rig.camera.cut('endFar', 'boss');
        rig.camera.blend('end', 'boss', 3600);
      }
      for (const [id, script] of [...scripts]) {
        const t = now() - script.startedAt;
        if (t < script.ms) {
          script.frame(t);
          continue;
        }
        scripts.delete(id);
        settle(id);
      }
      settlePostures(dtMs);
    },
    dispose: off,
  };
}
