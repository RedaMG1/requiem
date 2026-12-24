import { createCombat, type Combat, type CombatEvent, type CombatStart, type Command } from '../src/core/combat';
import type { BossAttackId } from '../src/data/boss';
import type { DifficultyId } from '../src/data/difficulty';
import type { DefenseKind, HeroId } from '../src/core/types';

export function setup(start: CombatStart = {}, seed = 1, difficulty: DifficultyId = 'normal', opening: BossAttackId[] = []) {
  const combat = createCombat({ seed, start, difficulty, opening });
  const events: CombatEvent[] = [];
  combat.on(e => events.push(e));
  combat.advance(0);
  return { combat, events };
}

/** Envoie l'ordre, puis avance jusqu'à la fin de l'action du héros. */
export function play(combat: Combat, command: Command): boolean {
  const accepted = combat.command(command);
  for (let i = 0; i < 400 && combat.state.status === 'acting'; i++) combat.advance(10);
  return accepted;
}

type BossAttackEvent = Extract<CombatEvent, { type: 'bossAttack' }>;

/** Ouvre sur un tour du boss avec l'attaque voulue, et la première graine qui donne la cible voulue. */
export function bossTurn(wanted: { attack: BossAttackId; target?: HeroId; redirected?: boolean }, start: CombatStart = {}, difficulty: DifficultyId = 'normal') {
  for (let seed = 1; seed < 2000; seed++) {
    const run = setup({ ...start, actor: 'boss' }, seed, difficulty, [wanted.attack]);
    const event = run.events.find((e): e is BossAttackEvent => e.type === 'bossAttack');
    if (!event) continue;
    if (wanted.target && event.targets[0] !== wanted.target) continue;
    if (wanted.redirected !== undefined && event.redirected !== wanted.redirected) continue;
    return { ...run, event };
  }
  throw new Error(`aucune graine pour ${JSON.stringify(wanted)}`);
}

/** Avance jusqu'à la fin du tour du boss, en appuyant aux instants donnés. */
export function defend(combat: Combat, presses: [at: number, kind: DefenseKind][] = []) {
  for (const [at, kind] of presses) {
    combat.advance(at - combat.now);
    combat.press(kind, at);
  }
  for (let i = 0; i < 1000 && combat.state.status === 'boss'; i++) combat.advance(10);
}
