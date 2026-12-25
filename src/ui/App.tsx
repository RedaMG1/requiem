import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createGame, type Game } from '../game';
import { ActionMenu } from './ActionMenu';
import { AttackBanner, BossBar, DefenseButtons, FeedbackLayer, PauseButton, StrikeButton, Team, TurnOrder } from './Hud';
import { Opening, Paused, Summary, Title } from './screens';
import { Training } from './Training';
import { Tuning } from './Tuning';

type Status = { kind: 'loading' } | { kind: 'ready'; game: Game } | { kind: 'error'; message: string };

export function Interface({ game }: { game: Game }) {
  const { phase, combat, menu, feedback, attack, hints, answers, device, drill, lastPress, tuning, options, best, result, foe, lead, hosted } = useSyncExternalStore(game.subscribe, game.view);
  if (phase === 'intro') return <Opening name={foe.name} device={device} />;
  if (phase === 'title') return <Title game={game} options={options} best={best} />;
  if (phase === 'end') return <Summary state={combat} game={game} result={result} foe={foe} hosted={hosted} />;
  return (
    <>
      <div className="hud" data-status={combat.status} data-training={drill !== null || undefined}>
        {!options.reduced && feedback.filter(f => f.kind === 'damage' && f.on !== 'boss').slice(-1).map(f => <div key={f.id} className="wound" />)}
        {drill ? <Training game={game} drill={drill} stats={combat.stats} press={lastPress} level={options.difficulty} /> : <><TurnOrder order={combat.order} foe={foe} lead={lead} /><BossBar boss={combat.boss} foe={foe} /></>}
        {menu && <ActionMenu menu={menu} game={game} device={device} lead={lead} />}
        {attack && <AttackBanner attack={attack} level={options.difficulty} />}
        {hints === 'defend' && <DefenseButtons game={game} answers={answers} device={device} />}
        {hints === 'strike' && <StrikeButton game={game} device={device} />}
        {!drill && <Team state={combat} lead={lead} />}
        {device === 'touch' && <PauseButton game={game} />}
        <FeedbackLayer items={feedback} />
      </div>
      <p className="rotate">Tourne ton téléphone pour voir le combat en entier.</p>
      {tuning && <Tuning level={options.difficulty} machine={tuning} />}
      {phase === 'paused' && <Paused game={game} options={options} training={drill !== null} hosted={hosted} />}
    </>
  );
}

export function App() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<Status>({ kind: 'loading' });

  useEffect(() => {
    let cancelled = false;
    let game: Game | null = null;
    setStatus({ kind: 'loading' });
    createGame(canvas.current!).then(
      created => {
        if (cancelled) return created.dispose();
        game = created;
        setStatus({ kind: 'ready', game: created });
      },
      (error: unknown) => {
        if (cancelled) return;
        console.warn(error);
        setStatus({ kind: 'error', message: error instanceof Error ? error.message : 'Le jeu n’a pas pu démarrer' });
      },
    );
    return () => {
      cancelled = true;
      game?.dispose();
    };
  }, [attempt]);

  return (
    <main data-status={status.kind}>
      <canvas key={attempt} ref={canvas} aria-label="Scène du combat" />
      {status.kind === 'ready' && <Interface game={status.game} />}
      {status.kind === 'loading' && <p className="veil wall" data-menu>Les bougies s’allument…</p>}
      {status.kind === 'error' && (
        <div className="veil wall" role="alert" data-menu>
          <h1 className="gilt">{status.message}</h1>
          <p>Vérifie ta connexion et que l’accélération graphique est activée, puis réessaie.</p>
          <button type="button" className="beam lit" onClick={() => setAttempt(n => n + 1)}>Réessayer</button>
        </div>
      )}
    </main>
  );
}
