import type { CombatState } from '../core/combat';
import { BOSS_ATTACKS } from '../data/boss';
import { DIFFICULTIES, type DifficultyId } from '../data/difficulty';
import { DRILLS, type Drill, type Game } from '../game';
import { timingOf, type Press } from './timing';

const nameOf = (drill: Drill) => (drill === 'all' ? 'Tous à la suite' : BOSS_ATTACKS[drill].name);

const percent = ({ left, width }: { left: number; width: number }) => ({ left: `${left}%`, width: `${width}%` });
const RESTING: Press = { kind: 'parry', result: 'armed', offsetMs: 0 };

/** Où est tombé le dernier appui, par rapport à l'impact et à la zone acceptée. */
function TimingLine({ press, level }: { press: Press | null; level: DifficultyId }) {
  const { text, tone, mark, zone, perfect } = timingOf(press ?? RESTING, DIFFICULTIES[level]);
  return (
    <div className="timing">
      <div className="line">
        <i style={percent(zone)} />
        {perfect && <i data-perfect style={percent(perfect)} />}
        {press && <b key={`${press.offsetMs}`} data-tone={tone} style={{ left: `${mark}%` }} />}
      </div>
      <p role="status" data-tone={press ? tone : undefined}>{press ? text : 'Ton appui s’affichera ici'}</p>
    </div>
  );
}

/** Choix du coup à travailler, et série en cours. */
export function Training({ game, drill, stats, press, level }: { game: Game; drill: Drill; stats: CombatState['stats']; press: Press | null; level: DifficultyId }) {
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
      <TimingLine press={press} level={level} />
    </nav>
  );
}
