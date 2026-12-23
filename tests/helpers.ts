import { createCombat, type Combat, type CombatEvent, type CombatStart, type Command } from '../src/core/combat';

export function setup(start: CombatStart = {}, seed = 1) {
  const combat = createCombat({ seed, start });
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
