import { createCombat, type Combat, type Command } from '../core/combat';
import { createRng, type Rng } from '../core/rng';
import { HERO_IDS, type DefenseKind } from '../core/types';
import { BOSS_ATTACKS } from '../data/boss';

/** Taux de réussite supposés d'un joueur, entre 0 et 1. */
export interface Profile {
  parry: number;
  dodge: number;
  jump: number;
}

const LOW_HP = 0.35;
/** Temps qu'un joueur met à choisir une action. */
const THINK_MS = 4000;

/** Joue comme un joueur raisonnable : relever, soigner, compétence, sinon attaquer. */
export function chooseCommand(combat: Combat): Command {
  const { heroes, boss, actor } = combat.state;
  const down = HERO_IDS.find(id => heroes[id].hp <= 0);
  if (down) return { type: 'revive', target: down };
  const weak = HERO_IDS.filter(id => heroes[id].hp <= heroes[id].maxHp * LOW_HP).sort((a, b) => heroes[a].hp - heroes[b].hp)[0];
  if (weak && combat.can({ type: 'heal', target: weak })) return { type: 'heal', target: weak };
  if (combat.can({ type: 'skill' }) && (actor !== 'mage' || boss.marks >= 2)) return { type: 'skill' };
  return { type: 'attack' };
}

/** Décide comment défendre un coup, ou `null` si le joueur le rate. */
export function chooseDefense(rng: Rng, kind: 'weapon' | 'wave', profile: Profile): DefenseKind | null {
  if (kind === 'wave') return rng.next() < profile.jump ? 'jump' : null;
  if (rng.next() < profile.parry) return 'parry';
  return rng.next() < profile.dodge ? 'dodge' : null;
}

export const PRESS_LEAD_MS = 60;

/** Combat complet, sans affichage. Sert à vérifier l'équilibre. */
export function runFight(seed: number, profile: Profile): { won: boolean; ms: number } {
  const combat = createCombat({ seed });
  const rng = createRng(seed * 7919);
  let presses: { at: number; kind: DefenseKind }[] = [];
  combat.on(event => {
    if (event.type !== 'bossAttack') return;
    presses = BOSS_ATTACKS[event.attack].hits.flatMap(hit => {
      const kind = chooseDefense(rng, hit.kind, profile);
      return kind ? [{ at: combat.now + hit.at - PRESS_LEAD_MS, kind }] : [];
    });
  });
  let thinking = 0;
  while (combat.state.status !== 'victory' && combat.state.status !== 'defeat') {
    if (combat.state.status === 'hero') {
      thinking += THINK_MS;
      if (!combat.command(chooseCommand(combat))) throw new Error('ordre refusé au bot');
    }
    const next = presses[0];
    if (next && next.at <= combat.now + 20) {
      combat.advance(next.at - combat.now);
      combat.press(next.kind, next.at);
      presses.shift();
    } else combat.advance(20);
  }
  return { won: combat.state.status === 'victory', ms: combat.now + thinking };
}
