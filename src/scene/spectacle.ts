import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Audio, FoleyId, SoundId } from '../audio/audio';
import type { Combat, CombatEvent, Command } from '../core/combat';
import type { HeroId } from '../core/types';
import { ANSWERS, BOSS_ATTACKS, type BossAttackId } from '../data/boss';
import type { Haptics } from '../input/haptics';
import type { CameraRig } from './camera';
import { BOSS_MOVES } from './bossMoves';
import { BOLT_MS, counterOf, counterTogether, strikeOf } from './choreography';
import { WAVE_TRAVEL_MS } from './clipSync';
import type { Effects } from './effects';
import type { Lead } from '../data/heroes';
import { TONE_COLOR } from './timingRing';
import type { Tempo } from './tempo';

export interface Spectacle {
  /** Déclenche les effets calés sur le temps du combat. */
  update(): void;
  dispose(): void;
}

interface Setup {
  combat: Combat;
  effects: Effects;
  audio: Audio;
  tempo: Tempo;
  camera: Pick<CameraRig, 'shake' | 'punch' | 'dim'>;
  haptics: Haptics;
  /** Qui tient la première place : le frère n'a ni le pas ni le souffle de la Duelliste. */
  lead?: Lead;
  /** Vrai si le joueur a demandé moins d'effets. */
  reduced(): boolean;
}

interface Cue {
  at: number;
  /** Annulé si la cible tombe avant. */
  weapon: boolean;
  run(): void;
}

/** Bruit d'armement de chaque attaque, pour la reconnaître à l'oreille. */
const WINDUP: Record<BossAttackId, SoundId> = { slash: 'windupSlash', chain: 'windupChain', wave: 'windupWave', sweep: 'windupSweep', pierce: 'windupPierce', fury: 'windupFury' };
const SWING_LEAD_MS = 150;
const TRAIL_LEAD_MS = 190;
const HEAT_MS = 620;
/** La lame touche la pierre ce temps après avoir touché le héros. */
const GROUND_MS = 75;

const HERO_TRAIL: Record<HeroId, Color3> = {
  duelist: new Color3(1, 0.3, 0.2),
  colossus: new Color3(1, 0.62, 0.3),
  mage: new Color3(0.7, 0.6, 1),
};

/** Le corps de chacun à l'oreille : ce qu'il porte, le poids de ses pas, la hauteur de son souffle. */
const BODY: Record<HeroId, { wears: FoleyId; tread: number; breath: number }> = {
  duelist: { wears: 'cloth', tread: 1.06, breath: 1.16 },
  colossus: { wears: 'mail', tread: 0.8, breath: 0.84 },
  mage: { wears: 'cloth', tread: 1.12, breath: 1.2 },
};
const BROTHER: (typeof BODY)[HeroId] = { wears: 'cloth', tread: 0.96, breath: 0.96 };
/** Il souffle juste avant de toucher. */
const HEAVE_LEAD_MS = 90;
/** Durée d'une esquive et d'un saut : après, ses pieds reprennent le sol. */
const LANDS_MS = { dodge: 330, jump: 600 } as const;

const STRIKE_SOUND: Record<HeroId, { attack: SoundId; skill: SoundId; ultimate: SoundId }> = {
  duelist: { attack: 'slash', skill: 'stab', ultimate: 'slash' },
  colossus: { attack: 'cleave', skill: 'ram', ultimate: 'quake' },
  mage: { attack: 'spark', skill: 'shatter', ultimate: 'requiem' },
};

/** Part de vie sous laquelle la musique monte. Le Veilleur, lui, l'a déjà fait monter en se mettant en colère. */
const FALTERS = 0.45;

/** Lumières, chocs, ralentis et sons du combat. Ne change jamais l'état du combat. */
export function createSpectacle({ combat, effects, audio, tempo, camera, haptics, lead, reduced }: Setup): Spectacle {
  const body = lead === 'brother' ? { ...BODY, duelist: BROTHER } : BODY;
  let cues: Cue[] = [];
  let lastCommand: Command['type'] = 'attack';
  let lastHitId = -1;
  let marks = -1;

  const later = (ms: number, run: () => void, weapon = false) => cues.push({ at: combat.now + ms, weapon, run });
  const shake = (power: number) => reduced() || camera.shake(power);
  const flash: Effects['flash'] = (on, size) => reduced() || effects.flash(on, size);
  const hitStop = (ms: number) => reduced() || tempo.hitStop(ms);
  const pulse: Haptics['pulse'] = (strength, ms) => reduced() || haptics.pulse(strength, ms);
  const slowMo = (scale: number, ms: number) => reduced() || tempo.slowMo(scale, ms);

  const heroAction = (hero: HeroId, command: Command, impacts: readonly number[], end: number) => {
    lastCommand = command.type;
    const impact = impacts[0]!;
    audio.foley(body[hero].wears, { volume: 0.8 });
    if (command.type === 'guard') return audio.play('guard');
    if (command.type === 'ultimate') return ultimate(hero, impacts);
    if (command.type !== 'attack' && command.type !== 'skill') return;
    kickDust(hero, strikeOf(hero, command.type, impacts, end).dust);
    if (hero !== 'mage') return impacts.forEach(at => swing(hero, at));
    audio.play(command.type === 'skill' ? 'castBig' : 'cast');
    if (command.type === 'attack') shoot(impact);
  };
  const shoot = (impact: number) => later(impact - BOLT_MS, () => effects.bolt('mage', BOLT_MS));
  /** Poussière sous ses pas, aux moments prévus par la mise en scène. */
  const kickDust = (hero: HeroId, steps: readonly number[] = []) => {
    for (const at of steps) later(at, () => {
      effects.gust(hero);
      audio.foley('step', { rate: body[hero].tread });
    });
  };

  /** Bruits et traînées d'une contre-attaque. Seul le ralenti dit si elle est parfaite. */
  const counterAttack = ({ heroes, by, impactsMs, endMs, perfect }: Extract<CombatEvent, { type: 'counter' }>) => {
    audio.play('counterStart');
    by.forEach((hero, i) => {
      const impact = impactsMs[i]!;
      if (hero === 'mage' && heroes.length > 1) shoot(impact);
      else if (hero !== 'mage') swing(hero, impact);
      if (heroes.length > 1) kickDust(hero, counterTogether(hero, impact, endMs).dust);
    });
    if (heroes.length === 1) kickDust(heroes[0]!, counterOf(heroes[0]!, impactsMs, endMs).dust);
    if (!perfect) return slowMo(0.35, 600);
    slowMo(0.25, 800);
    if (!reduced()) camera.dim(impactsMs[0]! + 120);
  };

  /** Bruit d'air et traînée d'une lame, juste avant qu'elle ne touche. */
  const swing = (hero: HeroId, impact: number) => {
    later(impact - SWING_LEAD_MS, () => audio.play(hero === 'colossus' ? 'swingHeavy' : 'swing', { volume: 0.7 }));
    later(impact - HEAVE_LEAD_MS, () => audio.foley('heave', { volume: 0.6, rate: body[hero].breath }));
    later(impact - TRAIL_LEAD_MS, () => effects.trail(hero, TRAIL_LEAD_MS + 170, HERO_TRAIL[hero]));
  };

  const ultimate = (hero: HeroId, impacts: readonly number[]) => {
    audio.play('ultimate');
    if (hero === 'mage') return effects.requiem(impacts[0]!);
    for (const impact of impacts) swing(hero, impact);
  };

  const bossAttack = (attack: BossAttackId, targets: readonly HeroId[]) => {
    const { hits } = BOSS_ATTACKS[attack];
    audio.play(WINDUP[attack]);
    // Une tonne de drap se met en marche, et les bougies tintent quand il arme son bras.
    audio.foley('robe');
    later(hits[0]!.at * 0.45, () => audio.foley('crown', { volume: 0.7 }));
    const weapons = hits.filter(h => h.kind === 'weapon');
    weapons.forEach((hit, i) => {
      const heavy = weapons.length === 1 || i === weapons.length - 1;
      later(hit.at - SWING_LEAD_MS, () => audio.play(heavy ? 'swingHeavy' : 'swing', { rate: 0.8 }), true);
    });
    // Une lame abattue d'en haut finit dans la pierre, aux pieds de celui qu'elle visait.
    hits.forEach((hit, i) => {
      if (hit.kind === 'weapon' && BOSS_MOVES[attack].sides[i] === 0) later(hit.at + GROUND_MS, () => {
        effects.gust(targets[0]!);
        audio.foley('scrape');
        shake(0.28);
      }, true);
    });
    let previous = 0;
    for (const hit of hits) {
      const at = hit.kind === 'wave' ? hit.at - WAVE_TRAVEL_MS : hit.at;
      if (hit.kind === 'sweep' || hit.kind === 'pierce') later(at - SWING_LEAD_MS, () => audio.play('swingHeavy', { rate: 0.7 }), hit.kind === 'pierce');
      const color = TONE_COLOR[ANSWERS[hit.kind][0]!];
      const glow = Math.min(HEAT_MS, at - previous);
      later(at - glow, () => effects.heat(glow, color), hit.kind === 'weapon' || hit.kind === 'pierce');
      previous = at;
      later(at - TRAIL_LEAD_MS, () => effects.trail('boss', TRAIL_LEAD_MS + 150, color), hit.kind === 'weapon' || hit.kind === 'pierce');
    }
    const wave = hits.find(h => h.kind === 'wave');
    if (!wave) return;
    const slam = wave.at - WAVE_TRAVEL_MS;
    const from = weapons.at(-1)?.at ?? 0;
    const glow = () => {
      effects.charge(slam - from);
      if (from > 0) audio.play('windupWave');
    };
    if (from === 0) glow();
    else later(from, glow);
    later(slam, () => {
      effects.wave(WAVE_TRAVEL_MS);
      audio.play('slam');
      shake(0.55);
    });
  };

  const react = (event: CombatEvent) => {
    switch (event.type) {
      case 'turn':
        cues = [];
        if (event.actor === 'boss') audio.foley('wax');
        else {
          audio.foley(body[event.actor].wears, { volume: 0.55 });
          audio.foley('step', { volume: 0.7, rate: body[event.actor].tread });
        }
        return;
      case 'heroAction':
        return heroAction(event.hero, event.command, event.impactsMs, event.endMs);
      case 'bossAttack':
        return bossAttack(event.attack, event.targets);
      case 'press':
        if (event.result === 'armed') audio.foley(body[event.heroes[0]!].wears, { volume: event.kind === 'parry' ? 0.5 : 0.8 });
        // Un son tout de suite, même en parade : le joueur sait que son appui est compté.
        if (event.kind === 'parry') return event.result === 'armed' ? audio.play('ready') : audio.play('refuse', { volume: 0.5 });
        if (event.result !== 'armed') return audio.play('refuse', { volume: 0.5 });
        audio.play(event.kind);
        for (const hero of event.heroes) effects.gust(hero);
        later(LANDS_MS[event.kind], () => audio.foley('step', { rate: body[event.heroes[0]!].tread }));
        return;
      case 'strike':
        return audio.play(event.result === 'armed' ? 'ready' : 'refuse', { volume: event.result === 'armed' ? 1 : 0.5 });
      case 'hitResolved': {
        const first = event.result.id !== lastHitId;
        lastHitId = event.result.id;
        if (event.result.outcome === 'parried') {
          const { perfect } = event.result;
          effects.sparks(event.hero);
          if (!first) return;
          audio.play(perfect ? 'perfect' : 'parry', { rate: 0.96 + (event.result.id % 4) * 0.03 });
          flash(event.hero, perfect ? 1.3 : 0.8);
          if (!reduced()) effects.clash(event.hero, perfect ? 1.5 : 0.9);
          hitStop(perfect ? 130 : 80);
          pulse(perfect ? 0.8 : 0.45, perfect ? 70 : 35);
          if (!reduced()) camera.punch(perfect ? 1 : 0.5);
          return shake(perfect ? 0.42 : 0.3);
        }
        if (event.damage === 0) return;
        effects.burst(event.hero, 'blood');
        if (!first) return;
        audio.play('hit');
        audio.play('snuff', { volume: 0.5 });
        audio.foley('wince', { volume: 0.8, rate: body[event.hero].breath });
        pulse(1, 140);
        hitStop(50);
        return shake(0.7);
      }
      case 'down':
        cues = cues.filter(cue => !cue.weapon);
        return audio.play('down');
      case 'counter':
        return counterAttack(event);
      case 'bossDamaged': {
        const means = event.counter || (lastCommand !== 'skill' && lastCommand !== 'ultimate') ? 'attack' : lastCommand;
        const light = !event.last && !event.timed;
        const strong = !light && (event.counter || means !== 'attack');
        audio.play(event.counter ? 'counter' : STRIKE_SOUND[event.by][means], light ? { volume: 0.75, rate: 1.12 } : undefined);
        if (event.by === 'mage' && !event.counter) effects.burst('boss', 'ember');
        else effects.sparks('boss');
        if (event.timed) audio.play('strike');
        if (!reduced() && (event.timed || event.counter)) effects.clash('boss', light ? 1 : 1.6);
        if (means === 'ultimate' && event.by === 'colossus') {
          effects.quake('colossus');
          shake(1);
        }
        audio.foley('robe', { volume: 0.5, rate: 1.25 });
        flash('boss', (strong ? 1.8 : 1) * (event.timed ? 1.3 : 1));
        hitStop(light ? 35 : event.counter ? 120 : event.timed ? 100 : strong ? 85 : 60);
        if (strong || event.timed) shake(0.5);
        if (strong || event.timed) pulse(strong ? 0.7 : 0.4, strong ? 90 : 40);
        if (event.timed && !reduced()) camera.punch(0.7);
        // Un veilleur errant ne se met pas en colère, mais la musique sent qu'il faiblit.
        if (combat.state.boss.hp <= combat.state.boss.maxHp * FALTERS) audio.music(2);
        if (combat.state.boss.hp === 0) slowMo(0.25, 1500);
        return;
      }
      case 'healed':
        audio.play('heal');
        return effects.motes(event.hero);
      case 'revived':
        audio.play('revive');
        return effects.motes(event.hero);
      case 'enrage':
        audio.play('enrage');
        effects.aura(true);
        audio.music(2);
        later(900, () => {
          audio.play('crack');
          flash('boss', 2.4);
          shake(0.9);
        });
        return;
      case 'broken':
        audio.play('broken');
        audio.foley('crown');
        effects.burst('boss', 'ember');
        flash('boss', 2.6);
        shake(0.8);
        return slowMo(0.3, 700);
      case 'drained':
        return effects.burst(event.hero, 'ember');
      case 'victory':
        cues = [];
        effects.clear();
        effects.aura(false);
        audio.music(0);
        return audio.play('victory');
      case 'defeat':
        cues = [];
        effects.clear();
        audio.music(0);
        return audio.play('defeat');
    }
  };

  const showMarks = () => {
    if (marks === combat.state.boss.marks) return;
    marks = combat.state.boss.marks;
    effects.setMarks(marks);
  };

  audio.music(combat.state.boss.enraged ? 2 : 1);
  effects.aura(combat.state.boss.enraged);
  showMarks();
  const off = combat.on(event => {
    react(event);
    showMarks();
  });

  return {
    update() {
      const due = cues.filter(cue => cue.at <= combat.now);
      if (due.length === 0) return;
      cues = cues.filter(cue => cue.at > combat.now);
      for (const cue of due) cue.run();
    },
    dispose() {
      off();
      cues = [];
      camera.dim(0);
    },
  };
}
