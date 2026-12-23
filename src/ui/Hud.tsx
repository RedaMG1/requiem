import type { Game, PlacedFeedback } from '../game';
import type { CombatState } from '../core/combat';
import { HERO_IDS, type ActorId } from '../core/types';
import { BOSS } from '../data/boss';
import { HEROES } from '../data/heroes';
import { tuning } from '../data/tuning';
import { Emblem, Flame } from './emblems';

const nameOf = (actor: ActorId) => (actor === 'boss' ? BOSS.name : HEROES[actor].name);
const share = (value: number, max: number) => `${(100 * value) / max}%`;
const count = (n: number) => Array.from({ length: n }, (_, i) => i);

export function TurnOrder({ order }: { order: readonly ActorId[] }) {
  return (
    <ol className="order" aria-label="Prochains tours">
      {order.map((actor, i) => (
        <li key={i} data-boss={actor === 'boss' || undefined}>
          <Emblem actor={actor} />
          <span className={i === 0 ? '' : 'sr'}>{nameOf(actor)}</span>
        </li>
      ))}
    </ol>
  );
}

export function BossBar({ boss }: { boss: CombatState['boss'] }) {
  return (
    <section className="boss" aria-label={BOSS.name}>
      <h2>{BOSS.name}</h2>
      <div className="bar" role="meter" aria-label="Vie du boss" aria-valuemin={0} aria-valuemax={boss.maxHp} aria-valuenow={boss.hp}>
        <i style={{ width: share(boss.hp, boss.maxHp) }} />
        {/* Repère de la seconde moitié. */}
        <b style={{ left: share(tuning.enrageAt, 1) }} />
      </div>
      <p className="marks" data-any={boss.marks > 0 || undefined}>
        <span>Marques</span>
        {count(tuning.marksMax).map(i => <Flame key={i} lit={i < boss.marks} />)}
      </p>
    </section>
  );
}

export function Team({ state }: { state: CombatState }) {
  return (
    <section className="team" aria-label="Équipe">
      {HERO_IDS.map(id => {
        const { hp, maxHp, ap } = state.heroes[id];
        const low = hp > 0 && hp <= maxHp * 0.35;
        return (
          <article key={id} data-active={state.actor === id || undefined} data-down={hp === 0 || undefined} data-low={low || undefined}>
            <Emblem actor={id} />
            <h3>{HEROES[id].name}</h3>
            <span className="hp">{hp === 0 ? 'À terre' : <><strong>{hp}</strong> / {maxHp}</>}</span>
            <div className="bar"><i style={{ width: share(hp, maxHp) }} /></div>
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

const DEFENSES = [
  { kind: 'parry', key: 'F', label: 'Parade', help: 'Timing serré. Aucun dégât et 1 PA gagné.' },
  { kind: 'dodge', key: 'D', label: 'Esquive', help: 'Plus facile. Aucun dégât, rien gagné.' },
  { kind: 'jump', key: 'Espace', label: 'Saut', help: 'Seule réponse à l’onde au sol.' },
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
export function DefenseButtons({ game }: { game: Game }) {
  return (
    <div className="defenses" role="group" aria-label="Défenses">
      {DEFENSES.map(({ kind, key, label }) => (
        <button key={kind} type="button" tabIndex={-1} onPointerDown={event => game.defend(kind, event.timeStamp)}>
          <kbd>{key}</kbd> {label}
        </button>
      ))}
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
