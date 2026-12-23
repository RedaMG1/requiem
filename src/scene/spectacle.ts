import type { Audio, SoundId } from '../audio/audio';
import type { Combat, CombatEvent, Command } from '../core/combat';
import type { HeroId } from '../core/types';
import { BOSS_ATTACKS, type BossAttackId } from '../data/boss';
import type { CameraRig } from './camera';
import { WAVE_TRAVEL_MS } from './clipSync';
import type { Effects } from './effects';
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
  camera: Pick<CameraRig, 'shake'>;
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
const WINDUP: Record<BossAttackId, SoundId> = { slash: 'windupSlash', chain: 'windupChain', wave: 'windupWave', fury: 'windupFury' };
const SWING_LEAD_MS = 150;
const BOLT_MS = 260;

const STRIKE_SOUND: Record<HeroId, { attack: SoundId; skill: SoundId }> = {
  duelist: { attack: 'slash', skill: 'stab' },
  colossus: { attack: 'cleave', skill: 'ram' },
  mage: { attack: 'spark', skill: 'shatter' },
};

/** Lumières, chocs, ralentis et sons du combat. Ne change jamais l'état du combat. */
export function createSpectacle({ combat, effects, audio, tempo, camera, reduced }: Setup): Spectacle {
  let cues: Cue[] = [];
  let lastCommand: Command['type'] = 'attack';
  let lastHitId = -1;
  let marks = -1;

  const later = (ms: number, run: () => void, weapon = false) => cues.push({ at: combat.now + ms, weapon, run });
  const shake = (power: number) => reduced() || camera.shake(power);
  const flash: Effects['flash'] = (on, size) => reduced() || effects.flash(on, size);
  const hitStop = (ms: number) => reduced() || tempo.hitStop(ms);
  const slowMo = (scale: number, ms: number) => reduced() || tempo.slowMo(scale, ms);

  const heroAction = (hero: HeroId, command: Command, impact: number) => {
    lastCommand = command.type;
    if (command.type === 'guard') return audio.play('guard');
    if (command.type !== 'attack' && command.type !== 'skill') return;
    if (hero === 'mage') {
      audio.play(command.type === 'skill' ? 'castBig' : 'cast');
      if (command.type === 'attack') later(impact - BOLT_MS, () => effects.bolt('mage', BOLT_MS));
      return;
    }
    later(impact - SWING_LEAD_MS, () => audio.play(hero === 'colossus' ? 'swingHeavy' : 'swing', { volume: 0.7 }));
  };

  const bossAttack = (attack: BossAttackId) => {
    const { hits } = BOSS_ATTACKS[attack];
    audio.play(WINDUP[attack]);
    const weapons = hits.filter(h => h.kind === 'weapon');
    weapons.forEach((hit, i) => {
      const heavy = weapons.length === 1 || i === weapons.length - 1;
      later(hit.at - SWING_LEAD_MS, () => audio.play(heavy ? 'swingHeavy' : 'swing', { rate: 0.8 }), true);
    });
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
        return;
      case 'heroAction':
        return heroAction(event.hero, event.command, event.impactMs);
      case 'bossAttack':
        return bossAttack(event.attack);
      case 'press':
        if (event.result !== 'armed' || event.kind === 'parry') return;
        audio.play(event.kind);
        return effects.gust(event.hero);
      case 'hitResolved': {
        const first = event.result.id !== lastHitId;
        lastHitId = event.result.id;
        if (event.result.outcome === 'parried') {
          audio.play('parry', { rate: 0.96 + (event.result.id % 4) * 0.03 });
          effects.sparks(event.hero);
          flash(event.hero, 1);
          hitStop(80);
          return shake(0.3);
        }
        if (event.damage === 0) return;
        effects.burst(event.hero, 'blood');
        if (!first) return;
        audio.play('hit');
        audio.play('snuff', { volume: 0.5 });
        hitStop(50);
        return shake(0.7);
      }
      case 'down':
        cues = cues.filter(cue => !cue.weapon);
        return audio.play('down');
      case 'counter':
        audio.play('counterStart');
        return slowMo(0.35, 600);
      case 'bossDamaged': {
        const skilled = lastCommand === 'skill' && !event.counter;
        audio.play(event.counter ? 'counter' : STRIKE_SOUND[event.by][skilled ? 'skill' : 'attack']);
        if (event.by === 'mage' && !event.counter) effects.burst('boss', 'ember');
        else effects.sparks('boss');
        flash('boss', event.counter || skilled ? 1.8 : 1);
        hitStop(event.counter ? 110 : skilled ? 80 : 45);
        if (event.counter || skilled) shake(0.5);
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
        audio.music(2);
        later(900, () => {
          audio.play('crack');
          flash('boss', 2.4);
          shake(0.9);
        });
        return;
      case 'victory':
        cues = [];
        effects.clear();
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
    },
  };
}
