import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Combat, CombatEvent, Command } from '../core/combat';
import { HERO_IDS, type ActorId, type DefenseKind, type HeroId } from '../core/types';
import { BOSS_ATTACKS, type BossAttackId } from '../data/boss';
import { candlesLit } from './candles';
import { clipTimeAt, strikeAt, travelAt, WAVE_TRAVEL_MS } from './clipSync';
import type { SceneRig } from './engine';

export interface Director {
  /** À appeler après avoir fait avancer le combat. */
  update(): void;
  dispose(): void;
}

interface Move {
  clip: string;
  /** Instant du geste où l'arme touche, en secondes. */
  contact: number;
}

const DIAGONAL: Move = { clip: '1H_Melee_Attack_Slice_Diagonal', contact: 0.4 };
const ACROSS: Move = { clip: '1H_Melee_Attack_Slice_Horizontal', contact: 0.27 };
const CHOP: Move = { clip: '2H_Melee_Attack_Chop', contact: 0.83 };
const SLAM: Move = { clip: '1H_Melee_Attack_Jump_Chop', contact: 0.82 };

const BOSS_MOVES: Record<BossAttackId, readonly Move[]> = {
  slash: [{ clip: '2H_Melee_Attack_Slice', contact: 0.43 }],
  chain: [DIAGONAL, ACROSS, CHOP],
  wave: [SLAM],
  fury: [DIAGONAL, ACROSS, DIAGONAL, ACROSS, CHOP, SLAM],
};

const HERO_MOVES: Record<HeroId, { attack: Move; skill: Move; counter: Move; melee: boolean }> = {
  duelist: { attack: DIAGONAL, skill: { clip: '1H_Melee_Attack_Stab', contact: 0.7 }, counter: { clip: '1H_Melee_Attack_Chop', contact: 0.5 }, melee: true },
  colossus: { attack: { clip: '2H_Melee_Attack_Slice', contact: 0.43 }, skill: CHOP, counter: CHOP, melee: true },
  mage: { attack: { clip: 'Spellcast_Shoot', contact: 0.45 }, skill: { clip: 'Spellcast_Long', contact: 1.5 }, counter: { clip: 'Spellcast_Shoot', contact: 0.45 }, melee: false },
};

const DEFENSE: Record<DefenseKind, { clip: string; ms: number; speed: number }> = {
  parry: { clip: 'Block_Hit', ms: 420, speed: 1.6 },
  dodge: { clip: 'Dodge_Backward', ms: 480, speed: 0.95 },
  jump: { clip: 'Jump_Full_Short', ms: 640, speed: 1.75 },
};

/** Distance entre le boss et le héros qu'il frappe, puis entre un héros et le boss. */
const BOSS_REACH = 3.9;
const HERO_REACH = 3;

interface Script {
  startedAt: number;
  ms: number;
  frame(tMs: number): void;
}

/** Traduit les événements du combat en gestes, déplacements et cadrages. */
export function createDirector(rig: SceneRig, combat: Combat): Director {
  const scripts = new Map<ActorId, Script>();
  const teamMax = HERO_IDS.reduce((sum, id) => sum + combat.state.heroes[id].maxHp, 0);
  /** Attaque du boss en cours : ses coups restants peuvent être annulés. */
  let volley: { target: HeroId; wave: boolean; slams: number[]; moves: Move[]; isWave: boolean[]; startedAt: number } | null = null;

  const actor = (id: ActorId) => rig.actors[id];
  const run = (id: ActorId, ms: number, frame: Script['frame']) => scripts.set(id, { startedAt: combat.now, ms, frame });
  const standing = (id: ActorId) => id === 'boss' || combat.state.heroes[id].hp > 0;

  const idleOf = (id: ActorId) => {
    if (id === 'boss') return 'Idle_Combat';
    if (id === 'colossus') return combat.state.guarding ? 'Blocking' : '2H_Melee_Idle';
    return 'Idle';
  };
  const rest = (id: ActorId) => {
    if (!standing(id)) return;
    if (actor(id).clip !== idleOf(id)) actor(id).play(idleOf(id), { loop: true, fadeMs: 220 });
  };
  const place = (id: ActorId, position: Vector3) => actor(id).root.position.copyFrom(position);

  /** Va frapper le boss là où il se trouve, et revient. `end` compte le retour. */
  const strikeBoss = (id: HeroId, move: Move, melee: boolean, impact: number, end: number) => {
    const home = rig.homes[id];
    const goal = actor('boss').root.position.add(new Vector3(id === 'colossus' ? 0.5 : 0.15, 0, HERO_REACH));
    run(id, end, t => {
      actor(id).setClipTime(move.clip, clipTimeAt(t, impact, move.contact));
      if (melee) place(id, Vector3.Lerp(home, goal, travelAt(t, impact, end)));
    });
  };

  const heroAction = (id: HeroId, command: Command, impact: number, end: number) => {
    const moves = HERO_MOVES[id];
    if (command.type === 'attack' || command.type === 'skill') {
      rig.camera.blend('heroAttack', id, 420);
      return strikeBoss(id, moves[command.type], moves.melee, impact, end);
    }
    actor(id).play(command.type === 'guard' ? 'Blocking' : 'Use_Item', { fadeMs: 160, speed: command.type === 'guard' ? 1 : 1.4, loop: command.type === 'guard' });
    run(id, end, () => {});
  };

  const bossAttack = (attack: BossAttackId, targets: readonly HeroId[]) => {
    const { hits } = BOSS_ATTACKS[attack];
    const target = targets[0]!;
    const approaches = hits.some(h => h.kind === 'weapon');
    const isWave = hits.map(h => h.kind === 'wave');
    const slams = hits.map(h => (h.kind === 'wave' ? h.at - WAVE_TRAVEL_MS : h.at));
    const current = { target, wave: isWave.includes(true), slams, moves: [...BOSS_MOVES[attack]], isWave, startedAt: combat.now };
    volley = current;
    rig.camera.blend('bossTurn', approaches ? target : 'duelist', 480);

    const home = rig.homes.boss;
    const prey = rig.homes[target];
    const goal = approaches ? new Vector3(prey.x * 0.86, 0, prey.z - BOSS_REACH) : home;
    run('boss', slams.at(-1)! + 900, t => {
      const { index, elapsed, impact } = strikeAt(t, current.slams);
      const move = current.moves[index]!;
      actor('boss').setClipTime(move.clip, clipTimeAt(elapsed, impact, move.contact));
      const last = current.slams.at(-1)!;
      const arrive = Math.min(1, t / (current.slams[0]! * 0.7));
      const leave = Math.min(1, Math.max(0, (t - last - 260) / 600));
      const near = arrive * arrive * (3 - 2 * arrive) * (1 - leave * leave * (3 - 2 * leave));
      place('boss', Vector3.Lerp(home, goal, near));
    });
  };

  /** Cible à terre : les coups d'arme restants n'auront pas lieu, on ne les joue pas. */
  const cancelStrikes = () => {
    if (!volley) return;
    const elapsed = combat.now - volley.startedAt;
    const keep = volley.slams.map((at, i) => at <= elapsed || volley!.isWave[i]!);
    volley.moves = volley.moves.filter((_, i) => keep[i]);
    volley.slams.splice(0, volley.slams.length, ...volley.slams.filter((_, i) => keep[i]));
    volley.isWave = volley.isWave.filter((_, i) => keep[i]);
  };

  const defend = (id: HeroId, kind: DefenseKind) => {
    const { clip, ms, speed } = DEFENSE[kind];
    const home = rig.homes[id];
    actor(id).play(clip, { fadeMs: 45, speed });
    run(id, ms, t => {
      const arc = Math.sin(Math.PI * Math.min(1, t / ms));
      if (kind === 'dodge') place(id, home.add(new Vector3(0.25 * arc, 0, 1.15 * arc)));
      else if (kind === 'jump') place(id, home.add(new Vector3(0, 1.25 * arc, 0)));
      else place(id, home.add(new Vector3(0, 0, 0.16 * arc)));
    });
  };

  const react = (event: CombatEvent) => {
    switch (event.type) {
      case 'turn':
        volley = null;
        if (event.actor !== 'boss') rig.camera.blend('heroMenu', event.actor, 750);
        return;
      case 'heroAction':
        return heroAction(event.hero, event.command, event.impactMs, event.endMs);
      case 'bossAttack':
        rest('colossus');
        return bossAttack(event.attack, event.targets);
      case 'press': {
        if (event.result === 'locked' || event.result === 'late') return;
        const everyone = event.kind === 'jump';
        for (const id of everyone ? HERO_IDS.filter(standing) : [event.hero]) defend(id as HeroId, event.kind);
        return;
      }
      case 'hitResolved': {
        if (event.damage === 0) return;
        const home = rig.homes[event.hero];
        rig.camera.shake(0.7);
        if (standing(event.hero)) {
          actor(event.hero).play('Hit_A', { fadeMs: 40, speed: 1.3 });
          run(event.hero, 480, t => place(event.hero, home.add(new Vector3(0, 0, 0.45 * Math.sin(Math.PI * Math.min(1, t / 480))))));
        }
        return;
      }
      case 'down':
        scripts.delete(event.hero);
        place(event.hero, rig.homes[event.hero]);
        actor(event.hero).play('Death_A', { fadeMs: 60 });
        if (volley?.target === event.hero) cancelStrikes();
        return;
      case 'revived':
        actor(event.hero).play('Lie_StandUp', { fadeMs: 80, speed: 2 });
        return void run(event.hero, 1150, () => {});
      case 'counter': {
        const { counter, melee } = HERO_MOVES[event.hero];
        rig.camera.blend(melee ? 'counter' : 'heroAttack', event.hero, 260);
        // Déséquilibré, il reste au contact jusqu'à ce que le coup parte.
        scripts.delete('boss');
        actor('boss').play('Hit_A', { fadeMs: 180, speed: 0.45 });
        return strikeBoss(event.hero, counter, melee, event.impactMs, event.endMs);
      }
      case 'bossDamaged':
        if (combat.state.boss.hp === 0) return;
        actor('boss').play('Hit_A', { fadeMs: 50 });
        {
          // Il recule sous le choc, puis reprend sa place s'il s'était avancé.
          const from = actor('boss').root.position.clone();
          const back = event.counter ? 680 : 560;
          return void run('boss', back, t => {
            const p = Math.min(1, t / back);
            place('boss', Vector3.Lerp(from, rig.homes.boss, p * p * (3 - 2 * p)).add(new Vector3(0, 0, -0.35 * Math.sin(Math.PI * p))));
          });
        }
      case 'enrage':
        rig.camera.blend('enrage', 'boss', 700);
        actor('boss').play('Taunt_Longer', { fadeMs: 260 });
        return void run('boss', event.endMs, t => {
          rig.costumes.boss.setCracks(Math.min(1, Math.max(0, (t - 900) / 700)));
        });
      case 'victory':
        scripts.clear();
        for (const id of HERO_IDS) place(id, rig.homes[id]);
        for (const id of HERO_IDS) rest(id);
        actor('boss').play('Death_C_Skeletons', { fadeMs: 120, speed: 0.8 });
        return rig.camera.blend('end', 'boss', 1600);
      case 'defeat':
        scripts.delete('boss');
        place('boss', rig.homes.boss);
        rest('boss');
        return rig.camera.blend('title', 'boss', 1800);
      case 'healed':
        return;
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
    update() {
      for (const [id, script] of [...scripts]) {
        const t = combat.now - script.startedAt;
        if (t < script.ms) {
          script.frame(t);
          continue;
        }
        scripts.delete(id);
        place(id, rig.homes[id]);
        rest(id);
      }
    },
    dispose: off,
  };
}
