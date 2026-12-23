import type { Combat } from '../core/combat';
import { createRng } from '../core/rng';
import type { DefenseKind } from '../core/types';
import { BOSS_ATTACKS } from '../data/boss';
import { chooseCommand, chooseDefense, PRESS_LEAD_MS, type Profile } from './bot';

const PROFILES: Record<string, Profile> = {
  expert: { parry: 1, dodge: 1, jump: 1 },
  average: { parry: 0.4, dodge: 0.6, jump: 0.75 },
  none: { parry: 0, dodge: 0, jump: 0 },
};
const STEP_MS = 10;

/** Fait jouer le combat tout seul, pour les essais. Remplace `combat.advance`. */
export function createAutoplay(combat: Combat, profileName: string, seed: number): (dtMs: number) => void {
  const profile = PROFILES[profileName] ?? PROFILES.average!;
  const rng = createRng(seed);
  let presses: { at: number; kind: DefenseKind }[] = [];
  let think = 0;
  combat.on(event => {
    if (event.type === 'turn') think = 500;
    if (event.type !== 'bossAttack') return;
    presses = BOSS_ATTACKS[event.attack].hits.flatMap(hit => {
      const kind = chooseDefense(rng, hit.kind, profile);
      return kind ? [{ at: combat.now + hit.at - PRESS_LEAD_MS, kind }] : [];
    });
  });
  return dtMs => {
    for (let left = dtMs; left > 0; left -= STEP_MS) {
      const step = Math.min(STEP_MS, left);
      combat.advance(step);
      think -= step;
      if (combat.state.status === 'hero' && think <= 0) combat.command(chooseCommand(combat));
      while (presses[0] && presses[0].at <= combat.now) combat.press(presses.shift()!.kind, combat.now);
    }
  };
}
