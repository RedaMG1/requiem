import type { PointerEvent } from 'react';
import type { CombatState } from '../core/combat';
import { avoidedShare, type Best } from '../core/rank';
import { BOSS } from '../data/boss';
import { DIFFICULTIES, DIFFICULTY_IDS } from '../data/difficulty';
import type { Game, GameView } from '../game';
import type { Device } from '../input/input';
import { BRIGHTNESS, type Options } from '../saves';
import { Keys } from './Hud';

const clockTime = (ms: number) => `${Math.floor(ms / 60000)} min ${String(Math.floor(ms / 1000) % 60).padStart(2, '0')} s`;

/** Après un réglage à la souris, les flèches reviennent au jeu. */
export const releaseSlider = (event: PointerEvent<HTMLInputElement>) => event.currentTarget.blur();

function Difficulty({ game, options, best }: { game: Game; options: Options; best?: Best | undefined }) {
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
      {best && <p className="best">Ton record : rang {best.rank}, en {clockTime(best.ms)}</p>}
    </fieldset>
  );
}

function Settings({ game, options }: { game: Game; options: Options }) {
  return (
    <p className="settings">
      <label><input type="checkbox" checked={options.sound} onChange={() => game.toggle('sound')} /> Son</label>
      <label><input type="checkbox" checked={options.reduced} onChange={() => game.toggle('reduced')} /> Réduire les effets</label>
      <label>
        Luminosité
        <input type="range" {...BRIGHTNESS} value={options.brightness} onChange={event => game.setBrightness(Number(event.target.value))} onPointerUp={releaseSlider} />
      </label>
    </p>
  );
}

/** Pendant l'ouverture : le nom du gardien, et rien d'autre. */
export function Opening({ device }: { device: Device }) {
  return (
    <section className="opening">
      <h1>{BOSS.name}</h1>
      <p>{device === 'touch' ? 'Touche l’écran pour passer' : device === 'gamepad' ? 'A pour passer' : 'Entrée pour passer'}</p>
    </section>
  );
}

export function Title({ game, options, best }: { game: Game; options: Options; best: Best | undefined }) {
  return (
    <section className="screen title">
      <h1>Requiem</h1>
      <p>Un gardien qui ne dort jamais. Choisis tes coups sans te presser, puis défends-toi au bon moment.</p>
      <div className="row">
        <button type="button" onClick={game.start}>Commencer</button>
        <button type="button" className="quiet" onClick={game.train}>S’entraîner à parer</button>
      </div>
      <Difficulty game={game} options={options} best={best} />
      <Keys />
      <Settings game={game} options={options} />
      <footer>À ton tour, chaque action a sa touche, écrite à côté. Pendant tes attaques, appuie aussi quand le cercle se ferme.<br />Une manette marche : RB parade, B esquive, A saut.</footer>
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

export function Summary({ state, game, result }: { state: CombatState; game: Game; result: GameView['result'] }) {
  const won = state.status === 'victory';
  const { parried, perfect, dodged, jumped, hit, strikes, best, elapsedMs } = state.stats;
  const rows: [string, string][] = [
    ['Parades', String(parried)],
    ['Parades parfaites', String(perfect)],
    ['Frappes justes', String(strikes)],
    ['Meilleure série', String(best)],
    ['Esquives et sauts', String(dodged + jumped)],
    ['Coups reçus', String(hit)],
    ['Coups évités', `${Math.round(100 * avoidedShare(state.stats))} %`],
    ['Durée', clockTime(elapsedMs)],
  ];
  return (
    <section className="screen summary" role="dialog" aria-label={won ? 'Victoire' : 'Défaite'}>
      <h1>{won ? 'Victoire' : 'Défaite'}</h1>
      <p>{won ? `${BOSS.name} a cessé de veiller.` : `Les bougies sont éteintes. Il restait ${state.boss.hp} PV au boss.`}</p>
      {result && (
        <p className="rank" data-rank={result.rank}>
          Rang <strong>{result.rank}</strong> {result.record && 'Nouveau record'}
        </p>
      )}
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
