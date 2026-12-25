import { BOSS, type BossAttackId } from './boss';

/** Un adversaire. Tous partagent les mêmes gestes : chacun n'en connaît qu'une partie. */
export interface Foe {
  name: string;
  maxHp: number;
  /** Coups qu'il connaît, tant qu'il n'est pas en colère. */
  attacks: readonly BossAttackId[];
  /** Force de ses coups, comparée à celle du Veilleur. */
  might: number;
  /** Vrai s'il a une seconde moitié de combat, plus violente. */
  enrages: boolean;
  /** Ce qu'on lit quand il tombe. */
  farewell: string;
}

export const WATCHER: Foe = {
  name: BOSS.name, maxHp: BOSS.maxHp, attacks: ['slash', 'chain', 'wave', 'sweep', 'pierce'], might: 1, enrages: true,
  farewell: 'Le Veilleur a cessé de veiller.',
};

const wanderer = (name: string, maxHp: number, attacks: Foe['attacks'], farewell: string, might = 0.6): Foe => ({ name, maxHp, attacks, might, enrages: false, farewell });

/**
 * Les veilleurs errants de la carte, dans l'ordre de leurs rondes (`FOES`, dans `map/plan.ts`).
 * Chacun apprend une chose. Pour en ajouter un : une ligne ici, une ligne là-bas.
 */
export const WANDERERS: readonly [Foe, Foe, ...Foe[]] = [
  // Parer, lire une série, sauter.
  wanderer('Veilleur de la ruelle', 380, ['slash', 'sweep'], 'La ruelle est à toi.'),
  wanderer('Veilleur du cloître', 460, ['slash', 'chain', 'pierce'], 'Le cloître se tait.'),
  wanderer('Veilleur des tombes', 460, ['slash', 'wave', 'sweep'], 'Les tombes retrouvent leur silence.'),
  // Esquiver.
  wanderer('Veilleur du port', 380, ['slash', 'pierce'], 'Plus personne ne garde le port.'),
  // Changer de défense d'un coup à l'autre : ils sont deux, dans les mêmes halles.
  wanderer('Veilleur des halles', 420, ['sweep', 'pierce'], 'Une lanterne de moins sous les halles.'),
  wanderer('Veilleur des étals', 420, ['chain', 'sweep'], 'Une lanterne de moins sous les halles.'),
  wanderer('Veilleur du canal', 460, ['wave', 'pierce', 'slash'], 'Le canal ne reflète plus sa flamme.'),
  wanderer('Veilleur du verger', 480, ['chain', 'wave'], 'Le verger s’endort.'),
  // Le plus dur du dehors : tous les coups du Veilleur, avant de le rencontrer.
  wanderer('Veilleur de la chapelle', 560, ['slash', 'chain', 'wave', 'sweep', 'pierce'], 'La chapelle n’a plus de gardien.', 0.7),
];
