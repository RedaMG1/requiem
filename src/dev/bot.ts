import { createCombat, type Combat, type CombatSetup, type Command } from '../core/combat';
import { createRng, type Rng } from '../core/rng';
import { HERO_IDS, type DefenseKind } from '../core/types';
import { BOSS_ATTACKS, type BossAttackId, type HitKind } from '../data/boss';
import type { DifficultyId } from '../data/difficulty';

/** Taux de réussite supposés d'un joueur, entre 0 et 1. */
export interface Profile {
  parry: number;
  /** Part des parades réussies qui sont parfaites. */
  perfect: number;
  dodge: number;
  jump: number;
  /** Frappes justes pendant ses propres attaques. */
  strike: number;
}

export interface Press {
  at: number;
  kind: DefenseKind;
}

const LOW_HP = 0.35;
/** Temps qu'un joueur met à choisir une action. */
const THINK_MS = 4000;
/** Avance de l'appui sur l'impact : parade parfaite, parade ordinaire, frappe juste. */
const PERFECT_LEAD_MS = 40;
const SAFE_LEAD_MS = 100;
const STRIKE_LEAD_MS = 60;

/** Joue comme un joueur raisonnable : relever, soigner, dépenser ses PA, sinon attaquer. */
export function chooseCommand(combat: Combat, rng: Rng): Command {
  const { heroes, boss, actor } = combat.state;
  const down = HERO_IDS.find(id => heroes[id].hp <= 0);
  if (down) return { type: 'revive', target: down };
  const weak = HERO_IDS.filter(id => heroes[id].hp <= heroes[id].maxHp * LOW_HP).sort((a, b) => heroes[a].hp - heroes[b].hp)[0];
  if (weak && combat.can({ type: 'heal', target: weak })) return { type: 'heal', target: weak };
  if (combat.can({ type: 'ultimate' })) return { type: 'ultimate' };
  // Une fois sur deux, il garde ses PA pour son ultime.
  if (combat.can({ type: 'skill' }) && (actor !== 'mage' || boss.marks >= 2) && rng.next() < 0.5) return { type: 'skill' };
  return { type: 'attack' };
}

/** Décide comment défendre un coup, ou `null` si le joueur le rate. */
export function chooseDefense(rng: Rng, kind: HitKind, profile: Profile): DefenseKind | null {
  if (kind === 'wave') return rng.next() < profile.jump ? 'jump' : null;
  if (rng.next() < profile.parry) return 'parry';
  return rng.next() < profile.dodge ? 'dodge' : null;
}

/** Appuis prévus face à une attaque qui commence à `now`. */
export function planDefense(rng: Rng, attack: BossAttackId, now: number, profile: Profile): Press[] {
  return BOSS_ATTACKS[attack].hits.flatMap(hit => {
    const kind = chooseDefense(rng, hit.kind, profile);
    const lead = rng.next() < profile.perfect ? PERFECT_LEAD_MS : SAFE_LEAD_MS;
    return kind ? [{ at: now + hit.at - lead, kind }] : [];
  });
}

/** Moments où appuyer pendant l'attaque d'un héros. */
export function planStrikes(rng: Rng, { impactsMs, rings }: { impactsMs: readonly number[]; rings: readonly number[] }, now: number, profile: Profile): number[] {
  return rings.map(ring => impactsMs[ring]!).filter(() => rng.next() < profile.strike).map(impact => now + impact - STRIKE_LEAD_MS);
}

/** Combat complet, sans affichage. Sert à vérifier l'équilibre. */
export function runFight(seed: number, profile: Profile, difficulty: DifficultyId = 'normal', setup: Partial<CombatSetup> = {}): { won: boolean; ms: number } {
  const combat = createCombat({ seed, difficulty, ...setup });
  const rng = createRng(seed * 7919);
  let presses: Press[] = [];
  let strikes: number[] = [];
  combat.on(event => {
    if (event.type === 'bossAttack') presses = planDefense(rng, event.attack, combat.now, profile);
    if (event.type === 'heroAction') strikes = planStrikes(rng, event, combat.now, profile);
  });
  let thinking = 0;
  while (combat.state.status !== 'victory' && combat.state.status !== 'defeat') {
    if (combat.state.status === 'hero') {
      thinking += THINK_MS;
      if (!combat.command(chooseCommand(combat, rng))) throw new Error('ordre refusé au bot');
    }
    const press = presses[0];
    const strike = strikes[0];
    if (press && press.at <= combat.now + 20) {
      combat.advance(press.at - combat.now);
      combat.press(press.kind, press.at);
      presses.shift();
    } else if (strike !== undefined && strike <= combat.now + 20) {
      combat.advance(strike - combat.now);
      combat.strike(strike);
      strikes.shift();
    } else combat.advance(20);
  }
  return { won: combat.state.status === 'victory', ms: combat.now + thinking };
}
