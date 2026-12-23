export interface Scheduler {
  readonly now: number;
  /** Programme `run` dans `delayMs`. Rend une fonction d'annulation. */
  after(delayMs: number, run: () => void): () => void;
  advance(dtMs: number): void;
  clear(): void;
}

interface Entry {
  at: number;
  run: () => void;
}

/** File d'effets futurs, sur le temps du jeu uniquement. */
export function createScheduler(): Scheduler {
  let now = 0;
  let entries: Entry[] = [];
  return {
    get now() {
      return now;
    },
    after(delayMs, run) {
      const entry = { at: now + delayMs, run };
      entries.push(entry);
      return () => {
        entries = entries.filter(e => e !== entry);
      };
    },
    advance(dtMs) {
      const target = now + dtMs;
      for (;;) {
        const due = entries.reduce<Entry | null>((best, e) => (e.at <= target && (!best || e.at < best.at) ? e : best), null);
        if (!due) break;
        entries = entries.filter(e => e !== due);
        now = due.at;
        due.run();
      }
      now = target;
    },
    clear() {
      entries = [];
    },
  };
}
