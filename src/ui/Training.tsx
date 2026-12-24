import type { CombatState } from '../core/combat';
import { BOSS_ATTACKS } from '../data/boss';
import { DRILLS, type Drill, type Game } from '../game';

const nameOf = (drill: Drill) => (drill === 'all' ? 'Tous à la suite' : BOSS_ATTACKS[drill].name);

/** Choix du coup à travailler, et série en cours. */
export function Training({ game, drill, stats }: { game: Game; drill: Drill; stats: CombatState['stats'] }) {
  return (
    <nav className="menu training" aria-label="Entraînement">
      <h2>Entraînement</h2>
      <ul>
        {DRILLS.map(id => (
          <li key={id}>
            <button type="button" tabIndex={-1} data-selected={id === drill || undefined} aria-pressed={id === drill} onClick={() => game.chooseDrill(id)}>
              <span>{nameOf(id)}</span>
            </button>
          </li>
        ))}
      </ul>
      <p>Haut et bas pour changer, Échap pour arrêter</p>
      <dl>
        <div><dt>Série</dt><dd>{stats.streak}</dd></div>
        <div><dt>Meilleure</dt><dd>{stats.best}</dd></div>
        <div><dt>Parfaites</dt><dd>{stats.perfect}</dd></div>
      </dl>
    </nav>
  );
}
