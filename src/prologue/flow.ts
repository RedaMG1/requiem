/** Levée dans une scène qu'on interrompt : elle s'arrête là, sans rien d'autre à nettoyer. */
export class Interrupted extends Error {
  constructor() {
    super('scène interrompue');
  }
}

/** Fait avancer une scène écrite de haut en bas, au rythme de l'horloge du jeu : en pause, elle attend. */
export interface Flow {
  readonly now: number;
  wait(ms: number): Promise<void>;
  until(ready: () => boolean): Promise<void>;
  /** Appelle `frame` à chaque image, de 0 à 1, pendant `ms`. */
  over(ms: number, frame: (progress: number) => void): Promise<void>;
  tick(dtMs: number): void;
  /** Interrompt tout ce qui attendait. */
  stop(): void;
}

interface Waiting {
  /** Rend vrai quand c'est fini. */
  step(now: number): boolean;
  done(): void;
  fail(reason: Interrupted): void;
}

export function createFlow(): Flow {
  let now = 0;
  let waiting: Waiting[] = [];
  const add = (step: Waiting['step']) => {
    const promise = new Promise<void>((done, fail) => waiting.push({ step, done, fail }));
    // Une animation d'arrière-plan n'est attendue par personne : son interruption n'est pas une erreur.
    promise.catch(() => {});
    return promise;
  };
  return {
    get now() {
      return now;
    },
    wait(ms) {
      const end = now + ms;
      return add(at => at >= end);
    },
    until: ready => add(() => ready()),
    over(ms, frame) {
      const start = now;
      frame(0);
      return add(at => {
        const progress = ms <= 0 ? 1 : Math.min(1, (at - start) / ms);
        frame(progress);
        return progress >= 1;
      });
    },
    tick(dtMs) {
      now += dtMs;
      if (waiting.length === 0) return;
      const current = waiting;
      waiting = [];
      for (const one of current) {
        if (one.step(now)) one.done();
        else waiting.push(one);
      }
    },
    stop() {
      const current = waiting;
      waiting = [];
      for (const { fail } of current) fail(new Interrupted());
    },
  };
}
