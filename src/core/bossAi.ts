import { BOSS_ATTACKS, type BossAttackId } from '../data/boss';
import type { Rng } from './rng';

const CALM: readonly BossAttackId[] = ['slash', 'chain', 'wave', 'sweep', 'pierce'];
const ENRAGED: readonly BossAttackId[] = ['slash', 'fury', 'wave', 'sweep', 'pierce'];

/** Tirage pondéré, sans jamais donner trois fois de suite la même attaque. */
export function chooseAttack(rng: Rng, history: readonly BossAttackId[], enraged: boolean, known: readonly BossAttackId[] = CALM): BossAttackId {
  const [last, previous] = [history.at(-1), history.at(-2)];
  const options = (enraged ? ENRAGED : known).filter(id => !(id === last && id === previous));
  return rng.pick(options, options.map(id => BOSS_ATTACKS[id].weight));
}
