import type { CombatState } from '../core/combat';
import { BOSS } from '../data/boss';
import type { Game, Options } from '../game';
import { Keys } from './Hud';

function Settings({ game, options }: { game: Game; options: Options }) {
  return (
    <p className="settings">
      <label><input type="checkbox" checked={options.sound} onChange={() => game.toggle('sound')} /> Son</label>
      <label><input type="checkbox" checked={options.reduced} onChange={() => game.toggle('reduced')} /> Réduire les effets</label>
    </p>
  );
}

export function Title({ game, options }: { game: Game; options: Options }) {
  return (
    <section className="screen title">
      <h1>Requiem</h1>
      <p>Un gardien qui ne dort jamais. Choisis tes coups sans te presser, puis défends-toi au bon moment.</p>
      <button type="button" onClick={game.start}>Commencer</button>
      <Keys />
      <Settings game={game} options={options} />
      <footer>Flèches et Entrée pour les menus. Une manette marche aussi : RB parade, B esquive, A saut.</footer>
    </section>
  );
}

export function Paused({ game, options }: { game: Game; options: Options }) {
  return (
    <section className="screen paused" role="dialog" aria-label="Pause">
      <h1>Pause</h1>
      <div className="row">
        <button type="button" onClick={game.resume}>Reprendre</button>
        <button type="button" className="quiet" onClick={game.start}>Recommencer</button>
      </div>
      <Keys />
      <Settings game={game} options={options} />
    </section>
  );
}

const clockTime = (ms: number) => `${Math.floor(ms / 60000)} min ${String(Math.floor(ms / 1000) % 60).padStart(2, '0')} s`;

export function Summary({ state, game }: { state: CombatState; game: Game }) {
  const won = state.status === 'victory';
  const { parried, dodged, jumped, hit, elapsedMs } = state.stats;
  const faced = parried + dodged + jumped + hit;
  const rows: [string, string][] = [
    ['Parades', String(parried)],
    ['Esquives', String(dodged)],
    ['Sauts', String(jumped)],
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
      <button type="button" onClick={game.start}>Recommencer</button>
    </section>
  );
}
