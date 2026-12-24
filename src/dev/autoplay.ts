import type { Combat } from '../core/combat';
import { createRng } from '../core/rng';
import { chooseCommand, planDefense, planStrikes, type Press, type Profile } from './bot';

const PROFILES: Record<string, Profile> = {
  expert: { parry: 1, perfect: 1, dodge: 1, jump: 1, strike: 1 },
  average: { parry: 0.45, perfect: 0.3, dodge: 0.6, jump: 0.75, strike: 0.5 },
  none: { parry: 0, perfect: 0, dodge: 0, jump: 0, strike: 0 },
};
const STEP_MS = 10;

/** Fait jouer le combat tout seul, pour les essais. Remplace `combat.advance`. */
export function createAutoplay(combat: Combat, profileName: string, seed: number): (dtMs: number) => void {
  const profile = PROFILES[profileName] ?? PROFILES.average!;
  const rng = createRng(seed);
  let presses: Press[] = [];
  let strikes: number[] = [];
  let think = 0;
  combat.on(event => {
    if (event.type === 'turn') think = 500;
    if (event.type === 'bossAttack') presses = planDefense(rng, event.attack, combat.now, profile);
    if (event.type === 'heroAction') strikes = planStrikes(rng, event.impactsMs, combat.now, profile);
  });
  return dtMs => {
    for (let left = dtMs; left > 0; left -= STEP_MS) {
      const step = Math.min(STEP_MS, left);
      combat.advance(step);
      think -= step;
      if (combat.state.status === 'hero' && think <= 0) combat.command(chooseCommand(combat, rng));
      while (presses[0] && presses[0].at <= combat.now) combat.press(presses.shift()!.kind, combat.now);
      while (strikes[0] !== undefined && strikes[0] <= combat.now) combat.strike(strikes.shift()!);
    }
  };
}
