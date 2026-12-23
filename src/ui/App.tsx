import { useEffect, useRef, useState } from 'react';
import { createGame, type Game } from '../game';

type Status = { kind: 'loading' } | { kind: 'ready'; game: Game } | { kind: 'error'; message: string };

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
      {status.kind === 'loading' && <p className="veil">Les bougies s’allument…</p>}
      {status.kind === 'error' && (
        <div className="veil" role="alert">
          <h1>{status.message}</h1>
          <p>Vérifie ta connexion et que l’accélération graphique est activée, puis réessaie.</p>
          <button type="button" onClick={() => setAttempt(n => n + 1)}>Réessayer</button>
        </div>
      )}
    </main>
  );
}
