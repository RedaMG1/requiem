import type { Game, GameView, PlacedFeedback } from '../game';
import type { CombatState } from '../core/combat';
import { HERO_IDS, type ActorId, type DefenseKind } from '../core/types';
import type { Foe } from '../data/foes';
import type { DifficultyId } from '../data/difficulty';
import { heroName, type Lead } from '../data/heroes';
import { tuning } from '../data/tuning';
import type { Device } from '../input/input';
import { Emblem, Flame } from './emblems';

const nameOf = (actor: ActorId, foe: Foe, lead: Lead) => (actor === 'boss' ? foe.name : heroName(actor, lead));
const share = (value: number, max: number) => `${(100 * value) / max}%`;
const count = (n: number) => Array.from({ length: n }, (_, i) => i);

export function TurnOrder({ order, foe, lead }: { order: readonly ActorId[]; foe: Foe; lead: Lead }) {
  return (
    <ol className="order" aria-label="Prochains tours">
      {order.map((actor, i) => (
        <li key={i} data-boss={actor === 'boss' || undefined}>
          <Emblem actor={actor} lead={lead} />
          <span className={i === 0 ? '' : 'sr'}>{nameOf(actor, foe, lead)}</span>
        </li>
      ))}
    </ol>
  );
}

export function BossBar({ boss, foe }: { boss: CombatState['boss']; foe: Foe }) {
  return (
    <section className="boss" aria-label={foe.name}>
      <h2>{foe.name}</h2>
      <div className="bar" role="meter" aria-label="Vie du boss" aria-valuemin={0} aria-valuemax={boss.maxHp} aria-valuenow={boss.hp}>
        <s style={{ width: share(boss.hp, boss.maxHp) }} />
        <i style={{ width: share(boss.hp, boss.maxHp) }} />
        {/* Repère de la seconde moitié. */}
        {foe.enrages && <b style={{ left: share(tuning.enrageAt, 1) }} />}
      </div>
      <div className="rupture" data-broken={boss.broken || undefined} role="meter" aria-label="Rupture" aria-valuemin={0} aria-valuemax={tuning.rupture.max} aria-valuenow={boss.broken ? tuning.rupture.max : boss.rupture}>
        <span>{boss.broken ? 'Brisé' : 'Rupture'}</span>
        <div><i style={{ width: boss.broken ? '100%' : share(boss.rupture, tuning.rupture.max) }} /></div>
      </div>
      <p className="marks" data-any={boss.marks > 0 || undefined}>
        <span>Marques</span>
        {count(tuning.marksMax).map(i => <Flame key={i} lit={i < boss.marks} />)}
      </p>
    </section>
  );
}

export function Team({ state, lead }: { state: CombatState; lead: Lead }) {
  return (
    <section className="team" aria-label="Équipe">
      {HERO_IDS.map(id => {
        const { hp, maxHp, ap } = state.heroes[id];
        const low = hp > 0 && hp <= maxHp * 0.35;
        return (
          <article key={id} data-active={state.actor === id || undefined} data-down={hp === 0 || undefined} data-low={low || undefined}>
            <Emblem actor={id} lead={lead} />
            <h3>{heroName(id, lead)}</h3>
            <span className="hp">{hp === 0 ? 'À terre' : <><strong>{hp}</strong> / {maxHp}</>}</span>
            <div className="bar"><s style={{ width: share(hp, maxHp) }} /><i style={{ width: share(hp, maxHp) }} /></div>
            <div className="ap" aria-label={`${ap} points d’action`}>
              {count(tuning.apMax).map(i => <i key={i} data-on={i < ap || undefined} />)}
              <span>{ap} PA</span>
            </div>
            {id === 'duelist' && (
              <span className="extra" data-on={state.elan > 0 || undefined}>
                Élan {count(tuning.elanMax).map(i => <Flame key={i} lit={i < state.elan} />)}
              </span>
            )}
            {id === 'colossus' && state.guarding && <span className="extra" data-on>Rempart levé</span>}
          </article>
        );
      })}
    </section>
  );
}

/** Nom et réponse du coup qui arrive. En Maître, seul le nom reste. */
export function AttackBanner({ attack, level }: { attack: NonNullable<GameView['attack']>; level: DifficultyId }) {
  return (
    <p className="attack" key={attack.name}>
      <strong>{attack.name}</strong>
      {level !== 'master' && <span>{attack.hint}</span>}
    </p>
  );
}

const DEFENSES = [
  { kind: 'parry', key: 'F', pad: 'RB', label: 'Parade', help: 'Au moment où le cercle se ferme. Rapporte des PA.' },
  { kind: 'dodge', key: 'D', pad: 'B', label: 'Esquive', help: 'Plus facile, mais ne rapporte rien.' },
  { kind: 'jump', key: 'Espace', pad: 'A', label: 'Saut', help: 'Seule réponse à l’onde au sol.' },
] as const;

/** Rappel des touches, sur les écrans de titre et de pause. */
export function Keys() {
  return (
    <ul className="keys">
      {DEFENSES.map(({ kind, key, label, help }) => (
        <li key={kind}><kbd>{key}</kbd> {label}<small>{help}</small></li>
      ))}
    </ul>
  );
}

/** Mêmes touches pendant le combat, utilisables aussi au doigt ou à la souris. */
export function DefenseButtons({ game, answers, device }: { game: Game; answers: readonly DefenseKind[]; device: Device }) {
  return (
    <div className="defenses" role="group" aria-label="Défenses">
      {DEFENSES.map(({ kind, key, pad, label }) => (
        <button key={kind} type="button" tabIndex={-1} data-kind={kind} data-answer={answers.includes(kind) || undefined} onPointerDown={event => game.defend(kind, event.timeStamp)}>
          <kbd>{device === 'gamepad' ? pad : key}</kbd> {label}
        </button>
      ))}
    </div>
  );
}

/** Pendant l'attaque d'un héros : appuyer quand le cercle se ferme. */
export function StrikeButton({ game, device }: { game: Game; device: Device }) {
  return (
    <div className="defenses" role="group" aria-label="Frappe juste">
      <button type="button" tabIndex={-1} data-answer onPointerDown={event => game.strike(event.timeStamp)}>
        <kbd>{device === 'gamepad' ? 'A' : 'F'}</kbd> Frappe juste
      </button>
    </div>
  );
}

export function FeedbackLayer({ items }: { items: readonly PlacedFeedback[] }) {
  return (
    <div className="feedback" aria-live="polite">
      {items.map(({ id, kind, tone, text, x, y }) => (
        <span key={id} data-kind={kind} data-tone={tone} style={kind === 'word' ? undefined : { left: `${x * 100}%`, top: `${y * 100}%` }}>
          {text}
        </span>
      ))}
    </div>
  );
}

/** Au doigt, il n'y a pas de touche Échap. */
export function PauseButton({ game }: { game: Game }) {
  return (
    <button type="button" className="pause" aria-label="Pause" onClick={game.pause}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3v14H7zM14 5h3v14h-3z" /></svg>
    </button>
  );
}
