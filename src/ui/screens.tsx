import type { CombatState } from '../core/combat';
import { BOSS } from '../data/boss';
import { DIFFICULTIES, DIFFICULTY_IDS } from '../data/difficulty';
import type { Game, Options } from '../game';
import { Keys } from './Hud';

function Difficulty({ game, options }: { game: Game; options: Options }) {
  return (
    <fieldset className="levels">
      <legend className="sr">Difficulté</legend>
      <div>
        {DIFFICULTY_IDS.map(id => (
          <label key={id} data-on={options.difficulty === id || undefined}>
            <input type="radio" name="level" className="sr" checked={options.difficulty === id} onChange={() => game.setDifficulty(id)} />
            {DIFFICULTIES[id].name}
          </label>
        ))}
      </div>
      <p>{DIFFICULTIES[options.difficulty].detail}</p>
    </fieldset>
  );
}

function Settings({ game, options }: { game: Game; options: Options }) {
  return (
    <p className="settings">
      <label><input type="checkbox" checked={options.sound} onChange={() => game.toggle('sound')} /> Son</label>
      <label><input type="checkbox" checked={options.reduced} onChange={() => game.toggle('reduced')} /> Réduire les effets</label>
    </p>
  );
}

/** Pendant l'ouverture : le nom du gardien, et rien d'autre. */
export function Opening() {
  return (
    <section className="opening">
      <h1>{BOSS.name}</h1>
      <p>Entrée pour passer</p>
    </section>
  );
}

export function Title({ game, options }: { game: Game; options: Options }) {
  return (
    <section className="screen title">
      <h1>Requiem</h1>
      <p>Un gardien qui ne dort jamais. Choisis tes coups sans te presser, puis défends-toi au bon moment.</p>
      <div className="row">
        <button type="button" onClick={game.start}>Commencer</button>
        <button type="button" className="quiet" onClick={game.train}>S’entraîner à parer</button>
      </div>
      <Difficulty game={game} options={options} />
      <Keys />
      <Settings game={game} options={options} />
      <footer>Flèches et Entrée pour les menus. Pendant tes attaques, appuie aussi quand le cercle se ferme. Une manette marche : RB parade, B esquive, A saut.</footer>
    </section>
  );
}

export function Paused({ game, options, training }: { game: Game; options: Options; training: boolean }) {
  return (
    <section className="screen paused" role="dialog" aria-label="Pause">
      <h1>Pause</h1>
      <div className="row">
        <button type="button" onClick={game.resume}>Reprendre</button>
        {!training && <button type="button" className="quiet" onClick={game.start}>Recommencer</button>}
        <button type="button" className="quiet" onClick={game.quit}>{training ? 'Arrêter l’entraînement' : 'Écran titre'}</button>
      </div>
      <Difficulty game={game} options={options} />
      <Keys />
      <Settings game={game} options={options} />
    </section>
  );
}

const clockTime = (ms: number) => `${Math.floor(ms / 60000)} min ${String(Math.floor(ms / 1000) % 60).padStart(2, '0')} s`;

export function Summary({ state, game }: { state: CombatState; game: Game }) {
  const won = state.status === 'victory';
  const { parried, perfect, dodged, jumped, hit, strikes, elapsedMs } = state.stats;
  const faced = parried + dodged + jumped + hit;
  const rows: [string, string][] = [
    ['Parades', String(parried)],
    ['Parades parfaites', String(perfect)],
    ['Frappes justes', String(strikes)],
    ['Esquives et sauts', String(dodged + jumped)],
    ['Coups reçus', String(hit)],
    ['Coups évités', faced === 0 ? '0 %' : `${Math.round((100 * (faced - hit)) / faced)} %`],
    ['Durée', clockTime(elapsedMs)],
  ];
  return (
    <section className="screen summary" role="dialog" aria-label={won ? 'Victoire' : 'Défaite'}>
      <h1>{won ? 'Victoire' : 'Défaite'}</h1>
      <p>{won ? `${BOSS.name} a cessé de veiller.` : `Les bougies sont éteintes. Il restait ${state.boss.hp} PV au boss.`}</p>
      <dl>
        {rows.map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
        ))}
      </dl>
      <div className="row">
        <button type="button" onClick={game.start}>Recommencer</button>
        <button type="button" className="quiet" onClick={won ? game.quit : game.train}>{won ? 'Écran titre' : 'S’entraîner'}</button>
      </div>
    </section>
  );
}
