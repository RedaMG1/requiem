import { make, makeNow } from './recipes';
import type { ZoneData, ZoneId } from './types';

export interface Forge {
  /** Commande une zone. Elle arrive plus tard, par `deliver`. */
  ask(id: ZoneId): void;
  /** Quand l'atelier à part n'est pas permis, on fabrique ici, petit à petit. Rend le temps passé. */
  work(budget: number): number;
  /** Tout de suite, quitte à attendre : au chargement, derrière le voile. */
  now(id: ZoneId): ZoneData;
  readonly alone: boolean;
}

/** `start` : ouvre l'atelier sur un autre fil. Certains hébergeurs l'interdisent : on s'en passe alors, sans rien perdre d'autre. */
export function createForge(deliver: (id: ZoneId, data: ZoneData) => void, start: () => Worker): Forge {
  const waiting = new Set<ZoneId>();
  let worker: Worker | null = null, current: { id: ZoneId; work: Generator<void, ZoneData> } | null = null;
  const abandon = () => {
    worker?.terminate();
    worker = null;
  };
  try {
    worker = start();
    worker.onmessage = ({ data: { id, data } }: MessageEvent<{ id: ZoneId; data: ZoneData }>) => {
      if (waiting.delete(id)) deliver(id, data);
    };
    // Ce qui était commandé sera fait ici.
    worker.onerror = event => {
      event.preventDefault();
      abandon();
    };
  } catch {
    abandon();
  }
  return {
    ask(id) {
      waiting.add(id);
      worker?.postMessage(id);
    },
    work(budget) {
      if (worker || (!current && waiting.size === 0)) return 0;
      const from = performance.now();
      let spent = 0;
      while (spent < budget) {
        if (!current) {
          const [id] = waiting;
          if (id === undefined) break;
          current = { id, work: make(id) };
        }
        const step = current.work.next();
        spent = performance.now() - from;
        if (!step.done) continue;
        const { id } = current;
        current = null;
        if (waiting.delete(id)) deliver(id, step.value);
        break;
      }
      return spent;
    },
    now(id) {
      waiting.delete(id);
      if (current?.id === id) current = null;
      return makeNow(id);
    },
    get alone() {
      return worker === null;
    },
  };
}
